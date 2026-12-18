'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const crypto = require('node:crypto');
const configMod = require('./config');
const { Keyring, loadKek } = require('./crypto/keyring');
const { open } = require('./db/open');
const schema = require('./db/schema');
const logMod = require('./log');
const rbac = require('./rbac');
const { HttpError, E } = require('./http/errors');
const headers = require('./http/headers');
const statik = require('./http/static');
const { createLimiter } = require('./http/ratelimit');
const { T, parse } = require('./services/validate');
const { safeEq, token } = require('./crypto/tokens');

const RAW = Symbol('raw');
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function buildContext(options = {}) {
  const cfg = options.cfg || configMod.load(process.env, options.overrides || {});
  const log = options.log || logMod.create(cfg.mode === 'test' ? 'error' : 'info');
  const kek = options.kek || loadKek({ file: cfg.kekFile, env: cfg.kekEnv, allowCreate: !cfg.prod, production: cfg.prod });
  const keyring = Keyring.open(cfg.keysDir, kek);
  const db = { app: open(require('node:path').join(cfg.dataDir, 'app.db'), schema.APP), bank: open(require('node:path').join(cfg.dataDir, 'bank.db'), schema.BANK), grading: open(require('node:path').join(cfg.dataDir, 'grading.db'), schema.GRADING) };
  const ctx = { cfg, log, keyring, db, now: options.now || Date.now, origins: new Set() };
  ctx.ipHash = ip => keyring.mac('ip', String(ip)).slice(0, 24);
  ctx.audit = require('./services/audit').create(ctx);
  ctx.appcfg = require('./services/appconfig').create(ctx);
  ctx.bank = require('./services/bank').create(ctx);
  ctx.accounts = require('./services/accounts').create(ctx);
  ctx.exam = require('./services/exam').create(Object.assign(ctx, {}));
  ctx.backup = require('./services/backup').create(ctx);
  ctx.maint = require('./services/maintenance').create(ctx);
  return ctx;
}

function createApp(options = {}) {
  const ctx = options.ctx || buildContext(options), { cfg, log } = ctx;
  const routes = [];
  const route = (method, p, opts, handler) => {
    const keys = []; const re = new RegExp('^' + p.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return '([A-Za-z0-9_-]{1,64})'; }) + '$');
    routes.push({ method, re, keys, opts, handler });
  };
  const S = cfg.limitScale || 1; // só testes alteram (nunca em produção)
  const L = (windowMs, max) => createLimiter({ windowMs, max: max * S }, ctx.now);
  const lim = {
    global: L(60e3, 600), login: L(5 * 60e3, 10), loginId: L(15 * 60e3, 10), mfa: L(5 * 60e3, 20), api: L(60e3, 300),
    answer: L(60e3, 120), event: L(60e3, 60), write: L(60e3, 120), heavy: L(60e3, 10),
  };
  Object.assign(ctx, { lim, route, RAW });

  const clientIp = req => {
    const n = cfg.trustProxy;
    if (n > 0) { const xs = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); if (xs.length >= n) return xs[xs.length - n]; }
    return req.socket.remoteAddress || '0.0.0.0';
  };
  const isHttps = req => !!req.socket.encrypted || (cfg.trustProxy > 0 && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
  const hostOk = h => { if (!h) return false; if (ctx.origins.size) return [...ctx.origins].some(o => new URL(o).host === h); return false; };
  const parseCookies = h => { const o = {}; for (const p of String(h || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } return o; };
  const cookieHeader = (value, maxAge) => `${cfg.cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict${cfg.secureCookies ? '; Secure' : ''}${maxAge === 0 ? '; Max-Age=0' : ''}`;

  const send = (res, status, obj, extra = {}) => {
    const body = Buffer.from(JSON.stringify(obj));
    res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length }, extra)); res.end(body);
  };
  const readBody = (req, max) => new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > max) { reject(new HttpError(413, 'too_large', 'Conteúdo grande demais.')); req.pause(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
  });

  async function handleApi(req, res, url, c) {
    const match = routes.find(r => r.method === req.method && r.re.test(url.pathname));
    if (!match) { if (routes.some(r => r.re.test(url.pathname))) throw new HttpError(405, 'method_not_allowed', 'Método não permitido.'); throw E.notFound(); }
    const { opts } = match, m = match.re.exec(url.pathname); c.params = Object.fromEntries(match.keys.map((k, i) => [k, m[i + 1]]));
    c.query = Object.fromEntries(url.searchParams);
    // 1) proteção de origem (CSRF / requisições cross-site)
    if (UNSAFE.has(req.method)) {
      const origin = req.headers.origin, sfs = req.headers['sec-fetch-site'];
      if (origin && !ctx.origins.has(origin)) { ctx.audit.log({ action: 'security.origin_rejected', outcome: 'deny', ip: c.ip }); throw E.forbidden('Origem não permitida.', 'bad_origin'); }
      if (!origin && sfs && !['same-origin', 'none'].includes(sfs)) throw E.forbidden('Origem não permitida.', 'bad_origin');
    }
    // 2) rate limit por IP
    const lk = opts.limit || 'api';
    if (lim[lk]) { const r = lim[lk].hit(lk + ':' + c.ip); if (!r.ok) { if (lk === 'login' || lk === 'mfa') ctx.audit.log({ action: 'security.rate_limited', outcome: 'deny', ip: c.ip, detail: { route: lk } }); throw E.tooMany(undefined, r.retryAfter); } }
    // 3) autenticação
    const cookies = parseCookies(req.headers.cookie), tok = cookies[cfg.cookieName];
    const cur = tok ? ctx.accounts.loadSession(tok, { ua: req.headers['user-agent'] }) : null;
    c.cur = cur; c.user = cur && ctx.accounts.view(cur.user); c.role = cur && cur.user.role; c.meta = { ip: c.ip, ua: req.headers['user-agent'] };
    const auth = opts.auth || 'full';
    if (auth !== 'public' && !cur) throw E.unauth();
    if (auth === 'full' && cur.session.kind !== 'full') throw E.forbidden(cur.session.kind === 'pending_mfa' ? 'Verificação em duas etapas pendente.' : cur.session.kind === 'pending_pw' ? 'Troca de senha obrigatória.' : 'Cadastro do segundo fator obrigatório.', cur.session.kind);
    if (Array.isArray(auth) && !auth.includes(cur.session.kind)) throw E.forbidden('Etapa de autenticação inválida.', 'bad_stage');
    if (cur && lim.api && lk === 'api') { const r = lim.api.hit('u:' + cur.user.id); if (!r.ok) throw E.tooMany(undefined, r.retryAfter); }
    // 4) CSRF (token por sessão, comparado em tempo constante) para qualquer requisição mutável autenticada
    if (cur && UNSAFE.has(req.method) && !safeEq(req.headers['x-csrf-token'] || '', cur.session.csrf)) { ctx.audit.log({ actor: { id: cur.user.id, role: cur.user.role }, action: 'security.csrf_failed', outcome: 'deny', ip: c.ip }); throw E.forbidden('Token CSRF inválido.', 'bad_csrf'); }
    // 5) autorização (RBAC) + step-up
    if (opts.perm && !rbac.can(c.role, opts.perm)) { ctx.audit.log({ actor: { id: cur.user.id, role: c.role }, action: 'security.forbidden', outcome: 'deny', ip: c.ip, detail: { route: opts.perm } }); throw E.forbidden(); }
    if (opts.stepUp && cur.session.stepup_until < ctx.now()) throw E.forbidden('Confirme sua identidade para esta operação.', 'stepup_required');
    // 6) corpo
    if (UNSAFE.has(req.method) || opts.body) {
      const max = opts.bodyMax || 64 * 1024;
      if (Number(req.headers['content-length']) > max) { res.setHeader('Connection', 'close'); throw new HttpError(413, 'too_large', 'Conteúdo grande demais.'); }
      const raw = await readBody(req, max);
      if (raw.length) {
        if (!/^application\/json(\s*;|$)/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'unsupported_media', 'Use application/json.');
        try { c.body = JSON.parse(raw.toString('utf8')); } catch { throw E.bad('JSON inválido.', 'bad_json'); }
      } else c.body = undefined;
      if (opts.body) c.body = parse(opts.body, c.body === undefined ? {} : c.body);
    }
    if (opts.write && lim.write) { const r = lim.write.hit('w:' + (cur ? cur.user.id : c.ip)); if (!r.ok) throw E.tooMany(undefined, r.retryAfter); }
    c.setSession = s => { c.newCookie = cookieHeader(s.token); };
    const out = await match.handler(c);
    if (out === RAW) return;
    const extra = {}; if (c.newCookie) extra['Set-Cookie'] = c.newCookie; if (c.clearCookie) extra['Set-Cookie'] = cookieHeader('', 0);
    send(res, c.status || 200, out === undefined ? { ok: true } : out, extra);
  }

  async function handler(req, res) {
    const t0 = Date.now(), reqId = crypto.randomBytes(6).toString('hex'); const c = { req, res, reqId, ip: clientIp(req) };
    let api = false;
    try {
      const url = new URL(req.url, 'http://x'); api = url.pathname.startsWith('/api/');
      headers.apply(res, { prod: cfg.prod, https: cfg.prod && isHttps(req), api });
      res.setHeader('X-Request-Id', reqId);
      if (cfg.prod && !isHttps(req)) { res.writeHead(421, { 'Content-Type': 'text/plain' }); return res.end('HTTPS obrigatório'); }
      if (!hostOk(req.headers.host)) { res.writeHead(421, { 'Content-Type': 'text/plain' }); return res.end('Host inválido'); }
      if (req.url.length > 2048) throw new HttpError(414, 'uri_too_long', 'URL longa demais.');
      const g = lim.global.hit('g:' + c.ip); if (!g.ok) { res.setHeader('Retry-After', g.retryAfter); throw E.tooMany(undefined, g.retryAfter); }
      if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) throw new HttpError(405, 'method_not_allowed', 'Método não permitido.');
      if (api) await handleApi(req, res, url, c);
      else if (['GET', 'HEAD'].includes(req.method) && statik.serve(cfg.publicDir, url.pathname, req.method, res)) { /* servido */ }
      else { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Não encontrado'); }
    } catch (e) {
      if (res.headersSent) { res.end(); return; }
      if (e instanceof HttpError) {
        const extra = e.extra && e.extra.retryAfter ? { 'Retry-After': String(e.extra.retryAfter) } : {};
        send(res, e.status, { error: { code: e.code, message: e.message, requestId: reqId } }, extra);
      } else { log.error('unhandled', { reqId, err: e && e.message, stack: cfg.prod ? undefined : e && e.stack }); send(res, 500, { error: { code: 'internal', message: 'Erro interno.', requestId: reqId } }); }
    } finally { log.info('req', { reqId, method: req.method, path: (req.url || '').split('?')[0].slice(0, 120), status: res.statusCode, ms: Date.now() - t0, user: c.cur ? c.cur.user.id : undefined }); }
  }

  for (const r of ['auth', 'exam', 'admin', 'system']) require('./routes/' + r).register(ctx);

  let server, timers = [];
  function listen(port = cfg.port, host = cfg.host) {
    const tls = cfg.tlsCert && cfg.tlsKey ? { cert: fs.readFileSync(cfg.tlsCert), key: fs.readFileSync(cfg.tlsKey), minVersion: 'TLSv1.3' } : null;
    server = tls ? https.createServer(tls, handler) : http.createServer(handler);
    server.headersTimeout = 15e3; server.requestTimeout = 30e3; server.keepAliveTimeout = 5e3; server.maxHeadersCount = 50; server.maxRequestsPerSocket = 500;
    server.on('clientError', (e, s) => { try { s.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch { /* */ } });
    return new Promise(res => server.listen(port, host, () => {
      const a = server.address(); if (!ctx.origins.size) ctx.origins.add(`${tls ? 'https' : 'http'}://${host === '0.0.0.0' ? 'localhost' : host}:${a.port}`);
      if (cfg.mode !== 'production') { ctx.origins.add(`http://localhost:${a.port}`); ctx.origins.add(`http://127.0.0.1:${a.port}`); }
      res(server);
    }));
  }
  if (cfg.publicOrigin) ctx.origins.add(cfg.publicOrigin);
  function startJobs() {
    timers.push(setInterval(() => { try { ctx.exam.sweep(); } catch (e) { log.error('sweep', { err: e.message }); } }, 15e3).unref());
    if (cfg.backupEveryH > 0) timers.push(setInterval(() => { try { const b = ctx.backup.run(); ctx.backup.prune(); ctx.audit.log({ action: 'system.backup', detail: { file: require('node:path').basename(b.file), kind: 'auto' } }); } catch (e) { log.error('backup', { err: e.message }); } }, cfg.backupEveryH * 3600e3).unref());
    timers.push(setInterval(() => { try { ctx.audit.purgeOlderThan(ctx.now() - cfg.auditRetentionDays * 86400e3); } catch (e) { log.error('audit_purge', { err: e.message }); } }, 24 * 3600e3).unref());
  }
  async function close() { timers.forEach(clearInterval); if (server) await new Promise(r => server.close(r)); server && server.closeAllConnections && server.closeAllConnections(); for (const d of Object.values(ctx.db)) { try { d.close(); } catch { /* */ } } }
  return { ctx, handler, listen, close, startJobs };
}
module.exports = { createApp, buildContext, RAW };

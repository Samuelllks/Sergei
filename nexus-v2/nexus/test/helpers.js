'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('../server/app');
const totp = require('../server/crypto/totp');
const SEED = path.join(__dirname, '..', 'authoring', 'seed', 'questoes.seed.json');
const SYS = { id: 'test-cli', role: 'superadmin' };
const STRONG = 'Tr0ub4dor&3-horse-battery';

class Client {
  constructor(base) { this.base = base; this.jar = {}; this.csrf = null; }
  async req(method, p, body, opts = {}) {
    const headers = Object.assign({ Origin: this.base }, opts.headers || {});
    if (body !== undefined || opts.rawBody !== undefined) headers['Content-Type'] = opts.contentType || 'application/json';
    if (this.csrf && !opts.noCsrf) headers['X-CSRF-Token'] = this.csrf;
    if (opts.csrf) headers['X-CSRF-Token'] = opts.csrf;
    if (opts.noOrigin) delete headers.Origin;
    const ck = Object.entries(this.jar).map(([k, v]) => k + '=' + v).join('; '); if (ck) headers.Cookie = ck;
    const res = await fetch(this.base + p, { method, headers, body: opts.rawBody !== undefined ? opts.rawBody : body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const sc of res.headers.getSetCookie()) { const [kv, ...attrs] = sc.split(';'), i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (attrs.some(a => /max-age=0/i.test(a)) || !v) delete this.jar[k]; else this.jar[k] = v; }
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    if (data && data.csrf) this.csrf = data.csrf;
    return { status: res.status, data, headers: res.headers };
  }
  get(p, o) { return this.req('GET', p, undefined, o); }
  post(p, b, o) { return this.req('POST', p, b === undefined ? {} : b, o); }
  put(p, b, o) { return this.req('PUT', p, b, o); }
  patch(p, b, o) { return this.req('PATCH', p, b, o); }
  del(p, o) { return this.req('DELETE', p, undefined, o); }
  get sid() { return Object.values(this.jar)[0]; }
}

async function setup(overrides = {}, { seed = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-t-'));
  const clock = { t: Date.UTC(2026, 0, 15, 12, 0, 0) };
  const kek = crypto.randomBytes(32);
  const app = createApp({ kek, now: () => clock.t, overrides: Object.assign({ mode: 'test', prod: false, secureCookies: false, dataDir: path.join(dir, 'data'), keysDir: path.join(dir, 'keys'), backupDir: path.join(dir, 'bk'),
    argon: { m: 64, t: 1, p: 1 }, backupEveryH: 0, publicOrigin: null, limitScale: 100 }, overrides) });
  const server = await app.listen(0, '127.0.0.1'); const base = `http://127.0.0.1:${server.address().port}`;
  const ctx = app.ctx;
  if (seed) { const r = ctx.bank.importBatch(JSON.parse(fs.readFileSync(SEED, 'utf8')), SYS, 'seed'); if (r.rejected.length) throw new Error('seed: ' + r.rejected.join(';')); }
  const env = { app, ctx, base, clock, dir, kek, secrets: {},
    client: () => new Client(base),
    async close() { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); },
    code(secretB32, offset = 0) { return totp.hotp(totp.unbase32(secretB32), totp.step(clock.t) + offset); },
    // cria usuário diretamente (bypass de rota) e devolve credenciais
    async mkUser(role, login, nome = 'Usuário ' + login, password = STRONG) { const r = await ctx.accounts.createUser({ role, nome, login, password }, SYS); return Object.assign(r, { password }); },
    // percorre TODO o fluxo: login -> troca de senha obrigatória -> cadastro MFA -> (login seguinte) MFA
    async loginAs(user, { newPassword } = {}) {
      const c = new Client(base); let pw = user.password;
      let r = await c.post('/api/auth/login', { login: user.login, password: pw }); if (r.status !== 200) return { c, r };
      for (let i = 0; i < 6 && r.data.status && r.data.status !== 'full'; i++) {
        if (r.data.status === 'pending_pw') { const np = newPassword || (STRONG + '!' + crypto.randomBytes(3).toString('hex')); r = await c.post('/api/auth/password', { current: pw, next: np }); pw = np; user.password = np; }
        else if (r.data.status === 'pending_enroll') {
          const s = await c.post('/api/auth/mfa/enroll/start'); env.secrets[user.login] = s.data.secret;
          clock.t += 31000; r = await c.post('/api/auth/mfa/enroll/confirm', { code: env.code(s.data.secret) }); user.recovery = r.data.recoveryCodes;
        } else if (r.data.status === 'pending_mfa') { clock.t += 31000; r = await c.post('/api/auth/mfa/verify', { code: env.code(env.secrets[user.login]) }); }
        else break;
      }
      return { c, r };
    },
    async stepUp(c, user) { clock.t += 31000; const r = await c.post('/api/auth/stepup', { password: user.password, code: env.code(env.secrets[user.login]) }); return r; },
  };
  return env;
}
// abre a prova: administra, cria candidato, inicia
async function openExam(env, extra = {}) {
  const sa = await env.mkUser('superadmin', 'sa' + crypto.randomBytes(2).toString('hex') + '@t.com'); const { c: admin } = await env.loginAs(sa);
  const r = await admin.put('/api/admin/config', Object.assign({ provaAberta: true, tempoMin: 60, nQuestoes: 35, embaralharQuestoes: false, embaralharAlternativas: true, maxTentativas: 1,
    correcao: { modo: 'bloqueada', nota: true, alternativaCorreta: true, alternativaEscolhida: true, resolucao: true, formulas: true, explicacao: true, referencias: true } }, extra));
  if (r.status !== 200) throw new Error('config: ' + JSON.stringify(r.data));
  return { sa, admin };
}
async function newCandidate(env, login = 'cand' + crypto.randomBytes(3).toString('hex')) { const u = await env.mkUser('candidato', login); const { c } = await env.loginAs(u); return { u, c }; }
const readSeed = () => JSON.parse(fs.readFileSync(SEED, 'utf8')).questoes;
module.exports = { setup, Client, openExam, newCandidate, readSeed, SYS, STRONG, totp };

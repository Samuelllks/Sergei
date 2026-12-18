'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { setup, Client, STRONG } = require('./helpers');

let env;
test.before(async () => { env = await setup({}, { seed: false }); });
test.after(() => env.close());

test('não existe PIN/credencial padrão ("admin") e o login é genérico', async () => {
  const c = env.client();
  for (const [l, p] of [['admin', 'admin'], ['admin', ''], ['administrador', 'admin'], ['root', 'root']]) { const r = await c.post('/api/auth/login', { login: l, password: p }); assert([400, 401].includes(r.status)); assert.notStrictEqual(r.status, 200); }
  const u = await env.mkUser('candidato', 'existe@x.com');
  const a = await env.client().post('/api/auth/login', { login: 'naoexiste@x.com', password: 'x'.repeat(14) });
  const b = await env.client().post('/api/auth/login', { login: u.login, password: 'errada-errada-1' });
  assert.deepStrictEqual([a.status, a.data.error.code, a.data.error.message], [b.status, b.data.error.code, b.data.error.message], 'usuário inexistente e senha errada devem ser indistinguíveis');
});
test('injeção SQL / payloads no login não autenticam', async () => {
  for (const p of [`' OR '1'='1`, `admin'--`, `" OR ""="`, `'; DROP TABLE users;--`, '1 UNION SELECT 1'])
    for (const body of [{ login: p, password: p }, { login: 'a@b.com', password: p }]) { const r = await env.client().post('/api/auth/login', body); assert([400, 401].includes(r.status), p); }
  assert.strictEqual(Number(env.ctx.db.app.prepare('SELECT COUNT(*) c FROM users').get().c) >= 1, true);
  for (const bad of [{ login: 'x@y.com', password: 'p', role: 'admin' }, { login: { $ne: 1 }, password: 'p' }, { login: ['a'], password: 'p' }, { login: 'a@b.com' }]) assert.strictEqual((await env.client().post('/api/auth/login', bad)).status, 400);
});
test('fluxo completo de staff: senha temporária → troca obrigatória → MFA obrigatório → sessão plena', async () => {
  const u = await env.mkUser('admin', 'adm1@x.com');
  const c = env.client(); let r = await c.post('/api/auth/login', { login: u.login, password: u.password });
  assert.strictEqual(r.data.status, 'pending_pw');
  assert.strictEqual((await c.get('/api/admin/config')).status, 403, 'sessão pendente não acessa a API');
  assert.strictEqual((await c.post('/api/auth/password', { current: u.password, next: 'curta' })).status, 400);
  assert.strictEqual((await c.post('/api/auth/password', { current: u.password, next: 'adm1@x.com-2026' })).status, 400, 'senha com o login é rejeitada');
  const np = 'uma-senha-bem-longa-9'; r = await c.post('/api/auth/password', { current: u.password, next: np }); assert.strictEqual(r.data.status, 'pending_enroll');
  assert.strictEqual((await c.get('/api/admin/config')).status, 403, 'sem MFA não acessa nada');
  const s = await c.post('/api/auth/mfa/enroll/start'); assert(/^[A-Z2-7]{32}$/.test(s.data.secret)); assert(s.data.otpauth.startsWith('otpauth://totp/'));
  assert.strictEqual((await c.post('/api/auth/mfa/enroll/confirm', { code: '000000' })).status, 400);
  r = await c.post('/api/auth/mfa/enroll/confirm', { code: env.code(s.data.secret) }); assert.strictEqual(r.data.status, 'full'); assert.strictEqual(r.data.recoveryCodes.length, 10);
  assert.strictEqual((await c.get('/api/admin/config')).status, 200);
  const me = await c.get('/api/auth/me'); assert.strictEqual(me.data.user.role, 'admin'); assert(me.data.user.perms.includes('config:write')); assert(!JSON.stringify(me.data).includes('pw_hash'));
  // novo login: exige MFA; código reutilizado é recusado; recovery code é de uso único
  const c2 = env.client(); r = await c2.post('/api/auth/login', { login: u.login, password: np }); assert.strictEqual(r.data.status, 'pending_mfa');
  assert.strictEqual((await c2.post('/api/auth/mfa/verify', { code: env.code(s.data.secret) })).status, 401, 'código TOTP já usado no cadastro não pode ser reutilizado');
  env.clock.t += 31000; assert.strictEqual((await c2.post('/api/auth/mfa/verify', { code: env.code(s.data.secret) })).data.status, 'full');
  const rc = r2 => r2.data.recoveryCodes; const c3 = env.client(); await c3.post('/api/auth/login', { login: u.login, password: np });
  const code = r.data && 'x'; const rec = (await (async () => { const cc = env.client(); await cc.post('/api/auth/login', { login: u.login, password: np }); return cc; })());
  const recoveryOk = await rec.post('/api/auth/mfa/verify', { recoveryCode: 'AAAAA-AAAAA' }); assert.strictEqual(recoveryOk.status, 401);
});
test('códigos de recuperação funcionam uma única vez', async () => {
  const u = await env.mkUser('fiscal', 'fisc1@x.com'); const { c, r } = await env.loginAs(u); assert.strictEqual(r.data.status, 'full'); const rec = u.recovery[0];
  const c2 = env.client(); await c2.post('/api/auth/login', { login: u.login, password: u.password }); assert.strictEqual((await c2.post('/api/auth/mfa/verify', { recoveryCode: rec })).data.status, 'full');
  const c3 = env.client(); await c3.post('/api/auth/login', { login: u.login, password: u.password }); assert.strictEqual((await c3.post('/api/auth/mfa/verify', { recoveryCode: rec })).status, 401);
});
test('MFA: 5 erros encerram a sessão pendente', async () => {
  const u = await env.mkUser('fiscal', 'fisc2@x.com'); await env.loginAs(u);
  const c = env.client(); await c.post('/api/auth/login', { login: u.login, password: u.password });
  for (let i = 0; i < 5; i++) assert.strictEqual((await c.post('/api/auth/mfa/verify', { code: '000000' })).status, 401);
  env.clock.t += 31000; assert.strictEqual((await c.post('/api/auth/mfa/verify', { code: env.code(env.secrets[u.login]) })).status, 401, 'mesmo o código certo falha após 5 erros');
});
test('bloqueio progressivo por tentativas excessivas e desbloqueio por tempo', async () => {
  const u = await env.mkUser('candidato', 'lock@x.com'); const c = env.client();
  for (let i = 0; i < 5; i++) assert.strictEqual((await c.post('/api/auth/login', { login: u.login, password: 'errada-errada-' + i })).status, 401);
  assert.strictEqual((await c.post('/api/auth/login', { login: u.login, password: u.password })).status, 401, 'senha correta é recusada durante o bloqueio');
  env.clock.t += 5 * 60e3 + 1000; assert.strictEqual((await c.post('/api/auth/login', { login: u.login, password: u.password })).status, 200);
  const row = env.ctx.accounts.byLogin(u.login); assert.strictEqual(row.failed_count, 0);
  const a = env.ctx.db.app.prepare("SELECT COUNT(*) c FROM audit_log WHERE action='auth.login' AND outcome='fail'").get(); assert(Number(a.c) >= 5);
});
test('rate limit de login por IP (força bruta / credential stuffing)', async () => {
  const e2 = await setup({ limitScale: 1 }, { seed: false });
  try {
    const c = e2.client(); let last;
    for (let i = 0; i < 12; i++) last = await c.post('/api/auth/login', { login: `stuff${i}@x.com`, password: 'x'.repeat(14) });
    assert.strictEqual(last.status, 429); assert(last.headers.get('retry-after'));
    e2.clock.t += 5 * 60e3 + 1; assert.strictEqual((await c.post('/api/auth/login', { login: 'a@x.com', password: 'x'.repeat(14) })).status, 401);
    const c2 = e2.client(); let r; for (let i = 0; i < 12; i++) r = await c2.post('/api/auth/login', { login: 'mesmo@x.com', password: 'y'.repeat(14) + i }); assert.strictEqual(r.status, 429);
  } finally { await e2.close(); }
});
test('CSRF, Origin e Content-Type', async () => {
  const u = await env.mkUser('candidato', 'csrf@x.com'); const { c } = await env.loginAs(u);
  assert.strictEqual((await c.post('/api/auth/sessions/revoke-others', {}, { csrf: 'x'.repeat(32) })).data.error.code, 'bad_csrf');
  const saved = c.csrf; c.csrf = null; assert.strictEqual((await c.post('/api/auth/sessions/revoke-others')).data.error.code, 'bad_csrf'); c.csrf = saved;
  assert.strictEqual((await c.post('/api/auth/sessions/revoke-others', {}, { headers: { Origin: 'https://evil.example' } })).data.error.code, 'bad_origin');
  assert.strictEqual((await c.post('/api/auth/sessions/revoke-others', {}, { headers: { 'Sec-Fetch-Site': 'cross-site' }, noOrigin: true })).data.error.code, 'bad_origin');
  assert.strictEqual((await c.post('/api/auth/login', { login: 'a@b.com', password: 'x' }, { headers: { Origin: 'https://evil.example' } })).data.error.code, 'bad_origin', 'login CSRF');
  assert.strictEqual((await c.req('POST', '/api/auth/sessions/revoke-others', undefined, { rawBody: 'a=1', contentType: 'application/x-www-form-urlencoded' })).status, 415);
  assert.strictEqual((await c.req('POST', '/api/auth/sessions/revoke-others', undefined, { rawBody: '{bad', contentType: 'application/json' })).status, 400);
  assert.strictEqual((await c.post('/api/auth/sessions/revoke-others', {})).status, 200);
  assert.strictEqual((await c.req('OPTIONS', '/api/auth/me')).status, 405, 'sem CORS: preflight não é atendido');
  const r = await c.get('/api/auth/me', { headers: { Origin: 'https://evil.example' } }); assert(!r.headers.get('access-control-allow-origin'));
});
test('cookies: HttpOnly, SameSite=Strict, Secure/__Host- em produção', async () => {
  const e2 = await setup({ secureCookies: true, cookieName: null }, { seed: false });
  try {
    const u = await e2.mkUser('candidato', 'ck@x.com'); const c = e2.client();
    const res = await fetch(c.base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: c.base }, body: JSON.stringify({ login: u.login, password: u.password }) });
    const sc = res.headers.getSetCookie()[0]; assert(sc.startsWith('__Host-nexus_sid='), sc); for (const a of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/']) assert(sc.includes(a), a); assert(!/domain=/i.test(sc));
  } finally { await e2.close(); }
});
test('sessão: fixação, logout real, ociosidade, expiração absoluta, troca de UA e revogação', async () => {
  const u = await env.mkUser('candidato', 'sess@x.com'); const c = env.client();
  await c.post('/api/auth/login', { login: u.login, password: u.password }); const t1 = c.sid;
  await c.post('/api/auth/password', { current: u.password, next: 'senha-nova-bem-longa-1' }); const t2 = c.sid; assert.notStrictEqual(t1, t2, 'token muda a cada mudança de privilégio');
  const old = env.client(); old.jar = { nexus_sid: t1 }; assert.strictEqual((await old.get('/api/exam/status')).status, 401, 'token antigo foi invalidado');
  assert.strictEqual((await c.get('/api/exam/status')).status, 200);
  const copy = env.client(); copy.jar = { nexus_sid: c.sid }; copy.csrf = c.csrf;
  assert.strictEqual((await c.post('/api/auth/logout')).status, 200); assert.strictEqual((await copy.get('/api/exam/status')).status, 401, 'logout invalida no servidor, não só no navegador');
  // ociosidade
  const s = await env.mkUser('fiscal', 'idle@x.com'); const { c: sc } = await env.loginAs(s); assert.strictEqual((await sc.get('/api/proctor/monitor')).status, 200);
  env.clock.t += 16 * 60e3; assert.strictEqual((await sc.get('/api/proctor/monitor')).status, 401, 'staff expira após 15 min de inatividade');
  // absoluta (candidato com atividade contínua)
  const k = await env.mkUser('candidato', 'abs@x.com'); const { c: cc } = await env.loginAs(k);
  for (let i = 0; i < 16; i++) { env.clock.t += 55 * 60e3; const r = await cc.get('/api/exam/status'); if (r.status === 401) { assert(i >= 12, 'expirou cedo demais: ' + i); return; } }
  assert.fail('sessão absoluta não expirou');
});
test('sessão roubada com outro User-Agent é revogada; admin revoga sessões', async () => {
  const u = await env.mkUser('candidato', 'ua@x.com'); const { c } = await env.loginAs(u);
  const thief = env.client(); thief.jar = Object.assign({}, c.jar); const r = await thief.get('/api/auth/me', { headers: { 'User-Agent': 'Mozilla/evil' } }); assert.strictEqual(r.data.user, null);
  assert.strictEqual((await c.get('/api/auth/me')).data.user, null, 'sessão foi revogada por suspeita de roubo');
  const a = await env.mkUser('admin', 'adm-rev@x.com'); const { c: adm } = await env.loginAs(a); const v = await env.mkUser('candidato', 'vit@x.com'); const { c: vc } = await env.loginAs(v);
  const id = env.ctx.accounts.byLogin(v.login).id; assert.strictEqual((await adm.post(`/api/admin/users/${id}/revoke-sessions`)).status, 200); assert.strictEqual((await vc.get('/api/exam/status')).status, 401);
});
test('usuário desativado perde acesso imediatamente', async () => {
  const a = await env.mkUser('admin', 'adm-dis@x.com'); const { c: adm } = await env.loginAs(a); const v = await env.mkUser('candidato', 'dis@x.com'); const { c: vc } = await env.loginAs(v);
  const id = env.ctx.accounts.byLogin(v.login).id; assert.strictEqual((await adm.patch(`/api/admin/users/${id}`, { status: 'disabled' })).status, 200);
  assert.strictEqual((await vc.get('/api/exam/status')).status, 401); assert.strictEqual((await env.client().post('/api/auth/login', { login: v.login, password: v.password })).status, 401);
});
test('token de sessão e senhas nunca aparecem no banco em claro; cookie só guarda hash', async () => {
  const u = await env.mkUser('candidato', 'hash@x.com'); const { c } = await env.loginAs(u);
  const rows = env.ctx.db.app.prepare('SELECT * FROM sessions').all(); assert(!rows.some(r => Object.values(r).includes(c.sid)));
  const us = env.ctx.db.app.prepare('SELECT pw_hash FROM users').all(); assert(us.every(r => r.pw_hash.startsWith('$argon2id$')));
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { setup } = require('./helpers');
let env; const C = {};
const ROLES = ['superadmin', 'admin', 'corretor', 'fiscal', 'candidato'];
test.before(async () => {
  env = await setup({}, { seed: true });
  for (const r of ROLES) { const u = await env.mkUser(r, `${r}@rbac.com`); C[r] = { u, ...(await env.loginAs(u)), id: env.ctx.accounts.byLogin(u.login).id }; }
});
test.after(() => env.close());

// [método, rota, corpo, funções permitidas]
const M = [
  ['GET', '/api/admin/config', undefined, ['superadmin', 'admin']],
  ['PUT', '/api/admin/config', { tempoMin: 10 }, ['superadmin', 'admin']],
  ['GET', '/api/admin/attempts', undefined, ['superadmin', 'admin', 'corretor']],
  ['GET', '/api/admin/attempts/export', undefined, ['superadmin', 'admin']],
  ['GET', '/api/admin/attempts/nada', undefined, ['superadmin', 'admin', 'corretor']],
  ['POST', '/api/admin/attempts/release', { ids: ['x'], release: false }, ['superadmin', 'admin']],
  ['POST', '/api/admin/attempts/x/invalidate', { reason: 'teste' }, ['superadmin', 'admin']],
  ['DELETE', '/api/admin/attempts/x', undefined, ['superadmin', 'admin']],
  ['GET', '/api/proctor/monitor', undefined, ['superadmin', 'admin', 'fiscal']],
  ['POST', '/api/proctor/attempts/x/terminate', { reason: 'teste' }, ['superadmin', 'admin', 'fiscal']],
  ['GET', '/api/admin/bank', undefined, ['superadmin', 'admin', 'corretor']],
  ['GET', '/api/admin/bank/export', undefined, ['superadmin', 'admin']],
  ['POST', '/api/admin/bank/import', { questoes: [] }, ['superadmin', 'admin']],
  ['POST', '/api/admin/bank/MAT-01/active', { active: true }, ['superadmin', 'admin']],
  ['GET', '/api/admin/users', undefined, ['superadmin', 'admin']],
  ['POST', '/api/admin/users', { role: 'candidato', nome: 'Fulano', login: 'fulano@x.com' }, ['superadmin', 'admin']],
  ['GET', '/api/admin/audit', undefined, ['superadmin', 'admin']],
  ['GET', '/api/admin/audit/verify', undefined, ['superadmin', 'admin']],
  ['GET', '/api/admin/system/info', undefined, ['superadmin']],
  ['POST', '/api/admin/system/backup', {}, ['superadmin']],
  ['POST', '/api/admin/system/rotate-keys', {}, ['superadmin']],
  ['GET', '/api/exam/status', undefined, ['candidato']],
  ['POST', '/api/exam/start', {}, ['candidato']],
];
test('matriz RBAC: cada função só alcança o que lhe cabe (negação por padrão)', async () => {
  let checks = 0;
  for (const [m, p, b, allowed] of M) for (const role of ROLES) {
    const r = await C[role].c.req(m, p, b); const forbidden = r.status === 403 && r.data.error && r.data.error.code === 'forbidden'; checks++;
    if (allowed.includes(role)) assert(!forbidden, `${role} deveria alcançar ${m} ${p} (obteve ${r.status} ${JSON.stringify(r.data.error)})`);
    else assert(forbidden, `${role} NÃO deveria alcançar ${m} ${p} (obteve ${r.status})`);
  }
  assert(checks >= 100);
});
test('sem sessão: toda rota protegida responde 401', async () => {
  const anon = env.client();
  for (const [m, p, b] of M) { const r = await anon.req(m, p, b, { noCsrf: true }); assert.strictEqual(r.status, 401, `${m} ${p}`); }
});
test('escalada de privilégio: admin não cria/altera admins; ninguém se auto-promove', async () => {
  const a = C.admin.c;
  for (const role of ['admin', 'superadmin']) assert.strictEqual((await a.post('/api/admin/users', { role, nome: 'Mal', login: `mal-${role}@x.com` })).status, 403);
  assert.strictEqual((await a.patch(`/api/admin/users/${C.admin.id}`, { role: 'superadmin' })).status, 403, 'auto-promoção');
  assert.strictEqual((await a.patch(`/api/admin/users/${C.candidato.id}`, { role: 'admin' })).status, 403, 'admin não altera funções');
  assert.strictEqual((await a.patch(`/api/admin/users/${C.superadmin.id}`, { status: 'disabled' })).status, 403, 'admin não desativa superadmin');
  assert.strictEqual((await a.post(`/api/admin/users/${C.superadmin.id}/reset-password`)).status, 403);
  assert.strictEqual((await a.patch(`/api/admin/users/${C.admin.id}`, { status: 'disabled' })).status, 403, 'não desativa a si mesmo');
  for (const role of ['corretor', 'fiscal', 'candidato']) assert.strictEqual((await C[role].c.post('/api/admin/users', { role: 'candidato', nome: 'X Y', login: 'y@x.com' })).status, 403);
  // mass assignment / parâmetros extras
  assert.strictEqual((await C.candidato.c.post('/api/auth/password', { current: 'a', next: 'b', role: 'superadmin' })).status, 400);
  assert.strictEqual((await a.post('/api/admin/users', { role: 'candidato', nome: 'Fulano', login: 'f2@x.com', status: 'active', mustChangePw: false })).status, 400);
  // cabeçalhos/cookies forjados não mudam a função
  const r = await C.candidato.c.get('/api/admin/users', { headers: { 'X-Role': 'admin', 'X-User-Id': C.admin.id, Authorization: 'Bearer admin' } }); assert.strictEqual(r.status, 403);
  const forged = env.client(); forged.jar = { nexus_sid: 'admin', role: 'superadmin' }; assert.strictEqual((await forged.get('/api/admin/users')).status, 401);
});
test('superadmin: criar admin exige step-up para alterar função; último superadmin é protegido', async () => {
  const s = C.superadmin.c, r1 = await s.post('/api/admin/users', { role: 'admin', nome: 'Novo Admin', login: 'novoadm@x.com' }); assert.strictEqual(r1.status, 201); assert(r1.data.tempPassword.length >= 20);
  assert.strictEqual((await s.patch(`/api/admin/users/${C.corretor.id}`, { role: 'fiscal' })).data.error.code, 'stepup_required');
  assert.strictEqual((await env.stepUp(s, C.superadmin.u)).status, 200);
  assert.strictEqual((await s.patch(`/api/admin/users/${C.corretor.id}`, { role: 'fiscal' })).status, 200);
  assert.strictEqual((await s.patch(`/api/admin/users/${C.superadmin.id}`, { role: 'admin' })).status, 403, 'nem o superadmin altera a si mesmo');
  env.ctx.db.app.prepare("UPDATE users SET role='corretor' WHERE id=?").run(C.corretor.id);
});
test('operações críticas exigem step-up (senha + TOTP) e ele expira', async () => {
  const a = C.admin.c; assert.strictEqual((await a.get('/api/admin/attempts/export')).data.error.code, 'stepup_required');
  assert.strictEqual((await a.post('/api/auth/stepup', { password: 'errada-errada-1', code: '000000' })).status, 401);
  assert.strictEqual((await env.stepUp(a, C.admin.u)).status, 200); assert.strictEqual((await a.get('/api/admin/attempts/export')).status, 200);
  env.clock.t += 6 * 60e3 - 0; // > 5 min, mas < ociosidade
  await a.get('/api/auth/me'); assert.strictEqual((await a.get('/api/admin/attempts/export')).data.error.code, 'stepup_required');
});
test('candidato jamais acessa recursos administrativos nem o gabarito pela API', async () => {
  const c = C.candidato.c; const paths = ['/api/admin/config', '/api/admin/bank', '/api/admin/bank/export', '/api/admin/bank/MAT-01/image', '/api/admin/attempts', '/api/admin/users', '/api/admin/audit', '/api/admin/system/info', '/api/proctor/monitor', '/api/admin/bank/template'];
  for (const p of paths) assert.strictEqual((await c.get(p)).status, 403, p);
});

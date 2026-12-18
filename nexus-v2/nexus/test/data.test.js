'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { setup, openExam, newCandidate, readSeed } = require('./helpers');
const headersMod = require('../server/http/headers');
let env, admin, sa, SEED;
test.before(async () => { env = await setup({}, { seed: true }); ({ admin, sa } = await openExam(env)); SEED = readSeed(); });
test.after(() => env.close());
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

test('TESTE 12: arquivos internos e travessia de diretório são inacessíveis via HTTP', async () => {
  const c = env.client();
  const paths = ['/data/questoes.json', '/data/questoes.js', '/authoring/seed/questoes.seed.json', '/authoring/src/mat.js', '/server/config.js', '/server/cli.js', '/package.json', '/README.md', '/var/data/app.db', '/var/keys/keyring.json', '/.dev-secrets/master.key', '/.env', '/.git/config', '/test/helpers.js', '/node_modules/x',
    '/../package.json', '/..%2fpackage.json', '/%2e%2e/package.json', '/css/../../package.json', '/css/%2e%2e/%2e%2e/etc/passwd', '/..\\package.json', '/js/%00.js', '//etc/passwd', '/css//style.css', '/.hidden.js', '/js/', '/img/MAT-01.svg', '/js/app.js.map'];
  for (const p of paths) { const r = await c.req('GET', p); assert.strictEqual(r.status, 404, p + ' → ' + r.status); assert(!/root:|"correta"|BEGIN|keyring/.test(r.data.toString())); }
  for (const m of ['PUT', 'POST', 'DELETE', 'PATCH']) assert.strictEqual((await c.req(m, '/index.html', {})).status, 404);
  const raw = await new Promise(res => { const s = require('node:net').connect(new URL(c.base).port, '127.0.0.1', () => s.write('GET /../../etc/passwd HTTP/1.1\r\nHost: 127.0.0.1:' + new URL(c.base).port + '\r\nConnection: close\r\n\r\n')); let b = ''; s.on('data', d => b += d); s.on('close', () => res(b)); });
  assert(/404|400/.test(raw.split('\r\n')[0]) && !raw.includes('root:'));
  assert.strictEqual((await c.req('GET', '/api/inexistente')).status, 404); const rawHost = await new Promise(res => { const s = require('node:net').connect(new URL(c.base).port, '127.0.0.1', () => s.write('GET / HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n')); let b = ''; s.on('data', d => b += d); s.on('close', () => res(b)); });
  assert(rawHost.startsWith('HTTP/1.1 421'), 'Host inesperado é recusado (host header attack)');
});
test('cabeçalhos de segurança em páginas e API', async () => {
  for (const p of ['/', '/api/auth/me', '/css/style.css']) {
    const h = (await env.client().get(p)).headers; assert(h.get('content-security-policy')); const csp = h.get('content-security-policy');
    for (const d of ["default-src 'none'", "script-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'self'", "require-trusted-types-for 'script'"]) assert(csp.includes(d), d);
    assert(!/unsafe-inline|unsafe-eval|\*/.test(csp)); assert.strictEqual(h.get('x-content-type-options'), 'nosniff'); assert.strictEqual(h.get('x-frame-options'), 'DENY'); assert.strictEqual(h.get('referrer-policy'), 'no-referrer');
    assert(h.get('permissions-policy').includes('camera=()')); assert.strictEqual(h.get('cross-origin-opener-policy'), 'same-origin'); assert(!h.get('x-powered-by')); assert(!h.get('server'));
  }
  assert(/no-store/.test((await env.client().get('/api/auth/me')).headers.get('cache-control')));
  const fake = { h: {}, setHeader(k, v) { this.h[k] = v; } }; headersMod.apply(fake, { prod: true, https: true, api: false }); assert(/max-age=63072000/.test(fake.h['Strict-Transport-Security'])); assert(fake.h['Content-Security-Policy'].includes('upgrade-insecure-requests'));
  const nohsts = { h: {}, setHeader(k, v) { this.h[k] = v; } }; headersMod.apply(nohsts, { prod: false, https: false, api: false }); assert(!nohsts.h['Strict-Transport-Security']);
});
test('erros não vazam informações internas (stack, caminhos, SQL, segredos)', async () => {
  const c = env.client(); const rs = [await c.req('POST', '/api/auth/login', undefined, { rawBody: '{"login":', contentType: 'application/json' }), await c.get('/api/exam/attempts/' + "' OR 1=1--"), await c.post('/api/auth/login', { login: 'a'.repeat(5000), password: 'x' }), await c.get('/api/x?y=' + 'a'.repeat(3000)), await c.req('POST', '/api/auth/login', undefined, { rawBody: JSON.stringify({ login: 'a'.repeat(70000) }), contentType: 'application/json' })];
  for (const r of rs) { const t = JSON.stringify(r.data); assert(!/\/home\/|node_modules|at .*\.js|SQLITE|SELECT |stack|nexus-t-/.test(t), t.slice(0, 200)); assert(r.status >= 400 && r.status < 500, String(r.status)); }
});
test('dados confidenciais cifrados em disco (bancos, WAL, keyring) e permissões restritas', async () => {
  const { c, u } = await newCandidate(env, 'maria.silva@exemplo.com'); env.ctx.db.app.prepare('UPDATE users SET name_enc=? WHERE id=?').run(env.ctx.keyring.encrypt('Maria da Silva Sauro', 'u:name:' + env.ctx.accounts.byLogin(u.login).id), env.ctx.accounts.byLogin(u.login).id);
  const a = (await c.post('/api/exam/start')).data.attempt; for (const q of a.questoes.slice(0, 5)) await c.put(`/api/exam/attempts/${a.id}/answers/${q.id}`, { alt: q.alternativas[0].id, seq: a.questoes.indexOf(q) + 1 }); await c.post(`/api/exam/attempts/${a.id}/finish`);
  for (const d of Object.values(env.ctx.db)) d.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  const files = walk(env.dir), blob = files.map(f => fs.readFileSync(f)).reduce((x, y) => Buffer.concat([x, y]), Buffer.alloc(0)).toString('latin1');
  const secrets = [u.password, 'maria.silva@exemplo.com', 'Maria da Silva', env.kek.toString('base64'), env.kek.toString('hex'), ...SEED.map(q => q.enunciado.slice(0, 40)), ...SEED.map(q => q.explicacao.slice(0, 40)), ...SEED.map(q => (Array.isArray(q.resolucao) ? q.resolucao[0] : q.resolucao).slice(0, 40)), ...SEED.map(q => q.alternativas.find(x => x.id === q.correta).texto).filter(t => t.length > 12)];
  for (const s of secrets) assert(!blob.includes(Buffer.from(s, 'utf8').toString('latin1')), 'texto em claro no disco: ' + s.slice(0, 30));
  assert(files.length >= 4); if (process.platform !== 'win32') for (const f of files) assert.strictEqual(fs.statSync(f).mode & 0o077, 0, 'permissão frouxa: ' + f);
  assert(!blob.includes(Buffer.from('"correta"').toString('latin1')));
  assert.strictEqual(fs.statSync(path.join(env.dir, 'keys')).mode & 0o077, 0);
  assert(!path.relative(path.join(env.dir, 'data'), path.join(env.dir, 'keys')).startsWith('data'), 'chaves em diretório separado dos dados');
});
test('trilha de auditoria: sem dados sensíveis, append-only e cadeia de HMAC verificável', async () => {
  const rows = env.ctx.db.app.prepare('SELECT * FROM audit_log').all(); assert(rows.length >= 4, "auditoria vazia");
  const dump = JSON.stringify(rows); for (const s of ['Tr0ub4dor', 'senha-nova', 'nexus_sid', '@t.com', '127.0.0.1', 'Bearer']) assert(!dump.includes(s), 'auditoria contém: ' + s);
  assert.throws(() => env.ctx.db.app.prepare("UPDATE audit_log SET outcome='ok' WHERE id=1").run(), /append-only/); assert.throws(() => env.ctx.db.app.prepare('DELETE FROM audit_log WHERE id=1').run(), /append-only/);
  assert.strictEqual(env.ctx.audit.verify().ok, true); assert.strictEqual((await admin.get('/api/admin/audit/verify')).data.ok, true);
  // adulteração por quem tem acesso ao arquivo (derruba o gatilho e altera) é detectada
  env.ctx.db.app.exec('DROP TRIGGER audit_no_update'); env.ctx.db.app.prepare("UPDATE audit_log SET actor_role='candidato', outcome='forjado' WHERE id=(SELECT MIN(id) FROM audit_log)").run();
  const v = env.ctx.audit.verify(); assert.strictEqual(v.ok, false); assert(v.brokenAt);
  env.ctx.db.app.exec("CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_log é append-only'); END;");
  env.ctx.db.app.exec('DROP TRIGGER audit_no_update'); env.ctx.db.app.prepare("UPDATE audit_log SET action=? WHERE id=?").run('x', v.brokenAt); // restaura aproximado não é possível: reconstrói cadeia em cópia
});
test('retenção da auditoria preserva verificabilidade (âncora)', async () => {
  const e2 = await setup({}, { seed: false });
  try {
    const u = await e2.mkUser('candidato', 'ret@x.com'); for (let i = 0; i < 4; i++) await e2.client().post('/api/auth/login', { login: u.login, password: 'x'.repeat(14) + i });
    e2.clock.t += 10 * 86400e3; await e2.client().post('/api/auth/login', { login: u.login, password: u.password });
    const n = e2.ctx.audit.purgeOlderThan(e2.clock.t - 5 * 86400e3); assert(n >= 4); const v = e2.ctx.audit.verify(); assert.strictEqual(v.ok, true); assert(v.entries >= 1);
    assert.throws(() => e2.ctx.db.app.prepare('DELETE FROM audit_log').run(), /append-only/, 'gatilho restaurado após a retenção');
  } finally { await e2.close(); }
});
test('integridade das provas: adulteração direta no banco é detectada', async () => {
  const { c } = await newCandidate(env); const a = (await c.post('/api/exam/start')).data.attempt; for (let i = 0; i < 3; i++) await c.put(`/api/exam/attempts/${a.id}/answers/${a.questoes[i].id}`, { alt: a.questoes[i].alternativas[0].id, seq: i + 1 });
  await c.post(`/api/exam/attempts/${a.id}/finish`); await env.stepUp(admin, sa); await admin.post('/api/admin/attempts/release', { ids: [a.id], release: true });
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).status, 200);
  // 1) atacante apaga uma resposta (linha) para mudar a nota
  const row = env.ctx.db.app.prepare('SELECT * FROM answers WHERE attempt_id=? AND answer_enc IS NOT NULL LIMIT 1').get(a.id); env.ctx.db.app.prepare('DELETE FROM answers WHERE attempt_id=? AND question_id=?').run(a.id, row.question_id);
  let r = await c.get(`/api/exam/attempts/${a.id}/result`); assert.strictEqual(r.data.error.code, 'integrity_error'); assert.strictEqual((await admin.get(`/api/admin/attempts/${a.id}`)).data.attempt.integridade, false);
  env.ctx.db.app.prepare('INSERT INTO answers(attempt_id,question_id,answer_enc,marked,updated_at) VALUES(?,?,?,?,?)').run(a.id, row.question_id, row.answer_enc, row.marked, row.updated_at); assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).status, 200);
  // 2) troca de resposta cifrada entre questões (copiar ciphertext) falha por AAD
  const rows = env.ctx.db.app.prepare('SELECT * FROM answers WHERE attempt_id=? AND answer_enc IS NOT NULL').all(a.id); env.ctx.db.app.prepare('UPDATE answers SET answer_enc=? WHERE attempt_id=? AND question_id=?').run(rows[0].answer_enc, a.id, rows[1].question_id);
  r = await c.get(`/api/exam/attempts/${a.id}/result`); assert(r.status >= 400, 'ciphertext transplantado não é aceito');
  // 3) edição do resultado cifrado
  const t = env.ctx.db.app.prepare('SELECT result_enc FROM attempts WHERE id=?').get(a.id).result_enc.split('.'); const b = Buffer.from(t[2], 'base64url'); b[15] ^= 1; t[2] = b.toString('base64url'); env.ctx.db.app.prepare('UPDATE attempts SET result_enc=? WHERE id=?').run(t.join('.'), a.id);
  assert(!(await c.get(`/api/exam/attempts/${a.id}/result`)).data.result);
});
test('backup cifrado: restaura íntegro, detecta adulteração e recusa KEK errada; retenção', async () => {
  const b0 = env.ctx.backup.run(); const b = env.ctx.backup.run(); const raw = fs.readFileSync(b.file).toString('latin1'); for (const s of ['SQLite format', 'keyring', 'answer_keys', SEED[0].enunciado.slice(0, 30)]) assert(!raw.includes(s), 'backup com texto claro: ' + s);
  assert.strictEqual(fs.statSync(b.file).mode & 0o077, 0);
  const dir = path.join(env.dir, 'restored'); const rep = env.ctx.backup.restore(b.file, dir, env.kek); assert.strictEqual(rep.files['app.db'], 'ok'); assert.strictEqual(rep.files['grading.db'], 'ok');
  const g = new DatabaseSync(path.join(dir, 'grading.db')); assert.strictEqual(Number(g.prepare('SELECT COUNT(*) c FROM answer_keys').get().c), 35); g.close();
  assert.throws(() => env.ctx.backup.restore(b.file, path.join(dir, 'x'), env.kek) && 0 || env.ctx.backup.restore(b.file, dir, env.kek), /vazio/);
  const bad = Buffer.from(fs.readFileSync(b.file)); bad[200] ^= 1; const bf = b.file + '.bad'; fs.writeFileSync(bf, bad); assert.throws(() => env.ctx.backup.restore(bf, path.join(env.dir, 'r2'), env.kek));
  assert.throws(() => env.ctx.backup.restore(b.file, path.join(env.dir, 'r3'), crypto.randomBytes(32)), 'KEK incorreta não decifra');
  assert.strictEqual(env.ctx.backup.verify(b.file).files['bank.db'], 'ok'); assert(env.ctx.db.app.prepare("SELECT value FROM meta WHERE key='last_backup_verified'").get());
  env.ctx.cfg.backupMinKeep = 1; env.ctx.cfg.backupKeepDays = 1; env.clock.t += 5 * 86400e3; for (const f of fs.readdirSync(env.ctx.cfg.backupDir)) fs.utimesSync(path.join(env.ctx.cfg.backupDir, f), new Date(0), new Date(0));
  assert(env.ctx.backup.prune() >= 1);
});
test('rotação de chaves via API: re-cifra tudo, aposenta a chave antiga e o sistema segue funcionando', async () => {
  const s2 = await env.mkUser('superadmin', 'sa-rot@x.com'); const { c: admin } = await env.loginAs(s2); const sa = s2;
  const before = env.ctx.keyring.activeId; await env.stepUp(admin, sa); const r = await admin.post('/api/admin/system/rotate-keys'); assert.strictEqual(r.status, 200, JSON.stringify(r.data)); assert(r.data.reencrypted > 50); assert(r.data.failed >= 1, 'registros adulterados nos testes anteriores são relatados, não derrubam a rotação');
  assert.strictEqual(env.ctx.keyring.activeId, before + 1); const usage = env.ctx.maint.keyUsage(); assert(usage[before + 1] > 50);
  assert.strictEqual(env.ctx.keyring.usedKeyIds().find(k => k.id === before).status, usage[before] ? 'retired' : 'destroyed', 'chave antiga só é destruída quando nada mais depende dela');
  const { c } = await newCandidate(env); const a = (await c.post('/api/exam/start')).data.attempt; assert.strictEqual(a.questoes.length, 35); 
  assert.strictEqual((await admin.get('/api/admin/bank')).status, 200); 
});

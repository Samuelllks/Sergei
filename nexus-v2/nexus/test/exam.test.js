'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { setup, openExam, newCandidate, readSeed } = require('./helpers');
let env, admin, sa, SEED; const KEYSET = new Set(['correta', 'resolucao', 'explicacao', 'formulas', 'referencias', 'gabarito', 'escolhida', 'situacao', 'acertos', 'percentual', 'chave']);
const keysOf = (o, acc = new Set()) => { if (Array.isArray(o)) o.forEach(x => keysOf(x, acc)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { acc.add(k); keysOf(v, acc); } return acc; };
const KEYS = { test: str => { const o = typeof str === 'string' ? JSON.parse(str) : str; return [...keysOf(o)].some(k => KEYSET.has(k)); } };
test.before(async () => { env = await setup({}, { seed: true }); ({ admin, sa } = await openExam(env)); SEED = Object.fromEntries(readSeed().map(q => [q.id, q])); });
test.after(() => env.close());
const seqs = new WeakMap();
async function start(c) { const r = await c.post('/api/exam/start'); assert.strictEqual(r.status, 200, JSON.stringify(r.data)); seqs.set(c, 0); return r.data.attempt; }
const ans = async (c, aid, qid, alt, extra = {}) => { const s = (seqs.get(c) || 0) + 1; seqs.set(c, s); return c.put(`/api/exam/attempts/${aid}/answers/${qid}`, Object.assign({ alt, seq: s }, extra)); };
const release = async (ids, v = true) => { await env.stepUp(admin, sa); return admin.post('/api/admin/attempts/release', { ids, release: v }); };
const cfg = async (patch) => { const cur = (await admin.get('/api/admin/config')).data.config; return admin.put('/api/admin/config', Object.assign({}, cur, patch, patch.correcao ? { correcao: Object.assign({}, cur.correcao, patch.correcao) } : {})); };

test('TESTE 1/10: durante a prova nada do gabarito chega ao navegador (nenhuma resposta da API)', async () => {
  const { c } = await newCandidate(env); const seen = [];
  const st = await c.get('/api/exam/status'); seen.push(st.data);
  const a = await start(c); seen.push(a); assert.strictEqual(a.questoes.length, 35);
  for (const q of a.questoes) { assert.strictEqual(q.alternativas.length, 5); assert.deepStrictEqual(Object.keys(q.alternativas[0]).sort(), ['id', 'texto']); }
  seen.push((await c.get(`/api/exam/attempts/${a.id}`)).data);
  assert(!KEYS.test(seen), 'a resposta da API contém campo de gabarito');
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).status, 409, 'resultado indisponível durante a prova');
  const r = await ans(c, a.id, a.questoes[0].id, a.questoes[0].alternativas[0].id); assert(!KEYS.test(r.data), 'salvar resposta não revela acerto');
  for (const q of a.questoes.filter(x => x.imagem)) { const im = await c.get(q.imagem.url); assert.strictEqual(im.status, 200); assert.strictEqual(im.headers.get('content-type'), 'image/svg+xml'); assert(im.headers.get('content-security-policy').includes('sandbox')); }
});
test('correção no servidor: nota correta (35/35, 0/35, parcial) e embaralhamento por candidato', async () => {
  await cfg({ maxTentativas: 3 });
  const mk = async (fn) => { const { c } = await newCandidate(env); const a = await start(c); for (const q of a.questoes) await ans(c, a.id, q.id, fn(q, a)); await c.post(`/api/exam/attempts/${a.id}/finish`); return { c, a }; };
  const wrongOf = q => SEED[q.id].alternativas.find(x => x.id !== SEED[q.id].correta).id;
  const all = await mk(q => SEED[q.id].correta), none = await mk(wrongOf), part = await mk((q, a) => a.questoes.indexOf(q) < 10 ? SEED[q.id].correta : wrongOf(q));
  await release([all, none, part].map(x => x.a.id));
  const res = async x => (await x.c.get(`/api/exam/attempts/${x.a.id}/result`)).data.result;
  assert.strictEqual((await res(all)).acertos, 35); assert.strictEqual((await res(none)).acertos, 0); const p = await res(part); assert.strictEqual(p.acertos, 10); assert.strictEqual(p.questoes.length, 35);
  const orders = new Set([all, none, part].map(x => x.a.questoes[0].alternativas.map(z => z.id).join('')));
  assert(orders.size >= 1); const o1 = all.a.questoes.map(q => q.alternativas.map(z => z.id).join('')).join(','), o2 = none.a.questoes.map(q => q.alternativas.map(z => z.id).join('')).join(','); assert.notStrictEqual(o1, o2, 'alternativas embaralhadas por candidato');
  await cfg({ maxTentativas: 1 });
});
test('TESTE 3: candidato não altera a própria nota (campos extras, finish forjado, resposta inexistente)', async () => {
  const { c } = await newCandidate(env); const a = await start(c), q = a.questoes[0];
  for (const extra of [{ correta: true }, { score: 35 }, { acertos: 35 }, { startedAt: 1 }]) assert.strictEqual((await ans(c, a.id, q.id, q.alternativas[0].id, extra)).status, 400);
  assert.strictEqual((await ans(c, a.id, q.id, 'Z')).status, 400, 'alternativa inexistente'); assert.strictEqual((await ans(c, a.id, 'MAT-01-XX', 'A')).status, 400, 'questão fora da prova');
  assert.strictEqual((await ans(c, a.id, q.id, q.alternativas[0].id)).status, 200);
  const f = await c.post(`/api/exam/attempts/${a.id}/finish`, { acertos: 35, total: 35, score: 100 }); assert.strictEqual(f.status, 200);
  await release([a.id]); const r = (await c.get(`/api/exam/attempts/${a.id}/result`)).data.result; assert(r.acertos <= 1, 'nota calculada só no servidor'); assert.strictEqual(r.total, 35);
  assert.strictEqual((await ans(c, a.id, q.id, q.alternativas[1].id)).data.error.code, 'attempt_closed', 'sem alterar respostas após encerrar');
});
test('TESTE 4: candidato não consulta provas/resultados de terceiros (IDOR/BOLA)', async () => {
  const A = await newCandidate(env), B = await newCandidate(env); const a = await start(A.c); await A.c.post(`/api/exam/attempts/${a.id}/finish`); await release([a.id]);
  const qid = a.questoes.find(q => q.imagem).id;
  for (const [m, p, b] of [['GET', `/api/exam/attempts/${a.id}`], ['GET', `/api/exam/attempts/${a.id}/result`], ['PUT', `/api/exam/attempts/${a.id}/answers/${qid}`, { alt: 'A', seq: 1 }], ['POST', `/api/exam/attempts/${a.id}/finish`, {}], ['POST', `/api/exam/attempts/${a.id}/events`, { type: 'blur' }], ['GET', `/api/exam/attempts/${a.id}/images/${qid}`]]) {
    const r = await B.c.req(m, p, b); assert.strictEqual(r.status, 404, `${m} ${p}`); assert(!KEYS.test(r.data));
  }
  assert.strictEqual((await B.c.get('/api/exam/attempts/a_inexistente')).status, 404, 'mesma resposta para id inexistente: não revela existência');
  assert((await env.ctx.audit.list({ action: 'security.idor_attempt' })).length >= 6, 'tentativas de IDOR são auditadas');
  const st = (await A.c.get('/api/exam/status')).data; assert(!JSON.stringify((await B.c.get('/api/exam/status')).data).includes(a.id));
});
test('TESTE 5: tempo controlado pelo relógio do servidor', async () => {
  await cfg({ tempoMin: 10 }); const { c } = await newCandidate(env); const a = await start(c); assert.strictEqual(a.remainingSec, 600);
  const r1 = await ans(c, a.id, a.questoes[0].id, a.questoes[0].alternativas[0].id, {}); assert.strictEqual(r1.status, 200);
  assert.strictEqual((await ans(c, a.id, a.questoes[1].id, 'A', { deadlineAt: 9e12, remainingSec: 99999 })).status, 400, 'o cliente não envia nem altera o tempo');
  env.clock.t += 9 * 60e3 + 50e3; await c.get('/api/auth/me'); const r2 = await ans(c, a.id, a.questoes[1].id, a.questoes[1].alternativas[0].id); assert.strictEqual(r2.status, 200); assert(r2.data.remainingSec <= 10);
  env.clock.t += 11e3; const late = await ans(c, a.id, a.questoes[2].id, a.questoes[2].alternativas[0].id); assert.strictEqual(late.status, 409); assert.strictEqual(late.data.error.code, 'time_over');
  const g = (await c.get(`/api/exam/attempts/${a.id}`)).data.attempt; assert.strictEqual(g.status, 'encerrada'); assert.strictEqual(g.closeReason, 'tempo');
  const row = env.ctx.db.app.prepare('SELECT closed_at,deadline_at FROM attempts WHERE id=?').get(a.id); assert(row.closed_at <= row.deadline_at, 'encerramento registrado no prazo');
  await cfg({ tempoMin: 60 });
});
test('varredura encerra e corrige provas vencidas mesmo sem o candidato', async () => {
  await cfg({ tempoMin: 5 }); const { c } = await newCandidate(env); const a = await start(c); await ans(c, a.id, a.questoes[0].id, a.questoes[0].alternativas[0].id);
  env.clock.t += 6 * 60e3; assert.strictEqual(env.ctx.exam.sweep(), 1);
  const row = env.ctx.db.app.prepare('SELECT status,close_reason,result_enc FROM attempts WHERE id=?').get(a.id); assert.deepStrictEqual([row.status, row.close_reason, !!row.result_enc], ['encerrada', 'tempo', true]);
  await cfg({ tempoMin: 60 });
});
test('TESTE 9: respostas duplicadas, replay, finish repetido e início concorrente', async () => {
  const { c } = await newCandidate(env); const [r1, r2, r3, r4, r5] = await Promise.all([1, 2, 3, 4, 5].map(() => c.post('/api/exam/start')));
  const oks = [r1, r2, r3, r4, r5].filter(r => r.status === 200); assert.strictEqual(oks.length, 1, 'exatamente um início vence'); assert([r1, r2, r3, r4, r5].filter(r => [403, 409].includes(r.status)).length === 4, 'os demais são recusados (limite/ativa)');
  const a = oks[0].data.attempt, q = a.questoes[0]; seqs.set(c, 0);
  assert.strictEqual((await ans(c, a.id, q.id, q.alternativas[0].id)).status, 200);
  const replay = await c.put(`/api/exam/attempts/${a.id}/answers/${q.id}`, { alt: q.alternativas[1].id, seq: 1 }); assert.strictEqual(replay.data.error.code, 'stale_seq', 'replay da mesma requisição');
  assert.strictEqual((await c.put(`/api/exam/attempts/${a.id}/answers/${q.id}`, { alt: q.alternativas[1].id, seq: 0 })).status, 400);
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}`)).data.attempt.respostas[q.id], q.alternativas[0].id, 'resposta original preservada');
  const fs = await Promise.all([1, 2, 3, 4, 5].map(() => c.post(`/api/exam/attempts/${a.id}/finish`))); assert(fs.every(r => r.status === 200 && r.data.attempt.status === 'encerrada'));
  assert.strictEqual(Number(env.ctx.db.app.prepare("SELECT COUNT(*) c FROM attempts WHERE id=? AND status='encerrada'").get(a.id).c), 1);
  const res = JSON.parse(env.ctx.keyring.decrypt(env.ctx.db.app.prepare('SELECT result_enc FROM attempts WHERE id=?').get(a.id).result_enc, 'at:result:' + a.id)); assert.strictEqual(res.total, 35);
  assert.strictEqual((await c.post('/api/exam/start')).data.error.code, 'attempt_limit', 'nova tentativa acima do limite');
  assert(Number(env.ctx.db.app.prepare("SELECT flags f FROM attempts WHERE id=?").get(a.id).f) >= 1, 'tentativas anômalas viram alertas');
});
test('liberação: privado por padrão; só o admin libera (com step-up); flags controlam cada campo', async () => {
  await cfg({ maxTentativas: 5, correcao: { modo: 'bloqueada', nota: true, alternativaCorreta: true, alternativaEscolhida: true, resolucao: false, formulas: false, explicacao: true, referencias: false } });
  const { c } = await newCandidate(env); const a = await start(c); for (const q of a.questoes) await ans(c, a.id, q.id, SEED[q.id].correta); await c.post(`/api/exam/attempts/${a.id}/finish`);
  const r0 = (await c.get(`/api/exam/attempts/${a.id}/result`)).data.result; assert.strictEqual(r0.released, false); assert(!KEYS.test(r0) && r0.acertos === undefined, 'nada vaza antes da liberação');
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/images/${a.questoes.find(q => q.imagem).id}`)).status, 403, 'figuras só durante a prova ou após liberação');
  assert.strictEqual((await c.post('/api/admin/attempts/release', { ids: [a.id], release: true })).status, 403, 'candidato não libera');
  const adm2 = await env.mkUser('admin', 'adm-rel@x.com'); const { c: a2 } = await env.loginAs(adm2);
  assert.strictEqual((await a2.post('/api/admin/attempts/release', { ids: [a.id], release: true })).data.error.code, 'stepup_required');
  await release([a.id]); const r1 = (await c.get(`/api/exam/attempts/${a.id}/result`)).data.result; assert.strictEqual(r1.released, true); assert.strictEqual(r1.acertos, 35);
  const q0 = r1.questoes[0]; assert(q0.correta && q0.explicacao && q0.escolhida); for (const f of ['resolucao', 'formulas', 'referencias']) assert(!(f in q0), f + ' não deveria ser enviado');
  await release([a.id], false); assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).data.result.released, false, 'bloqueio volta a esconder');
  await cfg({ correcao: { modo: 'apos_encerramento_geral' } }); assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).data.result.released, false, 'prova ainda aberta');
  await cfg({ provaAberta: false }); const b = await newCandidate(env); assert.strictEqual((await b.c.post('/api/exam/start')).data.error.code, 'exam_closed');
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).data.result.released, false, 'ainda há provas em andamento de outros candidatos');
  for (const x of env.ctx.db.app.prepare("SELECT * FROM attempts WHERE status='em_andamento'").all()) env.ctx.exam.finish(x, 'manual');
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}/result`)).data.result.released, true, 'liberado após o encerramento geral');
  await cfg({ provaAberta: true, correcao: { modo: 'bloqueada' } });
});
test('eventos de fiscalização, monitor do fiscal (sem notas) e encerramento pelo fiscal', async () => {
  const { c, u } = await newCandidate(env, 'monitorado'); const a = await start(c); for (const t of ['blur', 'copy', 'paste', 'focus', 'xpto']) await c.post(`/api/exam/attempts/${a.id}/events`, { type: t });
  assert.strictEqual((await c.post(`/api/exam/attempts/${a.id}/events`, { type: 'x', extra: 1 })).status, 400);
  const f = await env.mkUser('fiscal', 'fiscal-mon@x.com'); const { c: fc } = await env.loginAs(f); const m = (await fc.get('/api/proctor/monitor')).data;
  const me = m.emAndamento.find(x => x.id === a.id); assert(me && me.flags >= 3); assert(!/acertos|percentual|correta|nota/i.test(JSON.stringify(m)), 'fiscal não vê notas nem gabarito');
  assert.strictEqual((await fc.get(`/api/admin/attempts/${a.id}`)).status, 403);
  assert.strictEqual((await fc.post(`/api/proctor/attempts/${a.id}/terminate`, { reason: 'comportamento suspeito' })).status, 200);
  assert.strictEqual((await c.get(`/api/exam/attempts/${a.id}`)).data.attempt.closeReason, 'fiscal');
});
test('admin: detalhe completo, anulação, exclusão lógica, exportação CSV segura e auditoria', async () => {
  await cfg({ maxTentativas: 5 });   const evil = await env.mkUser('candidato', 'evil@x.com', '=HYPERLINK("http://evil","x")'); const { c: ec } = await env.loginAs(evil); const a = await start(ec); await ec.post(`/api/exam/attempts/${a.id}/finish`);
  const d = (await admin.get(`/api/admin/attempts/${a.id}`)).data.attempt; assert.strictEqual(d.integridade, true); assert(d.questoes[0].correta && d.questoes[0].resolucao, 'admin vê o gabarito completo');
  await env.stepUp(admin, sa); const csv = (await admin.get('/api/admin/attempts/export?format=csv')).data.toString('utf8'); assert(csv.includes(`"'=HYPERLINK`) && !csv.includes(';"=HYPERLINK'), 'CSV neutraliza injeção de fórmula');
  assert.strictEqual((await admin.post(`/api/admin/attempts/${a.id}/invalidate`, { reason: 'fraude' })).status, 200); assert.strictEqual((await ec.get(`/api/exam/attempts/${a.id}/result`)).data.result.anulada, true);
  assert.strictEqual((await admin.del(`/api/admin/attempts/${a.id}`)).status, 200); assert.strictEqual((await admin.get(`/api/admin/attempts/${a.id}`)).status, 404);
  assert.strictEqual(Number(env.ctx.db.app.prepare('SELECT COUNT(*) c FROM attempts WHERE id=?').get(a.id).c), 1, 'exclusão lógica: dado preservado');
  const acts = new Set((await admin.get('/api/admin/audit?limit=500')).data.items.map(i => i.action)); for (const x of ['attempt.start', 'attempt.finish', 'results.export', 'attempt.invalidate', 'attempt.delete', 'attempt.admin_view', 'results.release', 'auth.login', 'config.update']) assert(acts.has(x), 'falta auditoria: ' + x);
});

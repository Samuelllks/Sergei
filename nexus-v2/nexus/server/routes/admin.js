'use strict';
const { T, parse, csvCell } = require('../services/validate');
const { E } = require('../http/errors');
const rbac = require('../rbac');
const crypto = require('node:crypto');
const tokens = require('../crypto/tokens');
const { QSCHEMA } = require('../services/bank');

function register(ctx) {
  const { route, accounts: A, exam: X, bank, appcfg, audit, RAW } = ctx;
  const ST = { auth: 'full', stepUp: true };
  const page = c => ({ limit: Math.min(Math.max(parseInt(c.query.limit, 10) || 50, 1), 200), offset: Math.max(parseInt(c.query.offset, 10) || 0, 0) });
  const act = c => ({ id: c.cur.user.id, role: c.role });
  const idStr = T.str({ re: /^[A-Za-z0-9_-]{1,64}$/ });
  const download = (c, name, mime, text) => {
    const b = Buffer.from(text, 'utf8');
    c.res.writeHead(200, { 'Content-Type': mime, 'Content-Length': b.length, 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' }); c.res.end(b); return RAW;
  };
  const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : 0;

  // ───────── configuração ─────────
  route('GET', '/api/admin/config', { auth: 'full', perm: 'config:read' }, c => ({ config: appcfg.get(), banco: bank.stats() }));
  route('PUT', '/api/admin/config', { auth: 'full', perm: 'config:write', write: true, limit: 'write' }, c => {
    const r = appcfg.set(c.body === undefined ? {} : c.body, act(c)); audit.log({ actor: act(c), action: 'config.update', ip: c.ip, detail: { fields: r.changed } }); return r;
  });

  // ───────── resultados ─────────
  route('GET', '/api/admin/attempts', { auth: 'full', perm: 'attempts:list' }, c => X.adminList(Object.assign({ status: ['em_andamento', 'encerrada', 'anulada'].includes(c.query.status) ? c.query.status : undefined, q: (c.query.q || '').slice(0, 80) }, page(c))));
  route('GET', '/api/admin/attempts/export', Object.assign({ perm: 'attempts:export', limit: 'heavy' }, ST), c => {
    const format = c.query.format === 'json' ? 'json' : 'csv', rows = X.exportRows();
    audit.log({ actor: act(c), action: 'results.export', ip: c.ip, detail: { format, count: rows.length } });
    if (format === 'json') return download(c, 'resultados-nexus.json', 'application/json', JSON.stringify(rows, null, 1));
    const head = ['candidato', 'login', 'status', 'inicio', 'fim', 'acertos', 'total', 'percentual', 'liberada', 'alertas'];
    const lines = [head.join(';')].concat(rows.map(r => [r.candidato, r.login, r.status, new Date(r.startedAt).toISOString(), r.closedAt ? new Date(r.closedAt).toISOString() : '', r.acertos ?? '', r.total ?? '', r.percentual ?? '', r.released ? 'sim' : 'não', r.flags].map(csvCell).join(';')));
    return download(c, 'resultados-nexus.csv', 'text/csv; charset=utf-8', '﻿' + lines.join('\n'));
  });
  route('GET', '/api/admin/attempts/:id', { auth: 'full', perm: 'attempts:read' }, c => {
    const d = X.adminDetail(c.params.id); audit.log({ actor: act(c), action: 'attempt.admin_view', target: { type: 'attempt', id: c.params.id }, ip: c.ip }); return { attempt: d };
  });
  route('POST', '/api/admin/attempts/release', { auth: 'full', perm: 'attempts:release', write: true, limit: 'write', body: T.obj({ ids: T.arr(idStr, { min: 1, max: 500 }), release: T.bool() }) }, c => {
    if (c.body.release && c.cur.session.stepup_until < ctx.now()) throw E.forbidden('Confirme sua identidade para liberar gabaritos.', 'stepup_required');
    return { changed: X.release(c.body.ids, c.body.release, act(c), c.ip) };
  });
  route('POST', '/api/admin/attempts/:id/invalidate', Object.assign({ perm: 'attempts:invalidate', write: true, limit: 'write', body: T.obj({ reason: T.str({ min: 3, max: 300 }) }) }, ST), c => { X.invalidate(c.params.id, c.body.reason, act(c), c.ip); });
  route('DELETE', '/api/admin/attempts/:id', Object.assign({ perm: 'attempts:delete', write: true, limit: 'write' }, ST), c => { X.softDelete(c.params.id, act(c), c.ip); });

  // ───────── fiscalização ─────────
  route('GET', '/api/proctor/monitor', { auth: 'full', perm: 'proctor:monitor' }, c => X.monitor());
  route('POST', '/api/proctor/attempts/:id/terminate', { auth: 'full', perm: 'proctor:terminate', write: true, limit: 'write', body: T.obj({ reason: T.str({ min: 3, max: 300 }) }) }, c => {
    const a = X.getAttempt(c.params.id); if (!a) throw E.notFound();
    if (a.status !== 'em_andamento') throw E.conflict('A prova não está em andamento.', 'attempt_closed');
    X.finishBy(a, 'fiscal', act(c), c.ip); audit.log({ actor: act(c), action: 'attempt.terminate_reason', target: { type: 'attempt', id: a.id }, ip: c.ip, detail: { reason: c.body.reason } });
  });

  // ───────── banco de questões ─────────
  route('GET', '/api/admin/bank', { auth: 'full', perm: 'bank:read' }, c => {
    const withKey = rbac.can(c.role, 'bank:read:key');
    return { stats: bank.stats(), items: bank.rows(false).map(r => withKey ? bank.adminView(r) : Object.assign(bank.publicOf(r), { ativa: !!r.active })).map(q => Object.assign(q, { imagem: q.imagem ? Object.assign(q.imagem, { url: `/api/admin/bank/${q.id}/image` }) : null })) };
  });
  route('GET', '/api/admin/bank/export', Object.assign({ perm: 'bank:export', limit: 'heavy' }, ST), c => {
    const items = bank.rows(false).map(r => { const v = bank.adminView(r), im = bank.image(r.id); return { id: v.id, disciplina: v.disciplina, assunto: v.assunto, nivel: v.nivel, origem: v.origem, enunciado: v.enunciado,
      imagem: v.imagem ? { svg: im.mime === 'image/svg+xml' ? im.bytes.toString('utf8') : undefined, data: im.mime !== 'image/svg+xml' ? `data:${im.mime};base64,${im.bytes.toString('base64')}` : undefined, alt: v.imagem.alt, legenda: v.imagem.legenda } : null,
      codigo: v.codigo, formula: v.formula, alternativas: v.alternativas, correta: v.chave.correta, resolucao: v.chave.resolucao, formulas: v.chave.formulas, explicacao: v.chave.explicacao, referencias: v.chave.referencias }; });
    audit.log({ actor: act(c), action: 'bank.export', ip: c.ip, detail: { count: items.length } });
    return download(c, 'banco-completo.json', 'application/json', JSON.stringify({ versao: 1, questoes: items }, null, 1));
  });
  route('GET', '/api/admin/bank/template', { auth: 'full', perm: 'bank:read' }, c => ({ versao: 1, questoes: [{ id: 'NOVA-01', disciplina: 'Matemática', assunto: 'Assunto da questão', nivel: 'dificil', origem: 'autoral', enunciado: 'Texto do enunciado.', imagem: null, codigo: null, formula: null,
    alternativas: ['A', 'B', 'C', 'D', 'E'].map(i => ({ id: i, texto: 'Alternativa ' + i })), correta: 'A', resolucao: ['Passo 1', 'Passo 2'], formulas: ['f = m·a'], explicacao: 'Explicação técnica.', referencias: ['Autor. Título. Editora.'] }] }));
  route('GET', '/api/admin/bank/:id/image', { auth: 'full', perm: 'bank:read' }, c => { const im = bank.image(c.params.id); if (!im) throw E.notFound(); return ctx.sendImage(c, im); });
  route('POST', '/api/admin/bank/import', Object.assign({ perm: 'bank:import', write: true, limit: 'heavy', bodyMax: 8 * 1024 * 1024 }, ST), c => {
    const r = bank.importBatch(c.body, act(c)); audit.log({ actor: act(c), action: 'bank.import', ip: c.ip, detail: { imported: r.imported.length, rejected: r.rejected.length, ids: r.imported.slice(0, 50) } }); return r;
  });
  route('POST', '/api/admin/bank/:id/active', Object.assign({ perm: 'bank:toggle', write: true, limit: 'write', body: T.obj({ active: T.bool() }) }, ST), c => {
    bank.setActive(c.params.id, c.body.active); audit.log({ actor: act(c), action: 'bank.toggle', target: { type: 'question', id: c.params.id }, ip: c.ip, detail: { active: c.body.active } });
  });

  // ───────── usuários ─────────
  const ROLE = T.oneOf(...rbac.ROLES);
  route('GET', '/api/admin/users', { auth: 'full', perm: 'users:read' }, c => A.list({ role: rbac.ROLES.includes(c.query.role) ? c.query.role : undefined, q: (c.query.q || '').slice(0, 80), ...page(c) }));
  route('POST', '/api/admin/users', Object.assign({ perm: 'users:manage', write: true, limit: 'write', body: T.obj({ role: ROLE, nome: T.str({ min: 2, max: 120 }), login: T.str({ min: 3, max: 80 }), password: T.opt(T.str({ min: 1, max: 128, trim: false })) }) }, { auth: 'full' }), async c => {
    const r = await A.createUser(c.body, act(c)); audit.log({ actor: act(c), action: 'user.create', target: { type: 'user', id: r.id }, ip: c.ip, detail: { role: r.role } }); c.status = 201; return r;
  });
  route('POST', '/api/admin/users/bulk', { auth: 'full', perm: 'users:manage', write: true, limit: 'heavy', bodyMax: 512 * 1024, body: T.obj({ role: T.oneOf('candidato', 'fiscal', 'corretor'), itens: T.arr(T.obj({ nome: T.str({ min: 2, max: 120 }), login: T.opt(T.str({ min: 3, max: 80 })) }), { min: 1, max: 200 }) }) }, async c => {
    const out = [], falhas = [];
    for (const [i, it] of c.body.itens.entries()) {
      const login = it.login || 'c' + crypto.randomBytes(5).toString('hex');
      try { const r = await A.createUser({ role: c.body.role, nome: it.nome, login }, act(c)); out.push({ nome: it.nome, login: r.login, tempPassword: r.tempPassword }); } catch (e) { falhas.push(`#${i + 1}: ${e.message}`); }
    }
    audit.log({ actor: act(c), action: 'user.bulk_create', ip: c.ip, detail: { role: c.body.role, imported: out.length, rejected: falhas.length } }); return { criados: out, falhas };
  });
  route('PATCH', '/api/admin/users/:id', { auth: 'full', perm: 'users:manage', write: true, limit: 'write', body: T.obj({ nome: T.opt(T.str({ min: 2, max: 120 })), status: T.opt(T.oneOf('active', 'disabled')), role: T.opt(ROLE) }) }, c => {
    if (c.body.role && c.cur.session.stepup_until < ctx.now()) throw E.forbidden('Confirme sua identidade para alterar funções.', 'stepup_required');
    const before = A.byId(c.params.id); const r = A.update(c.params.id, c.body, act(c));
    audit.log({ actor: act(c), action: c.body.role ? 'user.role_change' : 'user.update', target: { type: 'user', id: c.params.id }, ip: c.ip, detail: { fields: Object.keys(c.body), from: before && before.role, to: c.body.role } }); return { user: r };
  });
  route('POST', '/api/admin/users/:id/reset-password', Object.assign({ perm: 'users:manage', write: true, limit: 'write' }, ST), async c => {
    const r = await A.adminResetPassword(c.params.id, act(c)); audit.log({ actor: act(c), action: 'user.password_reset', target: { type: 'user', id: c.params.id }, ip: c.ip }); return r;
  });
  route('POST', '/api/admin/users/:id/reset-mfa', Object.assign({ perm: 'users:manage', write: true, limit: 'write' }, ST), c => { A.adminResetMfa(c.params.id, act(c)); audit.log({ actor: act(c), action: 'user.mfa_reset', target: { type: 'user', id: c.params.id }, ip: c.ip }); });
  route('POST', '/api/admin/users/:id/revoke-sessions', { auth: 'full', perm: 'sessions:revoke', write: true, limit: 'write' }, c => {
    const u = A.byId(c.params.id); if (!u) throw E.notFound(); if (!rbac.canManage(c.role, u.role) && u.id !== c.cur.user.id) throw E.forbidden();
    A.revokeAll(u.id, 'admin_revoked', u.id === c.cur.user.id ? c.cur.hash : undefined); audit.log({ actor: act(c), action: 'session.admin_revoke', target: { type: 'user', id: u.id }, ip: c.ip });
  });

  // ───────── auditoria ─────────
  route('GET', '/api/admin/audit', { auth: 'full', perm: 'audit:read' }, c => ({ items: audit.list({ limit: parseInt(c.query.limit, 10) || 100, beforeId: parseInt(c.query.before, 10) || null, action: (c.query.action || '').slice(0, 50) || null, actor: (c.query.actor || '').slice(0, 64) || null }) }));
  route('GET', '/api/admin/audit/verify', { auth: 'full', perm: 'audit:read' }, c => audit.verify());
}
module.exports = { register };

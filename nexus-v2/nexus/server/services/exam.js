'use strict';
const { shuffle, id: newId } = require('../crypto/tokens');
const { E } = require('../http/errors');
const { tx } = require('../db/open');
const META = { intermediaria: 0.2, dificil: 0.5, muito_dificil: 0.3 };
const NIVEIS = ['intermediaria', 'dificil', 'muito_dificil'];
const EVENTS = new Set(['blur', 'focus', 'visibility_hidden', 'visibility_visible', 'copy', 'cut', 'paste', 'contextmenu', 'fullscreen_exit', 'print']);
const SUSPECT = new Set(['blur', 'visibility_hidden', 'copy', 'cut', 'paste', 'contextmenu', 'fullscreen_exit', 'print']);
const FULL_FLAGS = { nota: true, alternativaCorreta: true, alternativaEscolhida: true, resolucao: true, formulas: true, explicacao: true, referencias: true };

function create(ctx) {
  const { keyring, db, bank, appcfg } = ctx; const D = db.app;
  const aadL = id => 'at:layout:' + id, aadR = id => 'at:result:' + id, aadA = (a, q) => `at:ans:${a}:${q}`;
  const layoutOf = a => keyring.decryptJSON(a.layout_enc, aadL(a.id));
  const resultOf = a => a.result_enc ? keyring.decryptJSON(a.result_enc, aadR(a.id)) : null;
  const getAttempt = id => D.prepare('SELECT * FROM attempts WHERE id=? AND deleted_at IS NULL').get(id);
  const activeCount = () => Number(D.prepare("SELECT COUNT(*) c FROM attempts WHERE status='em_andamento' AND deleted_at IS NULL").get().c);

  // BOLA/IDOR: o candidato só alcança tentativas próprias; qualquer outra resposta é 404 (sem revelar existência) e gera auditoria
  function ownAttempt(user, id, ip) {
    const a = getAttempt(String(id));
    if (!a || a.candidate_id !== user.id) {
      if (a) ctx.audit.log({ actor: user, action: 'security.idor_attempt', outcome: 'deny', target: { type: 'attempt', id: a.id }, ip });
      throw E.notFound('Prova não encontrada.');
    }
    return a;
  }
  function answersOf(a) {
    const out = {}, marks = [];
    for (const r of D.prepare('SELECT * FROM answers WHERE attempt_id=?').all(a.id)) {
      if (r.answer_enc) out[r.question_id] = keyring.decryptStr(r.answer_enc, aadA(a.id, r.question_id));
      if (r.marked) marks.push(r.question_id);
    }
    return { answers: out, marks };
  }
  const flag = (id, type, source = 'server', ip, n = 1) => {
    D.prepare('INSERT INTO attempt_events(attempt_id,type,at,source) VALUES(?,?,?,?)').run(id, type, ctx.now(), source);
    if (source === 'server' || SUSPECT.has(type)) D.prepare('UPDATE attempts SET flags=flags+? WHERE id=?').run(n, id);
  };

  function select(cfg) {
    const todas = bank.rows(true), n = Math.min(cfg.nQuestoes, todas.length);
    if (!n) throw E.conflict('O banco de questões está vazio.', 'empty_bank');
    let sel;
    if (n >= todas.length) sel = todas.slice();
    else {
      const alvo = { intermediaria: Math.round(n * META.intermediaria), dificil: Math.round(n * META.dificil) }; alvo.muito_dificil = n - alvo.intermediaria - alvo.dificil;
      sel = []; for (const nv of NIVEIS) sel.push(...shuffle(todas.filter(q => q.nivel === nv)).slice(0, alvo[nv]));
      if (sel.length < n) { const ids = new Set(sel.map(q => q.id)); sel.push(...shuffle(todas.filter(q => !ids.has(q.id))).slice(0, n - sel.length)); }
      sel.sort((a, b) => a.position - b.position);
    }
    return cfg.embaralharQuestoes ? shuffle(sel) : sel;
  }

  function start(user, ip) {
    const cfg = appcfg.get();
    if (!cfg.provaAberta) throw E.forbidden('A prova não está aberta no momento.', 'exam_closed');
    const used = Number(D.prepare("SELECT COUNT(*) c FROM attempts WHERE candidate_id=? AND status!='anulada' AND deleted_at IS NULL").get(user.id).c);
    if (used >= cfg.maxTentativas) throw E.forbidden('Limite de tentativas atingido.', 'attempt_limit');
    const qs = select(cfg), alt = {};
    for (const q of qs) { const ids = bank.publicOf(q).alternativas.map(a => a.id); alt[q.id] = cfg.embaralharAlternativas ? shuffle(ids) : ids; }
    const id = newId('a_'), now = ctx.now(), deadline = cfg.tempoMin ? now + cfg.tempoMin * 60000 : null;
    try {
      D.prepare('INSERT INTO attempts(id,candidate_id,status,started_at,deadline_at,layout_enc) VALUES(?,?,?,?,?,?)')
        .run(id, user.id, 'em_andamento', now, deadline, keyring.encryptJSON({ ordem: qs.map(q => q.id), alt }, aadL(id)));
    } catch (e) { if (/UNIQUE/i.test(e.message)) throw E.conflict('Já existe uma prova em andamento.', 'attempt_active'); throw e; }
    ctx.audit.log({ actor: user, action: 'attempt.start', target: { type: 'attempt', id }, ip, detail: { n: qs.length } });
    return getAttempt(id);
  }

  function state(a) {
    const L = layoutOf(a), { answers, marks } = answersOf(a), now = ctx.now();
    const questoes = L.ordem.map((qid, i) => {
      const p = bank.publicOf(bank.getRow(qid)), byId = Object.fromEntries(p.alternativas.map(x => [x.id, x]));
      return { id: qid, numero: i + 1, disciplina: p.disciplina, nivel: p.nivel, assunto: p.assunto, origem: p.origem, enunciado: p.enunciado,
        imagem: p.imagem ? { alt: p.imagem.alt, legenda: p.imagem.legenda, url: `/api/exam/attempts/${a.id}/images/${qid}` } : null,
        codigo: p.codigo, formula: p.formula, alternativas: L.alt[qid].map(aid => ({ id: aid, texto: byId[aid].texto })) };
    });
    return { id: a.id, status: a.status, serverNow: now, startedAt: a.started_at, deadlineAt: a.deadline_at, remainingSec: a.deadline_at ? Math.max(0, Math.floor((a.deadline_at - now) / 1000)) : null,
      seq: a.seq, total: L.ordem.length, questoes, respostas: answers, marcadas: marks };
  }
  function imageFor(a, qid) {
    const L = layoutOf(a); if (!L.ordem.includes(qid)) throw E.notFound();
    const im = bank.image(qid); if (!im) throw E.notFound(); return im;
  }

  function saveAnswer(a, qid, { alt, marked, seq }, user, ip) {
    if (a.status !== 'em_andamento') throw E.conflict('A prova já foi encerrada.', 'attempt_closed');
    if (a.deadline_at && ctx.now() > a.deadline_at) { finish(a, 'tempo', a.deadline_at); flag(a.id, 'late_answer', 'server'); throw E.conflict('Tempo esgotado.', 'time_over'); }
    const L = layoutOf(a);
    if (!L.ordem.includes(qid)) { flag(a.id, 'tamper_question', 'server'); ctx.audit.log({ actor: user, action: 'security.tamper', outcome: 'deny', target: { type: 'attempt', id: a.id }, ip, detail: { reason: 'question_not_in_attempt' } }); throw E.bad('Questão inválida.', 'bad_question'); }
    if (alt != null && !L.alt[qid].includes(alt)) { flag(a.id, 'tamper_alt', 'server'); ctx.audit.log({ actor: user, action: 'security.tamper', outcome: 'deny', target: { type: 'attempt', id: a.id }, ip, detail: { reason: 'alt_not_in_question' } }); throw E.bad('Alternativa inválida.', 'bad_alt'); }
    // anti-replay / duplicidade: seq estritamente crescente, atualização atômica
    const r = D.prepare("UPDATE attempts SET seq=? WHERE id=? AND seq<? AND status='em_andamento'").run(seq, a.id, seq);
    if (!Number(r.changes)) { flag(a.id, 'stale_seq', 'server'); throw E.conflict('Requisição repetida ou fora de ordem.', 'stale_seq'); }
    const cur = D.prepare('SELECT * FROM answers WHERE attempt_id=? AND question_id=?').get(a.id, qid);
    const enc = alt === undefined ? (cur ? cur.answer_enc : null) : (alt === null ? null : keyring.encrypt(alt, aadA(a.id, qid)));
    const mk = marked === undefined ? (cur ? cur.marked : 0) : (marked ? 1 : 0);
    D.prepare('INSERT INTO answers(attempt_id,question_id,answer_enc,marked,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer_enc=excluded.answer_enc,marked=excluded.marked,updated_at=excluded.updated_at')
      .run(a.id, qid, enc, mk, ctx.now());
    return { seq, serverNow: ctx.now(), remainingSec: a.deadline_at ? Math.max(0, Math.floor((a.deadline_at - ctx.now()) / 1000)) : null };
  }
  function clientEvent(a, type) {
    if (a.status !== 'em_andamento' || !EVENTS.has(type)) return;
    if (Number(D.prepare('SELECT COUNT(*) c FROM attempt_events WHERE attempt_id=?').get(a.id).c) >= 1000) return;
    flag(a.id, type, 'client');
  }

  const sealData = (a, L, answers, res) => JSON.stringify({ id: a.id, c: a.candidate_id, s: a.started_at, e: a.closed_at, st: a.status, o: L.ordem, a: L.ordem.map(q => [q, answers[q] ?? null]), r: res.acertos, t: res.total });
  // Encerramento: idempotente (a 2ª chamada só devolve o estado já gravado) e transacional
  function finish(a, reason, closedAt) {
    return tx(D, () => {
      const cur = D.prepare('SELECT * FROM attempts WHERE id=?').get(a.id);
      if (cur.status !== 'em_andamento') return cur;
      const L = layoutOf(cur), { answers } = answersOf(cur);
      const perQ = L.ordem.map(qid => { const k = bank.getKey(qid); return [qid, answers[qid] == null ? null : (answers[qid] === k.correta ? 1 : 0)]; });
      const res = { acertos: perQ.filter(x => x[1] === 1).length, total: L.ordem.length, respondidas: Object.keys(answers).length, perQ };
      const at = Math.min(closedAt ?? ctx.now(), cur.deadline_at ?? Infinity);
      const upd = Object.assign({}, cur, { closed_at: at, status: 'encerrada' });
      D.prepare("UPDATE attempts SET status='encerrada',closed_at=?,close_reason=?,result_enc=?,seal=? WHERE id=? AND status='em_andamento'")
        .run(at, reason, keyring.encryptJSON(res, aadR(cur.id)), keyring.mac('seal', sealData(upd, L, answers, res)), cur.id);
      return D.prepare('SELECT * FROM attempts WHERE id=?').get(cur.id);
    });
  }
  function finishBy(a, reason, actor, ip) {
    const before = a.status, r = finish(a, reason);
    if (before === 'em_andamento') ctx.audit.log({ actor, action: reason === 'manual' ? 'attempt.finish' : reason === 'tempo' ? 'attempt.timeout' : 'attempt.terminate', target: { type: 'attempt', id: a.id }, ip, detail: { reason } });
    else flag(a.id, 'duplicate_finish', 'server');
    return r;
  }
  function sweep() {
    const due = D.prepare("SELECT * FROM attempts WHERE status='em_andamento' AND deadline_at IS NOT NULL AND deadline_at<=? AND deleted_at IS NULL").all(ctx.now());
    for (const a of due) { try { finish(a, 'tempo', a.deadline_at); ctx.audit.log({ actor: null, action: 'attempt.timeout', target: { type: 'attempt', id: a.id }, detail: { reason: 'tempo' } }); } catch (e) { ctx.log.error('sweep_fail', { id: a.id, err: e.message }); } }
    return due.length;
  }
  function verifySeal(a) {
    if (a.status !== 'encerrada' || !a.seal) return true;
    try {
      const L = layoutOf(a), { answers } = answersOf(a), res = resultOf(a);
      return keyring.mac('seal', sealData(a, L, answers, res)) === a.seal;
    } catch { return false; }
  }
  function isReleased(a, cfg = appcfg.get()) {
    if (a.status !== 'encerrada') return false;
    if (a.released) return true;
    const m = cfg.correcao.modo;
    if (m === 'imediata') return true;
    if (m === 'apos_encerramento_geral') return !cfg.provaAberta && activeCount() === 0;
    return false;
  }
  const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : 0;
  function aggregate(res, key) {
    const m = {}; for (const [qid, ok] of res.perQ) { const r = bank.getRow(qid); if (!r) continue; const k = r[key]; m[k] ||= { n: 0, ok: 0 }; m[k].n++; if (ok === 1) m[k].ok++; }
    return m;
  }
  // Revisão: monta SOMENTE os campos autorizados pelas flags — gabarito/resolução nunca saem sem autorização
  function review(a, flags) {
    const L = layoutOf(a), { answers } = answersOf(a), res = resultOf(a), perQ = Object.fromEntries(res.perQ);
    const any = ['alternativaCorreta', 'alternativaEscolhida', 'resolucao', 'formulas', 'explicacao', 'referencias'].some(k => flags[k]);
    const out = { acertos: undefined };
    if (flags.nota) Object.assign(out, { acertos: res.acertos, total: res.total, respondidas: res.respondidas, percentual: pct(res.acertos, res.total), porDisciplina: aggregate(res, 'disciplina'), porNivel: aggregate(res, 'nivel') });
    else delete out.acertos;
    if (any) out.questoes = L.ordem.map((qid, i) => {
      const p = bank.publicOf(bank.getRow(qid)), key = bank.getKey(qid), byId = Object.fromEntries(p.alternativas.map(x => [x.id, x]));
      const q = { id: qid, numero: i + 1, disciplina: p.disciplina, nivel: p.nivel, assunto: p.assunto, origem: p.origem, enunciado: p.enunciado,
        imagem: p.imagem ? { alt: p.imagem.alt, legenda: p.imagem.legenda, url: `/api/exam/attempts/${a.id}/images/${qid}` } : null, codigo: p.codigo, formula: p.formula,
        alternativas: L.alt[qid].map(aid => ({ id: aid, texto: byId[aid].texto })) };
      if (flags.alternativaEscolhida) q.escolhida = answers[qid] ?? null;
      if (flags.alternativaCorreta) { q.correta = key.correta; q.situacao = perQ[qid] === 1 ? 'acertou' : perQ[qid] === 0 ? 'errou' : 'branco'; }
      if (flags.resolucao) q.resolucao = key.resolucao;
      if (flags.formulas) q.formulas = key.formulas;
      if (flags.explicacao) q.explicacao = key.explicacao;
      if (flags.referencias) q.referencias = key.referencias;
      return q;
    });
    return out;
  }
  const base = a => ({ id: a.id, status: a.status, startedAt: a.started_at, closedAt: a.closed_at, closeReason: a.close_reason, durationSec: a.closed_at ? Math.round((a.closed_at - a.started_at) / 1000) : null });
  function candidateResult(a, user, ip) {
    if (a.status === 'em_andamento') throw E.conflict('A prova ainda está em andamento.', 'attempt_active');
    if (a.status === 'anulada') return Object.assign(base(a), { released: false, anulada: true });
    if (!verifySeal(a)) { ctx.audit.log({ actor: user, action: 'security.integrity_failure', outcome: 'fail', target: { type: 'attempt', id: a.id }, ip }); throw E.conflict('Resultado indisponível. Contate a organização.', 'integrity_error'); }
    const cfg = appcfg.get(), rel = isReleased(a, cfg), o = base(a);
    if (!rel) return Object.assign(o, { released: false });
    ctx.audit.log({ actor: user, action: 'attempt.result_view', target: { type: 'attempt', id: a.id }, ip });
    return Object.assign(o, { released: true, flags: cfg.correcao }, review(a, cfg.correcao));
  }
  function candidateStatus(user) {
    const cfg = appcfg.get(), st = bank.stats(), rows = D.prepare('SELECT * FROM attempts WHERE candidate_id=? AND deleted_at IS NULL ORDER BY started_at DESC').all(user.id);
    const used = rows.filter(r => r.status !== 'anulada').length, active = rows.find(r => r.status === 'em_andamento');
    return {
      prova: { aberta: cfg.provaAberta, tempoMin: cfg.tempoMin, nQuestoes: Math.min(cfg.nQuestoes, st.ativas), banco: { total: st.ativas, porNivel: st.porNivel, disciplinas: Object.keys(st.porDisciplina) }, maxTentativas: cfg.maxTentativas, modoCorrecao: cfg.correcao.modo },
      podeIniciar: cfg.provaAberta && !active && used < cfg.maxTentativas, emAndamento: active ? active.id : null,
      tentativas: rows.map(r => { const rel = isReleased(r, cfg), o = base(r); o.released = rel; if (rel && cfg.correcao.nota && r.status === 'encerrada') { const x = resultOf(r); o.acertos = x.acertos; o.total = x.total; } return o; }),
    };
  }

  // ───────── visão da equipe ─────────
  const who = id => { const u = ctx.accounts.byId(id); if (!u) return { nome: '—', login: '—' }; const v = ctx.accounts.view(u); return { nome: v.nome, login: v.login }; };
  function adminList({ status, q, limit = 50, offset = 0, basic = false }) {
    let rows = D.prepare(`SELECT * FROM attempts WHERE deleted_at IS NULL ${status ? 'AND status=?' : ''} ORDER BY started_at DESC`).all(...(status ? [status] : []));
    let items = rows.map(a => {
      const w = who(a.candidate_id), res = !basic && a.status === 'encerrada' ? resultOf(a) : null;
      return { id: a.id, candidato: w.nome, login: w.login, status: a.status, startedAt: a.started_at, closedAt: a.closed_at, closeReason: a.close_reason, flags: a.flags, released: !!a.released,
        ...(basic ? {} : { acertos: res ? res.acertos : null, total: res ? res.total : null, percentual: res ? pct(res.acertos, res.total) : null, integridade: a.status === 'encerrada' ? verifySeal(a) : null }) };
    });
    if (q) { const t = q.toLowerCase(); items = items.filter(x => (x.candidato + ' ' + x.login).toLowerCase().includes(t)); }
    return { total: items.length, items: items.slice(offset, offset + Math.min(limit, 200)) };
  }
  function adminDetail(id) {
    const a = getAttempt(id); if (!a) throw E.notFound();
    const w = who(a.candidate_id), o = Object.assign(base(a), { candidato: w.nome, login: w.login, released: !!a.released, flags: a.flags, note: a.note, eventos: D.prepare('SELECT type,COUNT(*) n FROM attempt_events WHERE attempt_id=? GROUP BY type').all(a.id) });
    if (a.status === 'encerrada') { o.integridade = verifySeal(a); if (!o.integridade) return o; Object.assign(o, review(a, FULL_FLAGS)); }
    return o;
  }
  function release(ids, value, actor, ip) {
    let n = 0;
    tx(D, () => { for (const id of ids) { const r = D.prepare("UPDATE attempts SET released=?,released_at=?,released_by=? WHERE id=? AND status='encerrada' AND deleted_at IS NULL").run(value ? 1 : 0, value ? ctx.now() : null, value ? actor.id : null, id); n += Number(r.changes); } });
    ctx.audit.log({ actor, action: value ? 'results.release' : 'results.block', ip, detail: { count: n, ids: ids.slice(0, 50) } });
    return n;
  }
  function invalidate(id, reason, actor, ip) {
    const a = getAttempt(id); if (!a) throw E.notFound();
    D.prepare("UPDATE attempts SET status='anulada',closed_at=COALESCE(closed_at,?),close_reason='anulada',note=?,released=0 WHERE id=?").run(ctx.now(), reason, id);
    ctx.audit.log({ actor, action: 'attempt.invalidate', target: { type: 'attempt', id }, ip, detail: { reason: reason.slice(0, 200) } });
  }
  function softDelete(id, actor, ip) {
    const r = D.prepare('UPDATE attempts SET deleted_at=?,deleted_by=? WHERE id=? AND deleted_at IS NULL').run(ctx.now(), actor.id, id);
    if (!Number(r.changes)) throw E.notFound();
    ctx.audit.log({ actor, action: 'attempt.delete', target: { type: 'attempt', id }, ip });
  }
  function monitor() {
    const now = ctx.now(), act = D.prepare("SELECT * FROM attempts WHERE status='em_andamento' AND deleted_at IS NULL ORDER BY started_at").all();
    const rec = D.prepare("SELECT * FROM attempts WHERE status!='em_andamento' AND deleted_at IS NULL AND closed_at>? ORDER BY closed_at DESC LIMIT 50").all(now - 3 * 3600e3);
    const m = a => ({ id: a.id, candidato: who(a.candidate_id).nome, status: a.status, startedAt: a.started_at, closedAt: a.closed_at, flags: a.flags,
      remainingSec: a.deadline_at && a.status === 'em_andamento' ? Math.max(0, Math.floor((a.deadline_at - now) / 1000)) : null,
      respondidas: Number(D.prepare('SELECT COUNT(*) c FROM answers WHERE attempt_id=? AND answer_enc IS NOT NULL').get(a.id).c),
      eventos: D.prepare('SELECT type,COUNT(*) n FROM attempt_events WHERE attempt_id=? GROUP BY type').all(a.id) });
    return { serverNow: now, emAndamento: act.map(m), recentes: rec.map(m) };
  }
  function exportRows() { return adminList({ limit: 1e9 }).items; }
  return { start, state, imageFor, saveAnswer, clientEvent, finishBy, finish, sweep, candidateResult, candidateStatus, ownAttempt, getAttempt, adminList, adminDetail, release, invalidate, softDelete, monitor, exportRows, verifySeal, isReleased };
}
module.exports = { create, EVENTS };

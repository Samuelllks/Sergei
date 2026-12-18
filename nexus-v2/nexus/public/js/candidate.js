import { h, app, $, setTopo, fmtTempo, fmtData, pct, num, NIVEL, NIVEIS, NIVEL_PL, LETRAS, confirmar, figura, blocoCodigo, cabQuestao, zoomAberto } from './dom.js';
import { get, post, put, S, nav, ApiError } from './api.js';

let timerId = null, cleanup = [];
export function encerrarTimers() { clearInterval(timerId); timerId = null; cleanup.forEach(f => f()); cleanup = []; }

// ───────────────────────── início ─────────────────────────
export async function telaCandidato() {
  encerrarTimers(); setTopo();
  let st; try { st = await get('/api/exam/status'); } catch (e) { return app.replaceChildren(h('section', { class: 'card' }, h('p', { class: 'erro' }, e.message))); }
  const p = st.prova, discs = p.banco.disciplinas;
  const tent = st.tentativas;
  app.replaceChildren(
    h('section', { class: 'card' }, h('h1', null, 'EXAME NEXUS'),
      h('p', { class: 'mut' }, 'Avaliação técnica multidisciplinar de nível avançado: raciocínio, interpretação de figuras, aplicação de fórmulas, análise de sistemas e resolução de problemas.'),
      h('div', { class: 'grid2' },
        h('div', null, h('h3', null, 'A prova'), h('ul', null,
          h('li', null, p.nQuestoes + ' questões de múltipla escolha, cinco alternativas, uma única correta.'),
          h('li', null, p.tempoMin ? 'Tempo: ' + fmtTempo(p.tempoMin * 60) + ' h (cronômetro controlado pelo servidor).' : 'Sem limite de tempo.'),
          h('li', null, 'Nível: ' + NIVEIS.map(k => `${p.banco.porNivel[k]} ${NIVEL_PL[k]}`).join(', ') + ' no banco.'),
          h('li', null, 'Disciplinas: ' + discs.join(', ') + '.'),
          h('li', null, 'Figuras podem ser ampliadas (clique ou botão “Ampliar”); use calculadora científica e rascunho.'),
          h('li', null, 'Suas respostas são salvas no servidor a cada alteração. Nenhuma resposta é revelada durante a prova.'))),
        h('div', null,
          st.emAndamento ? h('div', { class: 'aviso' }, h('strong', null, 'Há uma prova em andamento'), h('p', { class: 'tight' }, 'O tempo continua correndo.'), h('button', { class: 'btn', type: 'button', onclick: () => abrirProva(st.emAndamento) }, 'Continuar prova'))
            : st.podeIniciar ? h('div', null, h('p', null, 'Você está identificado como ', h('strong', null, S.user.nome), '.'), h('p', { class: 'mut peq' }, `Tentativas permitidas: ${p.maxTentativas}. Ao iniciar, o cronômetro não pode ser pausado.`),
              h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'button', onclick: iniciar }, 'Iniciar prova')))
              : h('div', { class: 'aviso' }, p.aberta ? 'Você já utilizou o número de tentativas permitido.' : 'A prova não está aberta no momento. Aguarde a orientação da organização.')))),
    tent.length ? h('section', { class: 'card' }, h('h2', null, 'Minhas provas'), h('div', { class: 'tbl-wrap' },
      h('table', { class: 't' }, h('thead', null, h('tr', null, ['Início', 'Encerramento', 'Situação', 'Resultado', ''].map(t => h('th', null, t)))),
        h('tbody', null, tent.map(a => h('tr', null, h('td', null, fmtData(a.startedAt)), h('td', null, fmtData(a.closedAt)),
          h('td', null, a.status === 'em_andamento' ? 'em andamento' : a.status === 'anulada' ? 'anulada' : 'encerrada'),
          h('td', null, a.acertos != null ? `${a.acertos}/${a.total} (${num(pct(a.acertos, a.total))}%)` : a.status === 'encerrada' ? (a.released ? 'sem nota exibida' : 'aguardando liberação') : '—'),
          h('td', null, a.status === 'em_andamento' ? h('button', { class: 'btn peq', type: 'button', onclick: () => abrirProva(a.id) }, 'Continuar') : h('button', { class: 'btn sec peq', type: 'button', onclick: () => telaResultado(a.id) }, 'Abrir')))))))) : null,
    h('p', { class: 'mut peq' }, 'Seus dados são tratados conforme a LGPD e ficam visíveis somente para você e para a equipe autorizada da organização. As questões são originais ou adaptadas; as inspiradas em provas do ITA/IME estão identificadas e não são reproduções oficiais.'));
  window.scrollTo(0, 0);
}
async function iniciar() { try { const r = await post('/api/exam/start'); telaProva(r.attempt); } catch (e) { alert(e.message); telaCandidato(); } }
async function abrirProva(id) {
  try { const r = await get('/api/exam/attempts/' + id); if (r.attempt.status === 'em_andamento') telaProva(r.attempt); else telaResultado(id, true); } catch (e) { alert(e.message); telaCandidato(); }
}

// ───────────────────────── prova ─────────────────────────
function telaProva(A) {
  encerrarTimers();
  const total = A.questoes.length, resp = Object.assign({}, A.respostas), marc = new Set(A.marcadas); let qAtual = 0, seq = A.seq || 0, encerrando = false;
  const t0 = performance.now(); let restante = A.remainingSec; // sincronizado com o relógio do servidor a cada gravação
  const rem = () => restante == null ? Infinity : restante - (performance.now() - t0Ref) / 1000; let t0Ref = t0;
  const sync = r => { if (r && r.remainingSec != null) { restante = r.remainingSec; t0Ref = performance.now(); } };
  const timer = h('span', { class: 'timer', role: 'timer', 'aria-label': 'Tempo restante' }), prog = h('span', { class: 'mut' }), salvo = h('span', { class: 'mut peq', role: 'status' });
  setTopo(prog, salvo, A.remainingSec != null ? timer : '');
  const navGrid = h('div', { class: 'nav-grid' }), corpo = h('div');

  // fila serial de gravações (seq crescente => servidor rejeita repetição/fora de ordem)
  let fila = Promise.resolve();
  const gravar = (qid, corpoReq) => { fila = fila.then(async () => {
    if (encerrando) return; salvo.textContent = 'salvando…';
    try { const r = await put(`/api/exam/attempts/${A.id}/answers/${qid}`, Object.assign({ seq: ++seq }, corpoReq)); sync(r); salvo.textContent = 'salvo'; }
    catch (e) { if (e.code === 'time_over' || e.code === 'attempt_closed') return finalizar(true); await ressincronizar(); }
  }); return fila; };
  async function ressincronizar() { // após falha de rede/ordem: recarrega o estado oficial do servidor
    salvo.textContent = 'reconectando…';
    try { const r = await get('/api/exam/attempts/' + A.id); if (r.attempt.status !== 'em_andamento') return finalizar(true); seq = r.attempt.seq; sync(r.attempt); for (const k of Object.keys(resp)) delete resp[k]; Object.assign(resp, r.attempt.respostas); marc.clear(); r.attempt.marcadas.forEach(x => marc.add(x)); salvo.textContent = 'sincronizado'; mostra(); }
    catch { salvo.textContent = 'sem conexão — suas últimas respostas podem não ter sido salvas'; }
  }
  const tick = () => {
    const r = rem(); if (A.remainingSec != null) { timer.textContent = fmtTempo(r); timer.classList.toggle('baixo', r < 300); }
    prog.textContent = Object.keys(resp).length + '/' + total + ' respondidas';
    if (r <= 0 && !encerrando) finalizar(true);
  };
  function pintaNav() {
    navGrid.replaceChildren(...A.questoes.map((q, i) => h('button', { type: 'button', class: [resp[q.id] ? 'resp' : '', marc.has(q.id) ? 'marc' : '', i === qAtual ? 'atual' : ''].join(' '),
      'aria-label': 'Ir para a questão ' + (i + 1) + (resp[q.id] ? ' (respondida)' : ''), 'aria-current': i === qAtual ? 'step' : null, onclick: () => { qAtual = i; mostra(); } }, i + 1)));
    tick();
  }
  function mostra() {
    const q = A.questoes[qAtual];
    const alts = q.alternativas.map((a, i) => {
      const sel = resp[q.id] === a.id;
      const inp = h('input', { type: 'radio', name: 'alt-' + q.id, value: a.id, checked: sel, onchange: () => { resp[q.id] = a.id; gravar(q.id, { alt: a.id }); mostra(); } });
      return h('li', null, h('label', { class: 'alt' + (sel ? ' sel' : ''), style: 'margin:0;font-weight:500' }, inp, h('span', { class: 'l' }, LETRAS[i] + ')'), h('span', null, a.texto)));
    });
    corpo.replaceChildren(h('article', { class: 'card', 'aria-labelledby': 'enun' }, cabQuestao(q, (qAtual + 1) + ' de ' + total), h('p', { class: 'enun', id: 'enun' }, q.enunciado), figura(q), blocoCodigo(q),
      h('ul', { class: 'alts', role: 'radiogroup', 'aria-label': 'Alternativas' }, alts),
      h('div', { class: 'acoes' },
        h('button', { class: 'btn sec', type: 'button', disabled: qAtual === 0, onclick: () => { qAtual--; mostra(); } }, '← Anterior'),
        h('button', { class: 'btn sec', type: 'button', disabled: qAtual === total - 1, onclick: () => { qAtual++; mostra(); } }, 'Próxima →'),
        resp[q.id] ? h('button', { class: 'btn sec', type: 'button', onclick: () => { delete resp[q.id]; gravar(q.id, { alt: null }); mostra(); } }, 'Limpar resposta') : null,
        h('label', { class: 'inline marcar' }, h('input', { type: 'checkbox', checked: marc.has(q.id), onchange: e => { e.target.checked ? marc.add(q.id) : marc.delete(q.id); gravar(q.id, { marked: e.target.checked }); pintaNav(); } }), 'Marcar para revisar'),
        h('span', { class: 'esp' }), h('button', { class: 'btn', type: 'button', onclick: () => finalizar(false) }, 'Encerrar prova'))));
    pintaNav(); const rs = corpo.querySelector('input[type=radio]:checked'); if (rs && document.activeElement === document.body) rs.focus({ preventScroll: true });
  }
  async function finalizar(porTempo) {
    if (encerrando) return;
    if (!porTempo) { const vazias = total - Object.keys(resp).length; if (!await confirmar('Encerrar a prova?', vazias ? `Há ${vazias} questão(ões) em branco. Depois de encerrada, a prova não pode ser reaberta.` : 'Todas as questões foram respondidas. Depois de encerrada, a prova não pode ser reaberta.', 'Encerrar agora')) return; }
    encerrando = true; clearInterval(timerId); await fila.catch(() => {});
    try { await post(`/api/exam/attempts/${A.id}/finish`); } catch (e) { if (e instanceof ApiError && e.status === 0) { encerrando = false; salvo.textContent = 'sem conexão — tente encerrar novamente'; timerId = setInterval(tick, 1000); return; } }
    encerrarTimers(); telaResultado(A.id, true);
  }
  // sinais de fiscalização (informativos: o servidor registra, não bloqueia o candidato)
  let ultimo = 0; const evento = type => { const n = Date.now(); if (n - ultimo < 800 && type !== 'copy') return; ultimo = n; post(`/api/exam/attempts/${A.id}/events`, { type }).catch(() => {}); };
  const on = (t, ev, f, o) => { t.addEventListener(ev, f, o); cleanup.push(() => t.removeEventListener(ev, f, o)); };
  on(window, 'blur', () => evento('blur')); on(window, 'focus', () => evento('focus')); on(document, 'visibilitychange', () => evento(document.hidden ? 'visibility_hidden' : 'visibility_visible'));
  for (const t of ['copy', 'cut', 'paste', 'contextmenu']) on(document, t, () => evento(t)); on(window, 'beforeprint', () => evento('print'));
  on(document, 'keydown', e => {
    if (zoomAberto() || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !['radio', 'checkbox'].includes(document.activeElement.type) || !$('.prova')) return;
    if (e.key === 'ArrowRight' && qAtual < total - 1) { qAtual++; mostra(); } else if (e.key === 'ArrowLeft' && qAtual > 0) { qAtual--; mostra(); }
    else if (/^[a-eA-E]$/.test(e.key)) { const r = document.querySelectorAll('.alts input')[LETRAS.indexOf(e.key.toUpperCase())]; if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } }
  });
  app.replaceChildren(h('div', { class: 'prova' }, corpo, h('aside', { class: 'nav card', 'aria-label': 'Navegação entre questões' }, h('h3', { style: 'margin-top:0' }, 'Questões'), navGrid,
    h('div', { class: 'legenda' }, h('span', null, h('i', { class: 'sw', style: 'background:#dbeafe' }), 'respondida'), h('span', null, h('i', { class: 'sw', style: 'box-shadow:inset 0 -4px 0 #f59e0b' }), 'marcada'), h('span', null, h('i', { class: 'sw' }), 'em branco')),
    h('p', { class: 'mut peq' }, 'Atalhos: ← → mudam de questão; teclas A–E escolhem a alternativa mostrada.'))));
  timerId = setInterval(tick, 1000); mostra(); window.scrollTo(0, 0);
}

// ───────────────────────── resultado e correção ─────────────────────────
export async function telaResultado(id, recem) {
  encerrarTimers(); setTopo(h('span', { class: 'mut' }, 'Resultado'));
  let r; try { r = (await get(`/api/exam/attempts/${id}/result`)).result; } catch (e) { return app.replaceChildren(h('section', { class: 'card' }, h('p', { class: 'erro' }, e.message), h('button', { class: 'btn', type: 'button', onclick: telaCandidato }, 'Voltar'))); }
  const partes = [];
  const respondidas = r.respondidas;
  partes.push(h('section', { class: 'card' }, h('h1', null, recem ? 'Prova encerrada' : 'Resultado da prova'),
    h('p', { class: 'mut' }, `${S.user.nome} · ${fmtData(r.startedAt)} · duração ${r.durationSec != null ? fmtTempo(r.durationSec) : '—'}${r.closeReason === 'tempo' ? ' (tempo esgotado)' : ''}`),
    r.anulada ? h('div', { class: 'aviso' }, 'Esta prova foi anulada pela organização.')
      : r.released && r.acertos != null ? h('div', { class: 'res-top res-topo' }, h('div', null, h('div', { class: 'nota' }, r.acertos + '/' + r.total), h('div', { class: 'mut' }, 'acertos')),
        h('div', { style: 'flex:1;min-width:220px' }, h('div', { style: 'font-weight:700;font-size:22px' }, num(r.percentual) + '%'), h('div', { class: 'barra' }, h('i', { style: 'width:' + r.percentual + '%' }), ), h('p', { class: 'mut peq' }, `${respondidas} respondidas · ${r.total - respondidas} em branco`)))
        : h('div', { class: 'aviso' }, !r.released ? 'Suas respostas foram registradas. A correção e o gabarito ainda não foram liberados pela organização.' : 'Suas respostas foram registradas. A organização optou por não exibir a nota.'),
    h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'button', onclick: telaCandidato }, 'Voltar ao início'), r.released ? h('button', { class: 'btn sec', type: 'button', onclick: () => window.print() }, 'Imprimir') : null)));
  if (r.released && r.acertos != null) {
    const tab = (titulo, m, rot) => h('div', null, h('h3', null, titulo), h('table', { class: 't' }, h('thead', null, h('tr', null, h('th', null, 'Grupo'), h('th', null, 'Acertos'), h('th', null, '%'))), h('tbody', null, Object.keys(m).map(k => h('tr', null, h('td', null, rot ? rot[k] : k), h('td', null, m[k].ok + '/' + m[k].n), h('td', null, num(pct(m[k].ok, m[k].n)) + '%'))))));
    partes.push(h('section', { class: 'card grid2' }, tab('Por disciplina', r.porDisciplina), tab('Por nível de dificuldade', r.porNivel, NIVEL)));
  }
  if (r.questoes) { partes.push(h('h2', null, 'Correção comentada')); r.questoes.forEach(q => partes.push(blocoRevisao(q))); }
  app.replaceChildren(...partes); window.scrollTo(0, 0);
}
export function blocoRevisao(q) {
  const c = k => k in q;
  const alts = q.alternativas.map((a, i) => {
    const cls = ['alt static']; const sua = c('escolhida') && a.id === q.escolhida, gab = c('correta') && a.id === q.correta;
    if (gab) cls.push('certa'); if (sua) cls.push(c('correta') ? (q.situacao === 'acertou' ? 'certa' : 'errada') : 'sel');
    const marca = [sua ? 'sua resposta' : '', gab ? 'gabarito' : ''].filter(Boolean).join(' · ');
    return h('li', null, h('div', { class: cls.join(' ') }, h('span', { class: 'l' }, LETRAS[i] + ')'), h('span', null, a.texto, marca ? h('em', { class: 'mut peq' }, '  — ' + marca) : '')));
  });
  const status = c('correta') ? ({ acertou: 'ok', errou: 'no', branco: 'nr' }[q.situacao]) : '';
  const box = (t, x) => h('div', { class: 'res-box' }, h('strong', null, t), x);
  return h('article', { class: 'card rev ' + status }, cabQuestao(q, q.numero),
    c('correta') ? h('p', null, h('strong', null, status === 'ok' ? '✔ Você acertou.' : status === 'no' ? '✖ Você errou.' : '○ Em branco.')) : null,
    h('p', { class: 'enun' }, q.enunciado), figura(q), blocoCodigo(q), h('ul', { class: 'alts' }, alts),
    c('resolucao') ? box('Resolução detalhada', h('ol', null, q.resolucao.map(s => h('li', null, s)))) : null,
    c('formulas') && q.formulas.length ? box('Fórmulas utilizadas', h('ul', null, q.formulas.map(s => h('li', null, h('code', null, s))))) : null,
    c('explicacao') ? box('Explicação técnica', h('p', { style: 'margin:6px 0 0' }, q.explicacao)) : null,
    c('referencias') && q.referencias.length ? box('Referências para estudo', h('ul', null, q.referencias.map(s => h('li', null, s)))) : null);
}

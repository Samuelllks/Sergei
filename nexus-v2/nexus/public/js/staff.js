import { h, app, setTopo, fmtTempo, fmtData, num, NIVEL, NIVEIS, confirmar, modal, figura, blocoCodigo, cabQuestao, baixarTexto } from './dom.js';
import { get, post, put, patch, del, S, nav, comStepUp, baixar, ApiError } from './api.js';
import { telaTrocaSenha } from './auth.js';
import { blocoRevisao } from './candidate.js';

const can = p => S.user.perms.includes('*') || S.user.perms.includes(p);
const ROLES = { superadmin: 'Superadministrador', admin: 'Administrador', corretor: 'Corretor', fiscal: 'Fiscal', candidato: 'Candidato' };
let poll = null; const parar = () => { clearInterval(poll); poll = null; };
const pill = (t, c) => h('span', { class: 'pill ' + (c || '') }, t);
const tabela = (cab, linhas) => h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, cab.map(t => h('th', null, t)))), h('tbody', null, linhas)));
const falha = e => { if (e instanceof ApiError && e.code === 'cancelled') return; alert(e.message); };
const msgBox = () => h('div', { role: 'status', 'aria-live': 'polite' });
const pedirTexto = (titulo, rotulo) => new Promise(res => {
  const inp = h('input', { type: 'text', class: 'w100', maxlength: 300, id: 'pt' }); let fechar;
  fechar = modal(h('form', { onsubmit: e => { e.preventDefault(); if (inp.value.trim().length < 3) return; fechar(); res(inp.value.trim()); } }, h('h2', null, titulo), h('label', { for: 'pt' }, rotulo), inp,
    h('div', { class: 'acoes' }, h('span', { class: 'esp' }), h('button', { class: 'btn sec', type: 'button', onclick: () => { fechar(); res(null); } }, 'Cancelar'), h('button', { class: 'btn', type: 'submit' }, 'Confirmar'))));
});
const mostrarSegredo = (titulo, texto, valor) => { const f = modal(h('div', null, h('h2', null, titulo), h('p', null, texto), h('pre', { class: 'cod-box' }, valor), h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'button', onclick: () => f() }, 'Fechar')))); };

export function telaStaff(aba) {
  parar();
  const tabs = [['res', 'Resultados', can('attempts:list')], ['mon', 'Monitoramento', can('proctor:monitor')], ['config', 'Configuração', can('config:read')], ['banco', 'Banco de questões', can('bank:read')],
    ['users', 'Usuários', can('users:read')], ['audit', 'Auditoria', can('audit:read')], ['sys', 'Sistema', S.user.role === 'superadmin'], ['conta', 'Minha conta', true]].filter(t => t[2]);
  aba = aba && tabs.some(t => t[0] === aba) ? aba : tabs[0][0];
  const corpo = h('div'); setTopo(h('span', { class: 'mut' }, 'Administração'));
  app.replaceChildren(h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, t]) => h('button', { type: 'button', role: 'tab', class: k === aba ? 'on' : '', 'aria-selected': k === aba, onclick: () => telaStaff(k) }, t))), corpo);
  ({ res: abaResultados, mon: abaMonitor, config: abaConfig, banco: abaBanco, users: abaUsers, audit: abaAudit, sys: abaSistema, conta: abaConta })[aba](corpo).catch(e => corpo.replaceChildren(h('section', { class: 'card' }, h('p', { class: 'erro' }, e.message))));
  window.scrollTo(0, 0);
}

// ───────── configuração ─────────
async function abaConfig(corpo) {
  const { config: cfg, banco } = await get('/api/admin/config'); const c = cfg.correcao, ro = !can('config:write');
  const chk = (rot, val, set) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: val, disabled: ro, onchange: e => set(e.target.checked) }), rot);
  const aviso = h('span', { class: 'mut', role: 'status' });
  const nq = h('input', { type: 'number', min: 1, max: Math.max(1, banco.ativas), value: Math.min(cfg.nQuestoes, banco.ativas), class: 'w120', disabled: ro }), tm = h('input', { type: 'number', min: 0, max: 600, value: cfg.tempoMin, class: 'w120', disabled: ro }), mt = h('input', { type: 'number', min: 1, max: 10, value: cfg.maxTentativas, class: 'w120', disabled: ro });
  const modo = h('select', { disabled: ro, onchange: e => c.modo = e.target.value }, h('option', { value: 'bloqueada' }, 'Somente quando o administrador liberar (aba Resultados) — recomendado'), h('option', { value: 'apos_encerramento_geral' }, 'Automaticamente, depois que a prova for fechada e não houver provas em andamento'), h('option', { value: 'imediata' }, 'Imediatamente ao encerrar (risco: candidato pode repassar o gabarito a quem ainda faz a prova)')); modo.value = c.modo;
  corpo.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, 'Parâmetros da prova'),
      cfg.provaAberta ? h('p', null, pill('Prova ABERTA para candidatos', 'ok')) : h('p', null, pill('Prova fechada', 'warn'), ' Candidatos não conseguem iniciar até a abertura.'),
      chk('Prova aberta (candidatos podem iniciar)', cfg.provaAberta, v => cfg.provaAberta = v),
      h('div', { class: 'grid2' }, h('div', null, h('label', null, `Número de questões (banco ativo: ${banco.ativas})`), nq, h('p', { class: 'mut peq' }, 'Se for menor que o banco, a seleção é sorteada respeitando 20% intermediárias, 50% difíceis e 30% muito difíceis.')),
        h('div', null, h('label', null, 'Tempo limite (minutos; 0 = sem limite)'), tm, h('label', null, 'Tentativas por candidato'), mt)),
      chk('Embaralhar a ordem das questões', cfg.embaralharQuestoes, v => cfg.embaralharQuestoes = v), chk('Embaralhar as alternativas de cada questão', cfg.embaralharAlternativas, v => cfg.embaralharAlternativas = v)),
    h('section', { class: 'card' }, h('h2', null, 'Correção após o encerramento da prova'), h('p', { class: 'mut' }, 'Durante a prova nada é revelado. Depois de encerrada, o candidato verá somente o que estiver marcado aqui — e somente quando a correção for liberada.'),
      h('label', null, 'Quando liberar a correção'), modo,
      h('div', { class: 'grid2', style: 'margin-top:10px' }, h('div', null, chk('Nota e desempenho', c.nota, v => c.nota = v), chk('Alternativa correta (gabarito)', c.alternativaCorreta, v => c.alternativaCorreta = v), chk('Alternativa escolhida pelo candidato', c.alternativaEscolhida, v => c.alternativaEscolhida = v)),
        h('div', null, chk('Resolução detalhada', c.resolucao, v => c.resolucao = v), chk('Fórmulas utilizadas', c.formulas, v => c.formulas = v), chk('Explicação técnica', c.explicacao, v => c.explicacao = v), chk('Referências para estudo', c.referencias, v => c.referencias = v)))),
    ro ? null : h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
      cfg.nQuestoes = Math.max(1, parseInt(nq.value, 10) || banco.ativas); cfg.tempoMin = Math.max(0, parseInt(tm.value, 10) || 0); cfg.maxTentativas = Math.max(1, parseInt(mt.value, 10) || 1);
      try { await put('/api/admin/config', cfg); aviso.textContent = 'Configuração salva.'; setTimeout(() => telaStaff('config'), 800); } catch (e) { falha(e); }
    } }, 'Salvar configuração'), aviso));
}

// ───────── resultados ─────────
async function abaResultados(corpo) {
  const filtro = h('input', { type: 'text', placeholder: 'Filtrar por nome ou login…', class: 'w100', style: 'max-width:340px', 'aria-label': 'Filtro' });
  const lista = h('div'); let dados = null;
  const desenha = async () => {
    dados = await get('/api/admin/attempts?limit=200&q=' + encodeURIComponent(filtro.value.trim())); const it = dados.items;
    const lib = (ids, v) => comStepUp(() => post('/api/admin/attempts/release', { ids, release: v })).then(() => telaStaff('res')).catch(falha);
    lista.replaceChildren(it.length ? tabela(['Candidato', 'Situação', 'Encerrada', 'Acertos', '%', 'Correção', 'Alertas', ''], it.map(a => h('tr', null,
      h('td', null, a.candidato, h('br'), h('span', { class: 'mut peq' }, a.login)), h('td', null, a.status === 'em_andamento' ? pill('em andamento', 'warn') : a.status === 'anulada' ? pill('anulada', 'bad') : pill('encerrada', 'ok'), a.integridade === false ? pill('INTEGRIDADE', 'bad') : null),
      h('td', null, fmtData(a.closedAt)), h('td', null, a.acertos != null ? a.acertos + '/' + a.total : '—'), h('td', null, a.percentual != null ? num(a.percentual) + '%' : '—'),
      h('td', null, a.status === 'encerrada' ? (a.released ? pill('liberada', 'ok') : pill('bloqueada')) : '—'), h('td', null, a.flags ? pill(String(a.flags), a.flags > 5 ? 'bad' : 'warn') : '0'),
      h('td', { style: 'white-space:nowrap' },
        a.status === 'encerrada' && can('attempts:release') ? h('button', { class: 'btn sec peq', type: 'button', onclick: () => lib([a.id], !a.released) }, a.released ? 'Bloquear' : 'Liberar') : null, ' ',
        a.status === 'encerrada' && can('attempts:read') ? h('button', { class: 'btn sec peq', type: 'button', onclick: () => detalhe(a.id) }, 'Ver') : null, ' ',
        can('attempts:invalidate') && a.status !== 'anulada' ? h('button', { class: 'btn sec peq', type: 'button', onclick: async () => { const r = await pedirTexto('Anular esta prova?', 'Motivo (registrado na auditoria)'); if (r) comStepUp(() => post(`/api/admin/attempts/${a.id}/invalidate`, { reason: r })).then(desenha).catch(falha); } }, 'Anular') : null, ' ',
        can('attempts:delete') ? h('button', { class: 'btn sec peq', type: 'button', onclick: async () => { if (await confirmar('Excluir esta prova?', `${a.candidato} — a exclusão é lógica (recuperável pelo operador do servidor).`, 'Excluir', true)) comStepUp(() => del('/api/admin/attempts/' + a.id)).then(desenha).catch(falha); } }, 'Excluir') : null)))) : h('p', null, 'Nenhuma prova encontrada.'),
    can('attempts:release') && it.length ? h('div', { class: 'acoes' }, h('button', { class: 'btn peq', type: 'button', onclick: () => lib(it.filter(a => a.status === 'encerrada').map(a => a.id), true) }, 'Liberar todas as listadas'), h('button', { class: 'btn sec peq', type: 'button', onclick: () => lib(it.filter(a => a.status === 'encerrada').map(a => a.id), false) }, 'Bloquear todas as listadas')) : null);
  };
  filtro.addEventListener('input', () => { clearTimeout(filtro._t); filtro._t = setTimeout(desenha, 250); });
  corpo.replaceChildren(h('section', { class: 'card' }, h('h2', null, 'Provas realizadas'), h('p', { class: 'mut' }, 'Liberar a correção expõe o gabarito ao candidato (operação auditada, com confirmação de identidade).'), filtro, lista,
    can('attempts:export') ? h('div', { class: 'acoes' }, h('span', { class: 'esp' }), h('button', { class: 'btn sec peq', type: 'button', onclick: () => baixar('/api/admin/attempts/export?format=csv', 'resultados-nexus.csv').catch(falha) }, 'Exportar CSV'), h('button', { class: 'btn sec peq', type: 'button', onclick: () => baixar('/api/admin/attempts/export?format=json', 'resultados-nexus.json').catch(falha) }, 'Exportar JSON')) : null));
  await desenha();
}
async function detalhe(id) {
  const { attempt: a } = await get('/api/admin/attempts/' + id);
  const topo = h('div', { class: 'acoes' }, h('button', { class: 'btn sec', type: 'button', onclick: () => telaStaff('res') }, '← Voltar'),
    h('span', { class: 'mut' }, `${a.candidato} (${a.login}) — ${a.acertos}/${a.total} (${num(a.percentual)}%) · visão completa da equipe autorizada`));
  const ev = a.eventos && a.eventos.length ? h('p', { class: 'mut peq' }, 'Eventos: ' + a.eventos.map(e => `${e.type}×${e.n}`).join(', ')) : null;
  if (a.integridade === false) return app.replaceChildren(topo, h('section', { class: 'card' }, h('div', { class: 'aviso' }, '⚠ Falha de integridade: os dados desta tentativa foram alterados fora do sistema. Não utilize o resultado.')));
  app.replaceChildren(topo, ev, ...(a.questoes || []).map(q => blocoRevisao(q))); window.scrollTo(0, 0);
}

// ───────── monitoramento ─────────
async function abaMonitor(corpo) {
  const box = h('div'); corpo.replaceChildren(h('section', { class: 'card' }, h('h2', null, 'Provas em andamento'), h('p', { class: 'mut' }, 'Atualização automática a cada 10 s. Eventos do navegador (troca de aba, colar etc.) são indícios, não prova de fraude.'), box));
  const atualiza = async () => {
    const m = await get('/api/proctor/monitor'); const ev = e => e.eventos.map(x => `${x.type}×${x.n}`).join(' ') || '—';
    box.replaceChildren(m.emAndamento.length ? tabela(['Candidato', 'Início', 'Restante', 'Respondidas', 'Alertas', 'Eventos', ''], m.emAndamento.map(a => h('tr', null, h('td', null, a.candidato), h('td', null, fmtData(a.startedAt)), h('td', null, a.remainingSec != null ? fmtTempo(a.remainingSec) : '∞'), h('td', null, a.respondidas),
      h('td', null, a.flags ? pill(String(a.flags), a.flags > 5 ? 'bad' : 'warn') : '0'), h('td', { class: 'peq' }, ev(a)),
      h('td', null, can('proctor:terminate') ? h('button', { class: 'btn sec peq', type: 'button', onclick: async () => { const r = await pedirTexto('Encerrar a prova deste candidato?', 'Motivo (registrado)'); if (r) post(`/api/proctor/attempts/${a.id}/terminate`, { reason: r }).then(atualiza).catch(falha); } }, 'Encerrar') : null)))) : h('p', null, 'Nenhuma prova em andamento.'),
      m.recentes.length ? h('div', null, h('h3', null, 'Encerradas nas últimas 3 horas'), tabela(['Candidato', 'Situação', 'Encerramento', 'Alertas'], m.recentes.map(a => h('tr', null, h('td', null, a.candidato), h('td', null, a.status), h('td', null, fmtData(a.closedAt)), h('td', null, a.flags))))) : null);
  };
  await atualiza(); poll = setInterval(() => atualiza().catch(() => {}), 10000);
}

// ───────── banco de questões ─────────
async function abaBanco(corpo) {
  const { stats, items } = await get('/api/admin/bank'); const cor = { intermediaria: '#0284c7', dificil: '#d97706', muito_dificil: '#dc2626' };
  const filtro = h('input', { type: 'text', placeholder: 'Filtrar por id, disciplina ou assunto…', class: 'w100', style: 'max-width:420px' }), lista = h('div');
  const desenha = () => { const t = filtro.value.trim().toLowerCase(); lista.replaceChildren(...items.filter(q => !t || (q.id + ' ' + q.disciplina + ' ' + q.assunto).toLowerCase().includes(t)).map(q => h('details', null,
    h('summary', null, h('strong', null, q.id), ' · ', q.disciplina, ' · ', h('span', { class: 'badge n-' + q.nivel }, NIVEL[q.nivel]), ' ', h('span', { class: 'mut peq' }, q.assunto), q.fonte === 'import' ? pill('importada') : null, !q.ativa ? pill('inativa', 'bad') : null),
    h('p', { class: 'enun', style: 'font-size:15px' }, q.enunciado), figura(q), blocoCodigo(q),
    h('ul', null, q.alternativas.map(a => h('li', null, h('strong', null, a.id + ') '), a.texto, q.chave && a.id === q.chave.correta ? h('strong', { style: 'color:var(--ok)' }, '  ✔ correta') : null))),
    h('p', { class: 'mut peq' }, 'Origem: ' + (q.origem || '—')), can('bank:toggle') ? h('button', { class: 'btn sec peq', type: 'button', onclick: () => comStepUp(() => post(`/api/admin/bank/${q.id}/active`, { active: !q.ativa })).then(() => telaStaff('banco')).catch(falha) }, q.ativa ? 'Desativar (sai de novas provas)' : 'Reativar') : null))); };
  filtro.addEventListener('input', desenha); desenha();
  const msg = msgBox(), area = h('textarea', { rows: 6, class: 'json', placeholder: 'Cole aqui um JSON com { "questoes": [ … ] } ou uma lista de questões', 'aria-label': 'JSON de questões' });
  const importar = async texto => {
    let dados; try { dados = JSON.parse(texto); } catch (e) { msg.replaceChildren(h('div', { class: 'aviso' }, 'JSON inválido: ' + e.message)); return; }
    try { const r = await comStepUp(() => post('/api/admin/bank/import', dados)); msg.replaceChildren(h('div', { class: r.rejected.length ? 'aviso' : 'res-box' }, `${r.imported.length} questão(ões) importada(s); ${r.rejected.length} rejeitada(s).`, r.rejected.length ? h('ul', null, r.rejected.map(x => h('li', null, x))) : null)); if (r.imported.length) setTimeout(() => telaStaff('banco'), 2200); }
    catch (e) { msg.replaceChildren(h('div', { class: 'aviso' }, e.message)); }
  };
  corpo.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, 'Composição do banco: ' + stats.total + ' questões (' + stats.ativas + ' ativas)'),
      h('div', { class: 'dist', 'aria-label': 'Distribuição por nível' }, NIVEIS.map(k => h('span', { style: `flex:${stats.porNivel[k] || 0.0001};background:${cor[k]}` }, stats.porNivel[k] ? `${NIVEL[k]} ${stats.porNivel[k]} (${Math.round(100 * stats.porNivel[k] / stats.ativas)}%)` : ''))),
      h('p', { class: 'mut peq' }, 'Meta: 20% intermediárias · 50% difíceis · 30% muito difíceis. ' + Object.entries(stats.porDisciplina).map(([k, v]) => k + ' ' + v).join(' · ') + '.')),
    can('bank:import') ? h('section', { class: 'card' }, h('h2', null, 'Expandir o banco'), h('p', { class: 'mut' }, 'Cada questão é validada no servidor: 5 alternativas distintas, gabarito, resolução e explicação obrigatórios; ids únicos. Figuras: SVG embutido (sanitizado) ou PNG/JPEG/WebP em data URL (até 1 MB). Caminhos de arquivo e URLs externas não são aceitos.'),
      h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Arquivo JSON', onchange: e => { const f = e.target.files[0]; if (f) { if (f.size > 8 * 1024 * 1024) { msg.replaceChildren(h('div', { class: 'aviso' }, 'Arquivo acima de 8 MB.')); return; } f.text().then(importar); } } }),
      h('label', null, 'ou cole o JSON'), area, h('div', { class: 'acoes' }, h('button', { class: 'btn peq', type: 'button', onclick: () => importar(area.value) }, 'Importar'),
        h('button', { class: 'btn sec peq', type: 'button', onclick: async () => baixarTexto('modelo-questao.json', JSON.stringify(await get('/api/admin/bank/template'), null, 2)) }, 'Baixar modelo'),
        can('bank:export') ? h('button', { class: 'btn sec peq', type: 'button', onclick: () => baixar('/api/admin/bank/export', 'banco-completo.json').catch(falha) }, 'Exportar banco (contém gabarito)') : null), msg) : null,
    h('section', { class: 'card' }, h('h2', null, 'Questões'), filtro, lista));
}

// ───────── usuários ─────────
async function abaUsers(corpo) {
  const papeis = S.user.role === 'superadmin' ? ['candidato', 'fiscal', 'corretor', 'admin', 'superadmin'] : ['candidato', 'fiscal', 'corretor'];
  const filtro = h('input', { type: 'text', placeholder: 'Buscar nome ou login…', style: 'max-width:300px', class: 'w100', 'aria-label': 'Busca' }), fr = h('select', { 'aria-label': 'Função' }, h('option', { value: '' }, 'Todas as funções'), Object.entries(ROLES).map(([k, v]) => h('option', { value: k }, v)));
  const lista = h('div'), msg = msgBox();
  const desenha = async () => {
    const r = await get(`/api/admin/users?limit=200&role=${fr.value}&q=${encodeURIComponent(filtro.value.trim())}`);
    const seg = (id, fn, titulo, texto) => async () => { try { const x = await comStepUp(fn); if (x && x.tempPassword) mostrarSegredo(titulo, texto, x.tempPassword); desenha(); } catch (e) { falha(e); } };
    lista.replaceChildren(tabela(['Nome', 'Login', 'Função', 'Situação', 'MFA', ''], r.items.map(u => { const meu = u.id === S.user.id, gerencia = papeis.includes(u.role) && !meu; return h('tr', null,
      h('td', null, u.nome), h('td', { class: 'mono' }, u.login), h('td', null, ROLES[u.role]), h('td', null, u.status === 'active' ? pill(u.locked ? 'bloqueado' : 'ativo', u.locked ? 'warn' : 'ok') : pill('desativado', 'bad')), h('td', null, u.mfa ? 'sim' : '—'),
      h('td', { style: 'white-space:nowrap' }, !gerencia ? null : [
        h('button', { class: 'btn sec peq', type: 'button', onclick: () => patch('/api/admin/users/' + u.id, { status: u.status === 'active' ? 'disabled' : 'active' }).then(desenha).catch(falha) }, u.status === 'active' ? 'Desativar' : 'Ativar'), ' ',
        h('button', { class: 'btn sec peq', type: 'button', onclick: seg(u.id, () => post(`/api/admin/users/${u.id}/reset-password`), 'Senha temporária', 'Entregue ao usuário por canal seguro. Será exigida troca no primeiro acesso. Não será exibida novamente.') }, 'Nova senha'), ' ',
        u.role !== 'candidato' ? h('button', { class: 'btn sec peq', type: 'button', onclick: async () => { if (await confirmar('Redefinir 2º fator?', u.nome + ' precisará cadastrar o autenticador novamente.', 'Redefinir', true)) seg(u.id, () => post(`/api/admin/users/${u.id}/reset-mfa`), '', '')(); } }, 'Redefinir MFA') : null, ' ',
        h('button', { class: 'btn sec peq', type: 'button', onclick: () => post(`/api/admin/users/${u.id}/revoke-sessions`).then(() => alert('Sessões encerradas.')).catch(falha) }, 'Encerrar sessões'),
        S.user.role === 'superadmin' ? [' ', h('button', { class: 'btn sec peq', type: 'button', onclick: async () => { const n = prompt('Nova função (' + papeis.join(', ') + '):', u.role); if (n && n !== u.role) comStepUp(() => patch('/api/admin/users/' + u.id, { role: n })).then(desenha).catch(falha); } }, 'Função')] : null])); })));
  };
  filtro.addEventListener('input', () => { clearTimeout(filtro._t); filtro._t = setTimeout(desenha, 250); }); fr.addEventListener('change', desenha);
  const nome = h('input', { type: 'text', id: 'nu-nome', class: 'w100', maxlength: 120 }), login = h('input', { type: 'text', id: 'nu-login', class: 'w100', maxlength: 80, autocapitalize: 'none' }), role = h('select', { id: 'nu-role' }, papeis.map(k => h('option', { value: k }, ROLES[k])));
  const bulk = h('textarea', { rows: 5, class: 'json', placeholder: 'Uma pessoa por linha:  Nome Completo;login(opcional)', 'aria-label': 'Lista de candidatos' }), bmsg = msgBox();
  corpo.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, 'Criar usuário'), h('form', { onsubmit: async ev => { ev.preventDefault(); try { const r = await post('/api/admin/users', { role: role.value, nome: nome.value.trim(), login: login.value.trim() }); mostrarSegredo('Usuário criado', `Login: ${r.login}. Senha temporária (exibida UMA vez; troca obrigatória no 1º acesso):`, r.tempPassword); nome.value = login.value = ''; desenha(); } catch (e) { falha(e); } } },
      h('div', { class: 'grid2' }, h('div', null, h('label', { for: 'nu-nome' }, 'Nome completo'), nome, h('label', { for: 'nu-role' }, 'Função'), role), h('div', null, h('label', { for: 'nu-login' }, 'Login (e-mail ou usuário)'), login)), h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'submit' }, 'Criar'))),
      h('details', null, h('summary', null, 'Cadastro de candidatos em lote'), bulk, h('div', { class: 'acoes' }, h('button', { class: 'btn peq', type: 'button', onclick: async () => {
        const itens = bulk.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [n, lg] = l.split(';').map(x => x.trim()); return lg ? { nome: n, login: lg } : { nome: n }; });
        try { const r = await post('/api/admin/users/bulk', { role: 'candidato', itens }); const csv = 'nome;login;senha_temporaria\n' + r.criados.map(c => [c.nome, c.login, c.tempPassword].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(';')).join('\n');
          bmsg.replaceChildren(h('div', { class: 'aviso' }, `${r.criados.length} criado(s); ${r.falhas.length} falha(s). As senhas temporárias não serão exibidas novamente: baixe e entregue por canal seguro.`, r.falhas.length ? h('ul', null, r.falhas.map(f => h('li', null, f))) : null, h('button', { class: 'btn peq', type: 'button', onclick: () => baixarTexto('credenciais-candidatos.csv', '\uFEFF' + csv, 'text/csv') }, 'Baixar credenciais (CSV)'))); bulk.value = ''; desenha(); } catch (e) { falha(e); } } }, 'Criar em lote')), bmsg)),
    h('section', { class: 'card' }, h('h2', null, 'Usuários'), h('div', { class: 'acoes' }, filtro, fr), msg, lista));
  await desenha();
}

// ───────── auditoria ─────────
async function abaAudit(corpo) {
  const fa = h('input', { type: 'text', placeholder: 'Filtrar por ação (ex.: auth.login)', class: 'w100', style: 'max-width:300px', 'aria-label': 'Ação' }), lista = h('div'), v = h('span', { role: 'status' });
  const desenha = async () => { const r = await get('/api/admin/audit?limit=200&action=' + encodeURIComponent(fa.value.trim())); lista.replaceChildren(tabela(['#', 'Quando', 'Ação', 'Resultado', 'Função', 'Alvo', 'Detalhe'], r.items.map(i => h('tr', null, h('td', null, i.id), h('td', null, fmtData(i.at)), h('td', { class: 'mono' }, i.action), h('td', null, pill(i.outcome, i.outcome === 'ok' ? 'ok' : 'bad')), h('td', null, i.actor_role || '—'), h('td', { class: 'mono peq' }, i.target_id ? (i.target_type + ':' + i.target_id) : '—'), h('td', { class: 'peq' }, i.detail || ''))))); };
  fa.addEventListener('input', () => { clearTimeout(fa._t); fa._t = setTimeout(desenha, 300); });
  corpo.replaceChildren(h('section', { class: 'card' }, h('h2', null, 'Trilha de auditoria'), h('p', { class: 'mut' }, 'Registros somente de acréscimo, encadeados por HMAC. Não contêm senhas, tokens, respostas nem dados pessoais.'),
    h('div', { class: 'acoes' }, fa, h('button', { class: 'btn sec peq', type: 'button', onclick: async () => { const r = await get('/api/admin/audit/verify'); v.replaceChildren(r.ok ? pill(`Cadeia íntegra (${r.entries} registros)`, 'ok') : pill(`ADULTERAÇÃO detectada no registro ${r.brokenAt}`, 'bad')); } }, 'Verificar integridade'), v), lista));
  await desenha();
}

// ───────── sistema ─────────
async function abaSistema(corpo) {
  const i = await get('/api/admin/system/info');
  corpo.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, 'Chaves de criptografia'), h('p', { class: 'mut' }, 'AES-256-GCM com chaves de dados (DEK) protegidas pela chave-mestra (KEK), que fica fora dos bancos. A rotação cria uma DEK nova e re-cifra todos os dados.'),
      tabela(['Chave', 'Situação', 'Criada', 'Registros cifrados'], i.chaves.map(k => h('tr', null, h('td', null, '#' + k.id), h('td', null, pill(k.status, k.status === 'active' ? 'ok' : '')), h('td', null, fmtData(k.createdAt)), h('td', null, i.uso[k.id] || 0)))),
      h('div', { class: 'acoes' }, h('button', { class: 'btn perigo peq', type: 'button', onclick: async () => { if (await confirmar('Rotacionar chaves?', 'Gera uma nova chave de dados e re-cifra o banco. Faça um backup antes.', 'Rotacionar', true)) comStepUp(() => post('/api/admin/system/rotate-keys')).then(r => { alert(`Nova chave #${r.newKeyId}; ${r.reencrypted} registros re-cifrados; ${r.failed} falhas.`); telaStaff('sys'); }).catch(falha); } }, 'Rotacionar chaves'))),
    h('section', { class: 'card' }, h('h2', null, 'Integridade da auditoria'), i.auditoria.ok ? pill(`Cadeia íntegra (${i.auditoria.entries} registros)`, 'ok') : pill('FALHA na cadeia de auditoria — registro ' + i.auditoria.brokenAt, 'bad'), h('p', { class: 'mut peq' }, `Retenção configurada: ${i.retencaoAuditoriaDias} dias.`)),
    h('section', { class: 'card' }, h('h2', null, 'Backups cifrados'), i.ultimoBackupVerificado ? h('p', null, 'Último backup com restauração testada: ', pill(fmtData(i.ultimoBackupVerificado.at) + ' — ' + i.ultimoBackupVerificado.file, 'ok')) : h('p', null, pill('Nenhum backup verificado ainda', 'warn')),
      i.backups.length ? tabela(['Arquivo', 'Tamanho', 'Data'], i.backups.map(b => h('tr', null, h('td', { class: 'mono peq' }, b.file), h('td', null, Math.round(b.bytes / 1024) + ' KB'), h('td', null, fmtData(b.at))))) : h('p', null, 'Sem backups.'),
      h('p', { class: 'mut peq' }, 'Os arquivos ficam no servidor (diretório de backup); copie-os para armazenamento externo. Sem a chave-mestra eles não podem ser abertos.'),
      h('div', { class: 'acoes' }, h('button', { class: 'btn peq', type: 'button', onclick: () => comStepUp(() => post('/api/admin/system/backup')).then(r => { alert(`Backup criado e restauração testada: ${r.file}`); telaStaff('sys'); }).catch(falha) }, 'Fazer backup agora (com teste de restauração)'))));
}

// ───────── minha conta ─────────
async function abaConta(corpo) {
  const { items } = await get('/api/auth/sessions');
  corpo.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, 'Minha conta'), h('p', null, S.user.nome, ' · ', S.user.login, ' · ', ROLES[S.user.role]), h('p', null, 'Segundo fator: ', S.user.mfa ? pill('ativo', 'ok') : pill('não configurado')),
      h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'button', onclick: () => telaTrocaSenha(false) }, 'Alterar senha'))),
    h('section', { class: 'card' }, h('h2', null, 'Sessões ativas'), tabela(['Último uso', 'Expira', ''], items.map(s => h('tr', null, h('td', null, fmtData(s.last_seen), s.current ? pill('esta sessão', 'ok') : null), h('td', null, fmtData(s.expires_at)), h('td', null, s.current ? null : h('button', { class: 'btn sec peq', type: 'button', onclick: () => del('/api/auth/sessions/' + s.public_id).then(() => telaStaff('conta')).catch(falha) }, 'Encerrar'))))),
      h('div', { class: 'acoes' }, h('button', { class: 'btn sec peq', type: 'button', onclick: () => post('/api/auth/sessions/revoke-others').then(() => telaStaff('conta')).catch(falha) }, 'Encerrar todas as outras sessões'))));
}

import { h, app, setTopo, $, fecharZoom, zoomAberto } from './dom.js';
import { get, post, S, setOnUnauth, nav } from './api.js';
import { telaLogin, telaMfa, telaTrocaSenha, telaCadastroMfa } from './auth.js';
import { telaCandidato, encerrarTimers } from './candidate.js';
import { telaStaff } from './staff.js';

const ROLE = { superadmin: 'Superadministrador', admin: 'Administrador', corretor: 'Corretor', fiscal: 'Fiscal', candidato: 'Candidato' };
function topoUsuario() {
  const t = $('#topo-user');
  if (!S.user) { t.replaceChildren(); return; }
  t.replaceChildren(h('span', null, S.user.nome + ' · ' + ROLE[S.user.role]), h('button', { class: 'btn ghost', type: 'button', onclick: () => nav.logout() }, 'Sair'));
}
nav.logout = async () => { encerrarTimers(); try { await post('/api/auth/logout'); } catch { /* sessão já inválida */ } S.user = null; S.csrf = null; topoUsuario(); telaLogin(); };
nav.refresh = async () => {
  encerrarTimers();
  let me; try { me = await get('/api/auth/me'); } catch (e) { app.replaceChildren(h('section', { class: 'card' }, h('h1', null, 'Servidor indisponível'), h('p', null, e.message), h('button', { class: 'btn', type: 'button', onclick: () => nav.refresh() }, 'Tentar novamente'))); return; }
  if (!me.user) { S.user = null; S.csrf = null; topoUsuario(); return telaLogin(); }
  S.user = me.user; S.csrf = me.session.csrf; S.session = me.session; topoUsuario();
  const k = me.session.kind;
  if (k === 'pending_mfa') return telaMfa();
  if (k === 'pending_pw') return telaTrocaSenha(true);
  if (k === 'pending_enroll') return telaCadastroMfa();
  return S.user.role === 'candidato' ? telaCandidato() : telaStaff();
};
setOnUnauth(() => { encerrarTimers(); S.user = null; S.csrf = null; topoUsuario(); telaLogin('Sua sessão expirou ou foi encerrada. Entre novamente.'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && zoomAberto()) fecharZoom(); });
nav.refresh();

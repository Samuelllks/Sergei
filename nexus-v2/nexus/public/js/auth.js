import { h, app, setTopo, modal } from './dom.js';
import { get, post, S, nav } from './api.js';

const card = (...k) => h('section', { class: 'card login-card' }, ...k);
const campo = (id, rot, props) => [h('label', { for: id }, rot), h('input', Object.assign({ id, class: 'w100' }, props))];
async function enviar(msg, fn, btn) {
  msg.textContent = ''; btn.disabled = true;
  try { await fn(); } catch (e) { msg.textContent = e.message; btn.disabled = false; }
}

export function telaLogin(aviso) {
  setTopo(); const msg = h('p', { class: 'erro', role: 'alert' }, aviso || '');
  const l = h('input', { id: 'login', class: 'w100', type: 'text', autocomplete: 'username', maxlength: 100, autocapitalize: 'none', spellcheck: 'false' });
  const p = h('input', { id: 'senha', class: 'w100', type: 'password', autocomplete: 'current-password', maxlength: 256 });
  const b = h('button', { class: 'btn', type: 'submit' }, 'Entrar');
  app.replaceChildren(card(h('h1', null, 'Acesso ao EXAME NEXUS'), h('p', { class: 'mut' }, 'Entre com o login e a senha fornecidos pela organização da prova.'),
    h('form', { onsubmit: ev => { ev.preventDefault(); enviar(msg, async () => { await post('/api/auth/login', { login: l.value.trim(), password: p.value }); p.value = ''; await nav.refresh(); }, b); } },
      h('label', { for: 'login' }, 'Login'), l, h('label', { for: 'senha' }, 'Senha'), p, msg, h('div', { class: 'acoes' }, b))));
  l.focus();
}

export function telaMfa() {
  setTopo(h('span', { class: 'mut' }, 'Verificação em duas etapas')); const msg = h('p', { class: 'erro', role: 'alert' });
  const cod = h('input', { id: 'cod', class: 'w100', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, pattern: '[0-9]{6}' }); const b = h('button', { class: 'btn', type: 'submit' }, 'Verificar');
  const rec = h('input', { id: 'rec', class: 'w100', type: 'text', maxlength: 20, autocomplete: 'off', placeholder: 'XXXXX-XXXXX' });
  app.replaceChildren(card(h('h1', null, 'Código de verificação'), h('p', { class: 'mut' }, 'Informe o código de 6 dígitos do seu aplicativo autenticador.'),
    h('form', { onsubmit: ev => { ev.preventDefault(); enviar(msg, async () => { await post('/api/auth/mfa/verify', { code: cod.value.trim() }); await nav.refresh(); }, b); } }, ...campo('cod', 'Código', {}).slice(0, 1), cod, msg, h('div', { class: 'acoes' }, b)),
    h('details', null, h('summary', null, 'Perdi o acesso ao autenticador'), h('form', { onsubmit: ev => { ev.preventDefault(); enviar(msg, async () => { await post('/api/auth/mfa/verify', { recoveryCode: rec.value.trim() }); await nav.refresh(); }, b); } },
      h('label', { for: 'rec' }, 'Código de recuperação (uso único)'), rec, h('div', { class: 'acoes' }, h('button', { class: 'btn sec', type: 'submit' }, 'Usar código de recuperação')))),
    h('p', null, h('button', { class: 'btn sec peq', type: 'button', onclick: () => nav.logout() }, 'Cancelar'))));
  cod.focus();
}

export function telaTrocaSenha(obrigatoria = true) {
  setTopo(h('span', { class: 'mut' }, 'Troca de senha')); const msg = h('p', { class: 'erro', role: 'alert' });
  const a = h('input', { id: 'atual', class: 'w100', type: 'password', autocomplete: 'current-password' }), n = h('input', { id: 'nova', class: 'w100', type: 'password', autocomplete: 'new-password' }), n2 = h('input', { id: 'nova2', class: 'w100', type: 'password', autocomplete: 'new-password' });
  const b = h('button', { class: 'btn', type: 'submit' }, 'Alterar senha');
  const minimo = ['candidato'].includes(S.user.role) ? 12 : 14;
  app.replaceChildren(card(h('h1', null, 'Defina uma nova senha'), h('p', { class: 'mut' }, (obrigatoria ? 'Por segurança, a senha temporária deve ser trocada agora. ' : '') + `Use pelo menos ${minimo} caracteres; frases longas são ótimas. Evite senhas comuns e o seu nome/login.`),
    h('form', { onsubmit: ev => { ev.preventDefault(); if (n.value !== n2.value) { msg.textContent = 'As senhas não conferem.'; return; } enviar(msg, async () => { await post('/api/auth/password', { current: a.value, next: n.value }); await nav.refresh(); }, b); } },
      h('label', { for: 'atual' }, 'Senha atual'), a, h('label', { for: 'nova' }, 'Nova senha'), n, h('label', { for: 'nova2' }, 'Repita a nova senha'), n2, msg, h('div', { class: 'acoes' }, b, obrigatoria ? h('button', { class: 'btn sec', type: 'button', onclick: () => nav.logout() }, 'Sair') : null))));
  a.focus();
}

export async function telaCadastroMfa() {
  setTopo(h('span', { class: 'mut' }, 'Segundo fator obrigatório')); const msg = h('p', { class: 'erro', role: 'alert' });
  let info; try { info = await post('/api/auth/mfa/enroll/start'); } catch (e) { app.replaceChildren(card(h('p', { class: 'erro' }, e.message))); return; }
  const cod = h('input', { id: 'cod', class: 'w100', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6 }); const b = h('button', { class: 'btn', type: 'submit' }, 'Ativar');
  app.replaceChildren(card(h('h1', null, 'Ative a verificação em duas etapas'),
    h('p', null, 'Contas administrativas exigem um aplicativo autenticador (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).'),
    h('ol', null, h('li', null, 'No aplicativo, adicione uma conta “inserindo uma chave de configuração” (tipo: baseado em tempo).'), h('li', null, 'Chave: ', h('span', { class: 'cod-box' }, info.secret.replace(/(.{4})/g, '$1 ').trim())), h('li', null, 'Digite abaixo o código de 6 dígitos gerado.')),
    h('details', null, h('summary', null, 'Usar link otpauth'), h('p', { class: 'cod-box' }, info.otpauth)),
    h('form', { onsubmit: ev => { ev.preventDefault(); enviar(msg, async () => { const r = await post('/api/auth/mfa/enroll/confirm', { code: cod.value.trim() }); mostrarRecuperacao(r.recoveryCodes); }, b); } },
      h('label', { for: 'cod' }, 'Código'), cod, msg, h('div', { class: 'acoes' }, b, h('button', { class: 'btn sec', type: 'button', onclick: () => nav.logout() }, 'Sair')))));
  cod.focus();
}
function mostrarRecuperacao(codes) {
  const fechar = modal(h('div', null, h('h2', null, 'Códigos de recuperação'), h('p', null, 'Guarde-os em local seguro e offline. Cada código funciona uma única vez e não será exibido novamente.'),
    h('pre', { class: 'cod-box' }, codes.join('\n')), h('div', { class: 'acoes' }, h('button', { class: 'btn', type: 'button', onclick: async () => { fechar(); await nav.refresh(); } }, 'Guardei os códigos'))));
}

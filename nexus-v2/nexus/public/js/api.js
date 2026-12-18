// Cliente da API: cookie de sessão HttpOnly (inacessível ao JS) + token CSRF mantido só em memória.
import { h, modal } from './dom.js';
export class ApiError extends Error { constructor(status, code, message, requestId) { super(message); this.status = status; this.code = code; this.requestId = requestId; } }
export const S = { csrf: null, user: null, session: null };
let onUnauth = () => {}; export const setOnUnauth = f => { onUnauth = f; };

export async function api(method, path, body, { raw = false } = {}) {
  const headers = {}; if (body !== undefined) headers['Content-Type'] = 'application/json'; if (S.csrf) headers['X-CSRF-Token'] = S.csrf;
  let res;
  try { res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' }); }
  catch { throw new ApiError(0, 'network', 'Sem conexão com o servidor. Verifique a rede e tente novamente.'); }
  if (raw && res.ok) return res;
  let data = null; try { data = await res.json(); } catch { /* sem corpo */ }
  if (data && data.csrf) S.csrf = data.csrf;
  if (!res.ok) {
    const e = (data && data.error) || {}; const err = new ApiError(res.status, e.code || 'error', e.message || 'Erro inesperado.', e.requestId);
    if (res.status === 401 && path !== '/api/auth/login' && !/^\/api\/auth\/(mfa|stepup|password)/.test(path)) onUnauth(err);
    throw err;
  }
  return data;
}
export const get = p => api('GET', p), post = (p, b) => api('POST', p, b === undefined ? {} : b), put = (p, b) => api('PUT', p, b), patch = (p, b) => api('PATCH', p, b), del = p => api('DELETE', p);

// Confirmação adicional (step-up): senha + código do autenticador. Repete a operação se confirmada.
export async function comStepUp(fn) {
  try { return await fn(); } catch (e) {
    if (!(e instanceof ApiError) || e.code !== 'stepup_required') throw e;
    await pedirStepUp(); return fn();
  }
}
function pedirStepUp() {
  return new Promise((res, rej) => {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', class: 'w100', id: 'su-pw' }), cod = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, class: 'w100', id: 'su-cod' });
    const msg = h('p', { class: 'erro', role: 'alert' }); let fechar;
    const sair = () => { fechar(); rej(new ApiError(0, 'cancelled', 'Operação cancelada.')); };
    fechar = modal(h('form', { onsubmit: async ev => { ev.preventDefault(); try { await post('/api/auth/stepup', { password: pw.value, code: cod.value.trim() || undefined }); fechar(); res(); } catch (e) { msg.textContent = e.message; } } },
      h('h2', null, 'Confirme sua identidade'), h('p', { class: 'mut' }, 'Esta operação é sensível. Informe sua senha e o código atual do autenticador.'),
      h('label', { for: 'su-pw' }, 'Senha'), pw, h('label', { for: 'su-cod' }, 'Código de 6 dígitos'), cod, msg,
      h('div', { class: 'acoes' }, h('span', { class: 'esp' }), h('button', { class: 'btn sec', type: 'button', onclick: sair }, 'Cancelar'), h('button', { class: 'btn', type: 'submit' }, 'Confirmar'))));
  });
}
export async function baixar(path, nome) {
  const { baixarBlob } = await import('./dom.js');
  const r = await comStepUp(() => api('GET', path, undefined, { raw: true })); baixarBlob(nome, await r.blob());
}
export const nav = { refresh: async () => {}, logout: async () => {} };

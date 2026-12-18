// Utilidades de DOM. Nunca usa innerHTML: todo texto entra por nós de texto (anti-XSS) e `style` via CSSOM (compatível com CSP).
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) { if (kid == null || kid === false) continue; e.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return e;
}
export const $ = s => document.querySelector(s);
export const app = $('#app');
export const NIVEL = { intermediaria: 'Intermediária', dificil: 'Difícil', muito_dificil: 'Muito difícil' };
export const NIVEIS = ['intermediaria', 'dificil', 'muito_dificil'];
export const NIVEL_PL = { intermediaria: 'intermediárias', dificil: 'difíceis', muito_dificil: 'muito difíceis' };
export const LETRAS = ['A', 'B', 'C', 'D', 'E'];
export const fmtTempo = s => { s = Math.max(0, Math.round(s)); const hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60; return (hh ? hh + ':' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); };
export const fmtData = t => t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : 0;
export const num = x => String(x).replace('.', ',');
export function baixarTexto(nome, texto, tipo) { baixarBlob(nome, new Blob([texto], { type: tipo || 'application/json' })); }
export function baixarBlob(nome, blob) {
  const url = URL.createObjectURL(blob); const a = h('a', { href: url, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export const setTopo = (...n) => $('#topo-info').replaceChildren(...n);

// ───────── modal ─────────
export function modal(conteudo) {
  const m = $('#modal'), c = $('#modal-corpo'); c.replaceChildren(conteudo); m.hidden = false;
  const f = c.querySelector('input,button'); if (f) f.focus();
  return () => { m.hidden = true; c.replaceChildren(); };
}
export function confirmar(titulo, texto, rotulo, perigo) {
  return new Promise(res => {
    const fechar = modal(h('div', null, h('h2', null, titulo), h('p', null, texto),
      h('div', { class: 'acoes' }, h('span', { class: 'esp' }),
        h('button', { class: 'btn sec', type: 'button', onclick: () => { fechar(); res(false); } }, 'Cancelar'),
        h('button', { class: 'btn' + (perigo ? ' perigo' : ''), type: 'button', onclick: () => { fechar(); res(true); } }, rotulo || 'Confirmar'))));
  });
}

// ───────── zoom de figuras ─────────
const Z = { s: 1, x: 0, y: 0, iw: 1, ih: 1, pts: new Map(), d0: 0 };
const zEl = $('#zoom'), zPalco = $('#zoom-palco'), zImg = $('#zoom-img');
function zAplicar() { zImg.style.width = Z.iw * Z.s + 'px'; zImg.style.height = Z.ih * Z.s + 'px'; zImg.style.left = Z.x + 'px'; zImg.style.top = Z.y + 'px'; $('#zoom-nivel').textContent = Math.round(Z.s * 100) + '%'; }
function zAjustar() { const r = zPalco.getBoundingClientRect(); Z.s = Math.min(r.width / Z.iw, r.height / Z.ih) * 0.97; Z.x = (r.width - Z.iw * Z.s) / 2; Z.y = (r.height - Z.ih * Z.s) / 2; zAplicar(); }
function zEm(cx, cy, f) { const ns = Math.min(16, Math.max(0.1, Z.s * f)); Z.x = cx - (cx - Z.x) * ns / Z.s; Z.y = cy - (cy - Z.y) * ns / Z.s; Z.s = ns; zAplicar(); }
export function abrirZoom(src, alt, titulo) {
  $('#zoom-titulo').textContent = titulo || 'Figura'; zImg.alt = alt || '';
  zEl.hidden = false; document.body.style.overflow = 'hidden';
  zImg.onload = () => { Z.iw = zImg.naturalWidth || 800; Z.ih = zImg.naturalHeight || 600; zAjustar(); };
  zImg.src = src; if (zImg.complete && zImg.naturalWidth) zImg.onload();
  $('#zoom .fechar').focus();
}
export function fecharZoom() { zEl.hidden = true; document.body.style.overflow = ''; zImg.removeAttribute('src'); }
export const zoomAberto = () => !zEl.hidden;
zEl.addEventListener('click', e => {
  const z = e.target.dataset && e.target.dataset.z; if (!z) return;
  const r = zPalco.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2;
  if (z === 'in') zEm(cx, cy, 1.35); else if (z === 'out') zEm(cx, cy, 1 / 1.35); else if (z === 'fit') zAjustar(); else if (z === '1') { Z.s = 1; Z.x = (r.width - Z.iw) / 2; Z.y = (r.height - Z.ih) / 2; zAplicar(); } else if (z === 'close') fecharZoom();
});
zPalco.addEventListener('wheel', e => { e.preventDefault(); const r = zPalco.getBoundingClientRect(); zEm(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
zPalco.addEventListener('dblclick', e => { const r = zPalco.getBoundingClientRect(); zEm(e.clientX - r.left, e.clientY - r.top, 1.8); });
zPalco.addEventListener('pointerdown', e => { zPalco.setPointerCapture(e.pointerId); Z.pts.set(e.pointerId, [e.clientX, e.clientY]); if (Z.pts.size === 2) { const [a, b] = [...Z.pts.values()]; Z.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
zPalco.addEventListener('pointermove', e => {
  if (!Z.pts.has(e.pointerId)) return;
  const prev = Z.pts.get(e.pointerId); Z.pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (Z.pts.size === 1) { Z.x += e.clientX - prev[0]; Z.y += e.clientY - prev[1]; zAplicar(); }
  else if (Z.pts.size === 2) { const [a, b] = [...Z.pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (Z.d0) { const r = zPalco.getBoundingClientRect(); zEm((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / Z.d0); } Z.d0 = d; }
});
['pointerup', 'pointercancel'].forEach(t => zPalco.addEventListener(t, e => { Z.pts.delete(e.pointerId); Z.d0 = 0; }));
window.addEventListener('resize', () => { if (!zEl.hidden) zAjustar(); });

// ───────── componentes de questão (compartilhados por prova, revisão e banco) ─────────
export function figura(q) {
  if (!q.imagem || !q.imagem.url) return null;
  const abrir = () => abrirZoom(q.imagem.url, q.imagem.alt || '', q.id + ' — figura');
  return h('figure', { class: 'fig' },
    h('img', { src: q.imagem.url, alt: q.imagem.alt || 'Figura da questão', loading: 'lazy', onclick: abrir, title: 'Clique para ampliar' }),
    h('figcaption', null, h('span', null, q.imagem.legenda || ''), h('button', { type: 'button', class: 'btn sec peq', onclick: abrir }, '🔍 Ampliar')));
}
export function blocoCodigo(q) {
  const out = [];
  if (q.formula) out.push(h('div', { class: 'cod-rot' }, 'Fórmulas / dados'), h('pre', { class: 'formula', tabindex: 0 }, q.formula));
  if (q.codigo) out.push(h('div', { class: 'cod-rot' }, 'Código (' + ({ cpp: 'C++', ada: 'Ada', javascript: 'JavaScript', html: 'HTML', c: 'C', python: 'Python', java: 'Java', text: 'Texto' }[q.codigo.linguagem] || q.codigo.linguagem) + ')'), h('pre', { class: 'cod', tabindex: 0 }, q.codigo.texto));
  return out;
}
export const origemTxt = o => o ? 'Questão ' + (/adaptad/i.test(o) ? 'adaptada' : 'autoral') + (/ITA|IME/.test(o) ? ' (estilo ITA/IME — não é questão oficial)' : '') : '';
export function cabQuestao(q, numero) {
  return h('div', { class: 'q-cab' },
    h('span', { class: 'q-num' }, numero ? 'Questão ' + numero : q.id),
    h('span', { class: 'badge disc' }, q.disciplina),
    h('span', { class: 'badge n-' + q.nivel }, NIVEL[q.nivel]),
    h('span', { class: 'badge orig', title: q.origem || '' }, origemTxt(q.origem) || q.id),
    h('span', { class: 'mut peq' }, q.assunto));
}

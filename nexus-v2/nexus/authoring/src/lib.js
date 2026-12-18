// Biblioteca de desenho SVG (sem dependências) usada pelas figuras do EXAME NEXUS.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f2 = n => (Math.round(n * 100) / 100).toString();

function svg(w, h, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">` +
    `<rect width="${w}" height="${h}" fill="#ffffff"/>` +
    `<g font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#111" stroke="#111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    body + `</g></svg>`;
}

const ln = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${f2(x1)}" y1="${f2(y1)}" x2="${f2(x2)}" y2="${f2(y2)}" ${attrs(o)}/>`;
const pl = (pts, o = {}) =>
  `<polyline points="${pts.map(p => f2(p[0]) + ',' + f2(p[1])).join(' ')}" fill="none" ${attrs(o)}/>`;
const pg = (pts, o = {}) =>
  `<polygon points="${pts.map(p => f2(p[0]) + ',' + f2(p[1])).join(' ')}" ${attrs(o)}/>`;
const rc = (x, y, w, h, o = {}) =>
  `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" ${attrs(o)}/>`;
const ci = (x, y, r, o = {}) =>
  `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r)}" ${attrs(o)}/>`;
const path = (d, o = {}) => `<path d="${d}" ${attrs(o)}/>`;

function attrs(o) {
  const m = { fill: 'fill', stroke: 'stroke', sw: 'stroke-width', dash: 'stroke-dasharray', op: 'opacity', fs: 'font-size', fw: 'font-weight', anchor: 'text-anchor', rx: 'rx', fam: 'font-family', style: 'font-style' };
  return Object.keys(o).map(k => (m[k] ? `${m[k]}="${o[k]}"` : `${k}="${o[k]}"`)).join(' ');
}

// texto; multiline com "\n"; "X_abc" vira subscrito
function sub(line) {
  const parts = String(line).split(/_([A-Za-z0-9]+)/);
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) out += (i > 0 ? `<tspan dy="-3">${esc(parts[i].replace(/^ /, '\u00a0'))}</tspan>` : esc(parts[i]));
    else out += `<tspan dy="3" font-size="75%">${esc(parts[i])}</tspan>`;
  }
  return out;
}
function tx(x, y, s, o = {}) {
  const lines = String(s).split('\n');
  const o2 = Object.assign({ stroke: 'none' }, o);
  const lh = (o.fs || 13) * 1.25;
  return `<text x="${f2(x)}" y="${f2(y)}" ${attrs(o2)}>` +
    lines.map((l, i) => `<tspan x="${f2(x)}" dy="${i === 0 ? 0 : f2(lh)}">${sub(l)}</tspan>`).join('') + `</text>`;
}

function arrow(x1, y1, x2, y2, o = {}) {
  const a = Math.atan2(y2 - y1, x2 - x1), s = o.head || 9;
  const p1 = [x2 - s * Math.cos(a - 0.4), y2 - s * Math.sin(a - 0.4)];
  const p2 = [x2 - s * Math.cos(a + 0.4), y2 - s * Math.sin(a + 0.4)];
  const col = o.stroke || '#111';
  return ln(x1, y1, x2, y2, { stroke: col, sw: o.sw || 2, dash: o.dash }) +
    pg([[x2, y2], p1, p2], { fill: col, stroke: col, sw: 1 });
}

// cota (dimension line) com setas nas duas pontas
function dim(x1, y1, x2, y2, label, o = {}) {
  const col = o.stroke || '#0b5394';
  const a = Math.atan2(y2 - y1, x2 - x1);
  const off = o.off === undefined ? 8 : o.off;
  const mx = (x1 + x2) / 2 - Math.sin(a) * off * -1, my = (y1 + y2) / 2 + Math.cos(a) * off * -1;
  return arrow(x1, y1, x2, y2, { stroke: col, sw: 1.4, head: 7 }) + arrow(x2, y2, x1, y1, { stroke: col, sw: 1.4, head: 7 }) +
    tx(mx, my, label, { anchor: 'middle', fill: col, fs: o.fs || 12, fw: 'bold' });
}

// ---------- símbolos eletrônicos (centro x,y) ----------
function res(x, y, label, o = {}) {
  const v = o.v, r = o.rot || (v ? 90 : 0);
  const pts = [[-30, 0], [-20, 0], [-15, -9], [-5, 9], [5, -9], [15, 9], [20, 0], [30, 0]];
  const body = pl(pts.map(p => [x + p[0], y + p[1]]));
  const g = `<g transform="rotate(${r} ${x} ${y})">${body}</g>`;
  const lx = v ? x + 14 : x, ly = v ? y + 4 : y - 16;
  return g + (label ? tx(lx, ly, label, { anchor: v ? 'start' : 'middle', fs: 13 }) : '');
}
function cap(x, y, label, o = {}) {
  const v = o.v, r = v ? 90 : 0;
  const body = ln(x - 30, y, x - 4, y) + ln(x + 4, y, x + 30, y) + ln(x - 4, y - 14, x - 4, y + 14) + ln(x + 4, y - 14, x + 4, y + 14);
  const lx = v ? x + 18 : x, ly = v ? y + 4 : y - 20;
  return `<g transform="rotate(${r} ${x} ${y})">${body}</g>` + (label ? tx(lx, ly, label, { anchor: v ? 'start' : 'middle' }) : '');
}
function ind(x, y, label, o = {}) {
  const v = o.v, r = v ? 90 : 0;
  let d = `M ${x - 30} ${y} L ${x - 20} ${y}`;
  for (let i = 0; i < 4; i++) d += ` a 5 5 0 0 1 10 0`;
  d += ` L ${x + 30} ${y}`;
  return `<g transform="rotate(${r} ${x} ${y})">${path(d, { fill: 'none' })}</g>` + (label ? tx(v ? x + 14 : x, v ? y + 4 : y - 14, label, { anchor: v ? 'start' : 'middle' }) : '');
}
// bateria vertical: + em cima
function bat(x, y, label, o = {}) {
  return ln(x, y - 30, x, y - 5) + ln(x - 14, y - 5, x + 14, y - 5) + ln(x - 8, y + 5, x + 8, y + 5) + ln(x, y + 5, x, y + 30) +
    tx(x - 20, y - 8, '+', { anchor: 'end', fs: 14, fw: 'bold' }) + tx(x - 20, y + 16, '−', { anchor: 'end', fs: 14, fw: 'bold' }) +
    (label ? tx(x - 36, y + 3, label, { anchor: 'end' }) : '');
}
function acsrc(x, y, label) {
  return ln(x, y - 30, x, y - 16) + ln(x, y + 16, x, y + 30) + ci(x, y, 16, { fill: '#fff' }) +
    path(`M ${x - 9} ${y} q 4.5 -9 9 0 t 9 0`, { fill: 'none', sw: 1.6 }) + (label ? tx(x - 24, y + 4, label, { anchor: 'end' }) : '');
}
function gnd(x, y) {
  return ln(x, y, x, y + 8) + ln(x - 14, y + 8, x + 14, y + 8) + ln(x - 9, y + 13, x + 9, y + 13) + ln(x - 4, y + 18, x + 4, y + 18);
}
function dot(x, y) { return ci(x, y, 3.5, { fill: '#111' }); }
// diodo horizontal: anodo à esquerda
function diode(x, y, label, o = {}) {
  const z = o.zener, v = o.v, r = o.rot !== undefined ? o.rot : (v ? 90 : 0);
  let b = ln(x - 30, y, x - 9, y) + ln(x + 9, y, x + 30, y) + pg([[x - 9, y - 12], [x - 9, y + 12], [x + 9, y]], { fill: '#fff' });
  b += z ? pl([[x + 14, y - 12], [x + 9, y - 12], [x + 9, y + 12], [x + 4, y + 12]]) : ln(x + 9, y - 12, x + 9, y + 12);
  return `<g transform="rotate(${r} ${x} ${y})">${b}</g>` + (label ? tx(v ? x + 18 : x, v ? y + 4 : y - 18, label, { anchor: v ? 'start' : 'middle' }) : '');
}
// NPN: base à esquerda (bx,by); coletor em cima, emissor embaixo. Retorna svg e pontos
function npn(x, y, label) {
  // centro do círculo em (x,y); base entra pela esquerda
  const b = ci(x, y, 26, { fill: '#fff' }) + ln(x - 14, y - 14, x - 14, y + 14, { sw: 3 }) +
    ln(x - 14, y - 6, x + 10, y - 22) + ln(x + 10, y - 22, x + 10, y - 40) +
    ln(x - 14, y + 6, x + 10, y + 22) + ln(x + 10, y + 22, x + 10, y + 40) +
    pg([[x + 10, y + 22], [x + 1.5, y + 20.5], [x + 5.5, y + 11.5]], { fill: '#111', sw: 1 });
  return b + (label ? tx(x + 34, y + 4, label) : '');
}
function sw(x, y, label) { // chave aberta horizontal
  return ln(x - 30, y, x - 14, y) + ln(x + 14, y, x + 30, y) + ln(x - 14, y, x + 12, y - 16) + ci(x - 14, y, 2.5, { fill: '#fff' }) + ci(x + 14, y, 2.5, { fill: '#fff' }) +
    (label ? tx(x, y - 24, label, { anchor: 'middle' }) : '');
}

// ---------- gráficos ----------
function axes(ox, oy, w, h, o = {}) {
  let s = arrow(ox - (o.xneg || 0), oy, ox + w, oy, { head: 9 }) + arrow(ox, oy + (o.yneg || 0), ox, oy - h, { head: 9 });
  return s;
}

module.exports = { esc, f2, svg, ln, pl, pg, rc, ci, path, tx, arrow, dim, res, cap, ind, bat, acsrc, gnd, dot, diode, npn, sw, axes, attrs };

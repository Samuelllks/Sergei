'use strict';
// Sanitizador de SVG por lista de permissão + reconstrução. Falha fechado: elemento/atributo fora da lista => rejeita.
// O SVG resultante ainda é servido só via <img> (scripts não executam) com CSP "sandbox" (defesa em profundidade).
const ELEMENTS = new Set(['svg', 'g', 'defs', 'title', 'desc', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan', 'marker', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'symbol', 'use']);
const CANON = { lineargradient: 'linearGradient', radialgradient: 'radialGradient', clippath: 'clipPath' };
const ATTRS = new Set(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'd', 'points', 'transform', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity', 'fill-opacity', 'opacity', 'fill-rule', 'clip-rule', 'clip-path', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'baseline-shift', 'letter-spacing', 'text-decoration', 'dx', 'dy', 'rotate', 'viewbox', 'xmlns', 'xmlns:xlink', 'preserveaspectratio', 'id', 'role', 'aria-label', 'marker-start', 'marker-mid', 'marker-end', 'markerwidth', 'markerheight', 'refx', 'refy', 'orient', 'markerunits', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'clippathunits', 'href', 'xlink:href', 'xml:space', 'version', 'textlength', 'lengthadjust']);
const CAMEL = { viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio', markerwidth: 'markerWidth', markerheight: 'markerHeight', refx: 'refX', refy: 'refY', markerunits: 'markerUnits', gradientunits: 'gradientUnits', gradienttransform: 'gradientTransform', clippathunits: 'clipPathUnits', textlength: 'textLength', lengthadjust: 'lengthAdjust' };
const SAFE_VALUE = /^[^<>"'\\\u0000-\u001f]*$/;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function decodeEntities(s) { // só entidades básicas e numéricas; qualquer outra => rejeita
  if (/&(?!(?:#x[0-9a-fA-F]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);)/.test(s)) throw new Error('entidade não permitida');
  return s.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/g, (m, e) => {
    if (e[0] === '#') { const cp = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); if (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13 || cp > 0x10ffff || cp >= 0xd800 && cp <= 0xdfff) throw new Error('referência numérica inválida'); return String.fromCodePoint(cp); }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e];
  });
}
function checkValue(name, v) {
  if (name === 'xmlns') { if (v !== 'http://www.w3.org/2000/svg') throw new Error('namespace inválido'); return; }
  if (name === 'xmlns:xlink') { if (v !== 'http://www.w3.org/1999/xlink') throw new Error('namespace inválido'); return; }
  if (!SAFE_VALUE.test(v)) throw new Error(`valor inválido em ${name}`);
  if (/(javascript|data|vbscript|file|https?|ftp):/i.test(v) || /expression\s*\(|@import/i.test(v)) throw new Error(`URL/esquema não permitido em ${name}`);
  if (/url\s*\(/i.test(v) && !/^url\(\s*#[A-Za-z0-9_-]+\s*\)$/.test(v.trim())) throw new Error(`url() externa não permitida em ${name}`);
  if ((name === 'href' || name === 'xlink:href') && !/^#[A-Za-z0-9_-]+$/.test(v)) throw new Error('href só pode apontar para âncora local');
}
function sanitizeSvg(src, { maxBytes = 200 * 1024, maxNodes = 5000, maxDepth = 40 } = {}) {
  if (typeof src !== 'string') throw new Error('SVG deve ser texto');
  if (Buffer.byteLength(src) > maxBytes) throw new Error('SVG excede o tamanho máximo');
  if (/[\u0000]/.test(src)) throw new Error('SVG contém bytes nulos');
  let s = src.replace(/^﻿/, '').trim();
  s = s.replace(/^<\?xml[^>]*\?>\s*/i, '');
  if (/<!|<\?|\]\]>/.test(s)) throw new Error('DOCTYPE, comentários, CDATA e instruções de processamento não são permitidos');
  const out = [], stack = []; let nodes = 0, i = 0, rootSeen = false, rootClosed = false;
  const tag = /<(\/?)([A-Za-z][A-Za-z0-9:_-]*)((?:\s+[A-Za-z_:][A-Za-z0-9:._-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
  while (i < s.length) {
    if (s[i] !== '<') {
      const j = s.indexOf('<', i); const raw = s.slice(i, j < 0 ? s.length : j); i = j < 0 ? s.length : j;
      if (raw.includes('>')) throw new Error('texto inválido');
      if (!raw.trim() && !stack.length) continue;
      if (rootClosed) throw new Error('conteúdo após o elemento raiz');
      const top = stack[stack.length - 1];
      if (raw.trim() && !['text', 'tspan', 'title', 'desc'].includes(top)) { throw new Error('texto fora de elemento de texto'); }
      out.push(esc(decodeEntities(raw))); continue;
    }
    tag.lastIndex = i; const m = tag.exec(s);
    if (!m) throw new Error('marcação malformada');
    i = tag.lastIndex; const [, close, rawName, attrStr, self] = m;
    const name = rawName.toLowerCase();
    if (!ELEMENTS.has(name)) throw new Error(`elemento não permitido: <${rawName}>`);
    const cname = CANON[name] || name;
    if (close) {
      if (self || attrStr.trim() || stack.pop() !== name) throw new Error('fechamento inesperado');
      out.push(`</${cname}>`); if (!stack.length) rootClosed = true; continue;
    }
    if (rootClosed) throw new Error('mais de um elemento raiz');
    if (!rootSeen) { if (name !== 'svg') throw new Error('o elemento raiz deve ser <svg>'); rootSeen = true; }
    if (++nodes > maxNodes) throw new Error('SVG complexo demais');
    const attrs = []; const seen = new Set(); const ar = /([A-Za-z_:][A-Za-z0-9:._-]*)\s*=\s*("([^"]*)"|'([^']*)')/g; let a;
    while ((a = ar.exec(attrStr))) {
      const an = a[1].toLowerCase();
      if (an.startsWith('on') || !ATTRS.has(an)) throw new Error(`atributo não permitido: ${a[1]}`);
      if (seen.has(an)) throw new Error('atributo duplicado'); seen.add(an);
      const val = decodeEntities(a[3] ?? a[4]); checkValue(an, val);
      attrs.push(`${CAMEL[an] || an}="${esc(val)}"`);
    }
    if (name === 'svg' && !seen.has('xmlns')) attrs.unshift('xmlns="http://www.w3.org/2000/svg"');
    if (name === 'svg' && seen.has('xmlns') && !attrs.some(x => x === 'xmlns="http://www.w3.org/2000/svg"')) throw new Error('namespace inválido');
    out.push(`<${cname}${attrs.length ? ' ' + attrs.join(' ') : ''}${self ? '/' : ''}>`);
    if (!self) { stack.push(name); if (stack.length > maxDepth) throw new Error('aninhamento excessivo'); } else if (name === 'svg') rootClosed = true;
  }
  if (!rootSeen || stack.length) throw new Error('SVG incompleto');
  return out.join('');
}

// raster: só valida assinatura/estrutura e tamanho; mime vem da assinatura (nunca do cliente)
function checkRaster(buf, maxBytes = 1024 * 1024) {
  if (buf.length < 16 || buf.length > maxBytes) throw new Error('imagem vazia ou acima de 1 MB');
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    let o = 8, ok = false;
    while (o + 12 <= buf.length) { const len = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8); if (len > buf.length) break; o += 12 + len; if (type === 'IEND') { ok = o === buf.length; break; } }
    if (!ok) throw new Error('PNG malformado ou com dados extras'); return 'image/png';
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff && buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9) return 'image/jpeg';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP' && buf.readUInt32LE(4) + 8 === buf.length) return 'image/webp';
  throw new Error('formato de imagem não permitido (use SVG, PNG, JPEG ou WebP)');
}
module.exports = { sanitizeSvg, checkRaster };

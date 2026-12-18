'use strict';
// Serve SOMENTE o conteúdo de public/ (lista de extensões permitidas; sem dotfiles; sem travessia de diretório).
const fs = require('node:fs');
const path = require('node:path');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
function serve(publicDir, urlPath, method, res) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return false; }
  if (p.includes('\0') || p.includes('\\') || p.includes('//')) return false;
  if (p === '/') p = '/index.html';
  const segs = p.split('/').filter(Boolean);
  if (segs.some(s => s.startsWith('.') || s === '..')) return false;
  const ext = path.extname(p).toLowerCase(); if (!TYPES[ext]) return false;
  const root = path.resolve(publicDir), full = path.resolve(root, '.' + path.posix.normalize(p));
  if (!full.startsWith(root + path.sep)) return false;
  let st; try { st = fs.lstatSync(full); } catch { return false; }
  if (!st.isFile()) return false; // inclui symlinks (lstat)
  res.writeHead(200, { 'Content-Type': TYPES[ext], 'Content-Length': st.size });
  if (method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(full).pipe(res); return true;
}
module.exports = { serve };

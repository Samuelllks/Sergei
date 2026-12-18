'use strict';
const crypto = require('node:crypto');
const token = (n = 32) => crypto.randomBytes(n).toString('base64url');
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const id = (prefix = '') => prefix + crypto.randomBytes(15).toString('base64url');
const randInt = (n) => crypto.randomInt(n);
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function tempPassword() { // 20 caracteres sem ambiguidade
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; let s = '';
  for (let i = 0; i < 20; i++) s += A[crypto.randomInt(A.length)]; return s;
}
module.exports = { token, sha256, safeEq, id, randInt, shuffle, tempPassword };

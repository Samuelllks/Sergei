'use strict';
// Senhas: HMAC-SHA256(pepper, senha) -> Argon2id (PHC). O pepper vem do keyring (separado do banco).
const crypto = require('node:crypto');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { argon2idRaw } = require('./argon2id');

let active = 0; const waiting = [];
const MAX_CONC = 2; // limita memória/CPU simultânea (anti-DoS por login em massa)
const acquire = () => new Promise(r => { if (active < MAX_CONC) { active++; r(); } else waiting.push(r); });
const release = () => { const n = waiting.shift(); if (n) n(); else active--; };

async function argonTag(pw, salt, { m, t, p }) {
  const tagLength = 32;
  if (typeof crypto.argon2 === 'function') { // Node >= 24.7: implementação nativa
    return new Promise((res, rej) => crypto.argon2('argon2id', { message: pw, nonce: salt, parallelism: p, tagLength, memory: m, passes: t },
      (e, k) => e ? rej(e) : res(Buffer.from(k))));
  }
  if (m * t <= 4096) return argonJsSync(pw, salt, m, t, p, tagLength); // custo mínimo (testes): inline
  await acquire();
  try {
    return await new Promise((res, rej) => {
      const w = new Worker(path.join(__dirname, 'argon2-worker.js'), { workerData: { password: pw, salt, m, t, p, tagLength } });
      w.once('message', b => res(Buffer.from(b))); w.once('error', rej);
    });
  } finally { release(); }
}
const argonJsSync = (pw, salt, m, t, p, tagLength) => argon2idRaw({ password: pw, salt, m, t, p, tagLength });
const b64 = b => b.toString('base64').replace(/=+$/, '');
const pre = (pepper, pw) => crypto.createHmac('sha256', pepper).update(String(pw), 'utf8').digest();

async function hashPassword(pepper, password, params) {
  const salt = crypto.randomBytes(16);
  const tag = await argonTag(pre(pepper, password), salt, params);
  return `$argon2id$v=19$m=${params.m},t=${params.t},p=${params.p}$${b64(salt)}$${b64(tag)}`;
}
function parsePhc(s) {
  const mt = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(String(s));
  if (!mt) return null;
  return { m: +mt[1], t: +mt[2], p: +mt[3], salt: Buffer.from(mt[4], 'base64'), tag: Buffer.from(mt[5], 'base64') };
}
async function verifyPassword(pepper, password, phc) {
  const h = parsePhc(phc); if (!h) return false;
  if (h.m > 1048576 || h.t > 10 || h.p > 8) return false; // anti-DoS por hash adulterado
  const tag = await argonTag(pre(pepper, password), h.salt, h);
  return tag.length === h.tag.length && crypto.timingSafeEqual(tag, h.tag);
}
const needsRehash = (phc, params) => { const h = parsePhc(phc); return !h || h.m < params.m || h.t < params.t || h.p !== params.p; };
module.exports = { hashPassword, verifyPassword, needsRehash, parsePhc };

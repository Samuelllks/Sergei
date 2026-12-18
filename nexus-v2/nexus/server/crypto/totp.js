'use strict';
// TOTP (RFC 6238, HMAC-SHA1, 6 dígitos, 30 s) — compatível com Google Authenticator, Authy, 1Password etc.
const crypto = require('node:crypto');
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf) { let bits = 0, v = 0, o = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { o += A[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) o += A[(v << (5 - bits)) & 31]; return o; }
function unbase32(s) { let bits = 0, v = 0; const o = []; for (const c of String(s).toUpperCase().replace(/=+$/, '')) { const i = A.indexOf(c); if (i < 0) throw new Error('base32'); v = (v << 5) | i; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); }
function hotp(secret, counter, digits = 6) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', secret).update(c).digest(); const o = h[19] & 15;
  const n = ((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % (10 ** digits);
  return String(n).padStart(digits, '0');
}
const step = (ms, period = 30) => Math.floor(ms / 1000 / period);
// devolve o passo (step) válido > lastStep, ou null (impede reutilização do mesmo código)
function verifyTotp(secret, code, nowMs, lastStep = 0, window = 1) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const s = step(nowMs); let found = null;
  for (let d = -window; d <= window; d++) {
    const ok = crypto.timingSafeEqual(Buffer.from(hotp(secret, s + d)), Buffer.from(code));
    if (ok && s + d > lastStep) found = s + d;
  }
  return found;
}
const newSecret = () => crypto.randomBytes(20);
const otpauth = (secret, account, issuer = 'EXAME NEXUS') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${base32(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
module.exports = { base32, unbase32, hotp, verifyTotp, newSecret, otpauth, step };

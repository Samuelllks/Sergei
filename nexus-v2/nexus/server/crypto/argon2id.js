'use strict';
// Argon2id v1.3 (RFC 9106) em JavaScript puro. Validado contra o vetor de teste da RFC (ver test/crypto.test.js).
// Usado quando crypto.argon2 (Node >= 24.7) não existe. Não é um esquema próprio: é a implementação do padrão.
const { blake2b } = require('./blake2b');

const le32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };

function hprime(input, T) {
  const pre = Buffer.concat([le32(T), input]);
  if (T <= 64) return blake2b(pre, T);
  const r = Math.ceil(T / 32) - 2, out = [];
  let v = blake2b(pre, 64); out.push(v.subarray(0, 32));
  for (let i = 2; i <= r; i++) { v = blake2b(v, 64); out.push(v.subarray(0, 32)); }
  out.push(blake2b(v, T - 32 * r));
  return Buffer.concat(out);
}

// aritmética 64-bit em pares (lo, hi) de uint32
let pLo = 0, pHi = 0;
function mul32(x, y) {
  const xl = x & 0xffff, xh = x >>> 16, yl = y & 0xffff, yh = y >>> 16;
  const ll = xl * yl, lh = xl * yh, hl = xh * yl, hh = xh * yh;
  const mid = lh + hl + (ll >>> 16);
  pLo = ((mid % 65536) * 65536 + (ll & 0xffff)) >>> 0;
  pHi = (hh + Math.floor(mid / 65536)) >>> 0;
}
// a = a + b + 2*lo(a)*lo(b)
function blamka(v, a, b) {
  const al = v[a], ah = v[a + 1], bl = v[b], bh = v[b + 1];
  mul32(al, bl);
  const l2 = (pLo << 1) >>> 0, h2 = ((pHi << 1) | (pLo >>> 31)) >>> 0;
  const s = al + bl + l2;
  v[a] = s >>> 0;
  v[a + 1] = (ah + bh + h2 + Math.floor(s / 4294967296)) >>> 0;
}
function xorRot(v, d, a, n) { // d = rotr64(d ^ a, n)
  const l = v[d] ^ v[a], h = v[d + 1] ^ v[a + 1];
  if (n === 32) { v[d] = h >>> 0; v[d + 1] = l >>> 0; }
  else if (n === 63) { v[d] = ((l << 1) | (h >>> 31)) >>> 0; v[d + 1] = ((h << 1) | (l >>> 31)) >>> 0; }
  else { v[d] = ((l >>> n) | (h << (32 - n))) >>> 0; v[d + 1] = ((h >>> n) | (l << (32 - n))) >>> 0; }
}
function gb(v, a, b, c, d) {
  blamka(v, a, b); xorRot(v, d, a, 32);
  blamka(v, c, d); xorRot(v, b, c, 24);
  blamka(v, a, b); xorRot(v, d, a, 16);
  blamka(v, c, d); xorRot(v, b, c, 63);
}
function perm(v, i) { // i: Int32Array(16) com índices uint32 (lo) dos 16 u64
  gb(v, i[0], i[4], i[8], i[12]); gb(v, i[1], i[5], i[9], i[13]);
  gb(v, i[2], i[6], i[10], i[14]); gb(v, i[3], i[7], i[11], i[15]);
  gb(v, i[0], i[5], i[10], i[15]); gb(v, i[1], i[6], i[11], i[12]);
  gb(v, i[2], i[7], i[8], i[13]); gb(v, i[3], i[4], i[9], i[14]);
}
const ROWS = [], COLS = [];
for (let i = 0; i < 8; i++) {
  ROWS.push(Int32Array.from({ length: 16 }, (_, k) => (16 * i + k) * 2));
  const c = []; for (let k = 0; k < 8; k++) c.push(32 * k + 4 * i, 32 * k + 4 * i + 1);
  COLS.push(Int32Array.from(c.map((x, n) => (n % 2 ? c[n - 1] + 2 : x))));
}
// colunas: u64 (16k+2i) e (16k+2i+1) -> índices uint32 = 2*(16k+2i) e 2*(16k+2i+1)
for (let i = 0; i < 8; i++) { const c = []; for (let k = 0; k < 8; k++) { c.push(2 * (16 * k + 2 * i)); c.push(2 * (16 * k + 2 * i + 1)); } COLS[i] = Int32Array.from(c); }

const R = new Uint32Array(256), Q = new Uint32Array(256);
function fill(dst, dOff, A, aOff, B, bOff, xorDst) {
  for (let i = 0; i < 256; i++) { const x = A[aOff + i] ^ B[bOff + i]; R[i] = x; Q[i] = x; }
  for (let i = 0; i < 8; i++) perm(Q, ROWS[i]);
  for (let i = 0; i < 8; i++) perm(Q, COLS[i]);
  if (xorDst) for (let i = 0; i < 256; i++) dst[dOff + i] ^= R[i] ^ Q[i];
  else for (let i = 0; i < 256; i++) dst[dOff + i] = R[i] ^ Q[i];
}

function argon2idRaw({ password, salt, secret = Buffer.alloc(0), ad = Buffer.alloc(0), m, t, p, tagLength = 32 }) {
  password = Buffer.from(password); salt = Buffer.from(salt);
  if (!(p >= 1 && t >= 1 && m >= 8 * p && salt.length >= 8 && tagLength >= 4)) throw new RangeError('parâmetros Argon2 inválidos');
  const h0 = blake2b(Buffer.concat([le32(p), le32(tagLength), le32(m), le32(t), le32(0x13), le32(2),
    le32(password.length), password, le32(salt.length), salt, le32(secret.length), secret, le32(ad.length), ad]), 64);
  const mp = 4 * p * Math.floor(m / (4 * p)), q = mp / p, sl = q / 4;
  const mem = new Uint32Array(mp * 256);
  const put = (off, buf) => { for (let i = 0; i < 256; i++) mem[off + i] = buf.readUInt32LE(i * 4); };
  for (let l = 0; l < p; l++) {
    put((l * q) * 256, hprime(Buffer.concat([h0, le32(0), le32(l)]), 1024));
    put((l * q + 1) * 256, hprime(Buffer.concat([h0, le32(1), le32(l)]), 1024));
  }
  const zero = new Uint32Array(256), inp = new Uint32Array(256), addr = new Uint32Array(256);
  const nextAddr = () => { inp[12]++; fill(addr, 0, zero, 0, inp, 0, false); fill(addr, 0, zero, 0, addr, 0, false); };
  const bq = BigInt(q);
  for (let pass = 0; pass < t; pass++) {
    for (let slice = 0; slice < 4; slice++) {
      const indep = pass === 0 && slice < 2;
      for (let lane = 0; lane < p; lane++) {
        if (indep) { inp.fill(0); inp[0] = pass; inp[2] = lane; inp[4] = slice; inp[6] = mp; inp[8] = t; inp[10] = 2; }
        let start = 0;
        if (pass === 0 && slice === 0) { start = 2; if (indep) nextAddr(); }
        for (let i = start; i < sl; i++) {
          const col = slice * sl + i;
          const prevCol = col === 0 ? q - 1 : col - 1;
          const prevOff = (lane * q + prevCol) * 256;
          let j1, j2;
          if (indep) {
            if (i % 128 === 0) nextAddr();
            j1 = addr[(i % 128) * 2]; j2 = addr[(i % 128) * 2 + 1];
          } else { j1 = mem[prevOff]; j2 = mem[prevOff + 1]; }
          const refLane = (pass === 0 && slice === 0) ? lane : j2 % p;
          const same = refLane === lane;
          let area;
          if (pass === 0) {
            if (slice === 0) area = i - 1;
            else area = same ? slice * sl + i - 1 : slice * sl + (i === 0 ? -1 : 0);
          } else area = same ? q - sl + i - 1 : q - sl + (i === 0 ? -1 : 0);
          const x = (BigInt(j1) * BigInt(j1)) >> 32n;
          const rel = BigInt(area) - 1n - ((BigInt(area) * x) >> 32n);
          const startPos = pass === 0 ? 0 : (slice === 3 ? 0 : (slice + 1) * sl);
          const abs = Number((BigInt(startPos) + rel) % bq);
          fill(mem, (lane * q + col) * 256, mem, prevOff, mem, (refLane * q + abs) * 256, pass > 0);
        }
      }
    }
  }
  const fin = new Uint32Array(256);
  for (let l = 0; l < p; l++) for (let i = 0; i < 256; i++) fin[i] ^= mem[(l * q + q - 1) * 256 + i];
  const bytes = Buffer.alloc(1024); for (let i = 0; i < 256; i++) bytes.writeUInt32LE(fin[i], i * 4);
  return hprime(bytes, tagLength);
}
module.exports = { argon2idRaw, hprime };

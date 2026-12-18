'use strict';
// Janela deslizante em memória. Para múltiplas instâncias, mover para Redis (ver docs/PRODUCAO.md).
function createLimiter({ windowMs, max, maxKeys = 50000 }, now = Date.now) {
  const m = new Map();
  return {
    hit(key) {
      const t = now(); let a = m.get(key);
      if (!a) { if (m.size >= maxKeys) { for (const k of m.keys()) { m.delete(k); if (m.size < maxKeys * 0.9) break; } } a = []; m.set(key, a); }
      while (a.length && a[0] <= t - windowMs) a.shift();
      if (a.length >= max) return { ok: false, retryAfter: Math.ceil((a[0] + windowMs - t) / 1000) };
      a.push(t); return { ok: true };
    },
    reset(key) { m.delete(key); },
    size: () => m.size,
  };
}
module.exports = { createLimiter };

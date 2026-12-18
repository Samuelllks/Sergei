'use strict';
// Validação estrita por esquema: tipos, limites, chaves desconhecidas rejeitadas (anti mass-assignment / parameter tampering).
const { E } = require('../http/errors');
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const T = {
  str: (o = {}) => v => {
    if (typeof v !== 'string') throw 'deve ser texto';
    const s = o.trim === false ? v : v.trim();
    if (s.length < (o.min ?? 0)) throw `mínimo de ${o.min} caracteres`;
    if (s.length > (o.max ?? 1000)) throw `máximo de ${o.max ?? 1000} caracteres`;
    if (CTRL.test(s) && !o.multiline) throw 'caracteres de controle não permitidos';
    if (o.multiline && /[\u0000\u007f]/.test(s)) throw 'caracteres de controle não permitidos';
    if (o.re && !o.re.test(s)) throw o.msg || 'formato inválido';
    return o.lower ? s.toLowerCase() : s;
  },
  int: (o = {}) => v => { if (!Number.isInteger(v)) throw 'deve ser inteiro'; if (v < (o.min ?? -2147483648) || v > (o.max ?? 2147483647)) throw `fora do intervalo (${o.min}..${o.max})`; return v; },
  bool: () => v => { if (typeof v !== 'boolean') throw 'deve ser verdadeiro/falso'; return v; },
  oneOf: (...vals) => v => { if (!vals.includes(v)) throw `valor deve ser um de: ${vals.join(', ')}`; return v; },
  arr: (item, o = {}) => v => { if (!Array.isArray(v)) throw 'deve ser lista'; if (v.length < (o.min ?? 0) || v.length > (o.max ?? 100)) throw `lista deve ter entre ${o.min ?? 0} e ${o.max ?? 100} itens`; return v.map((x, i) => { try { return item(x); } catch (e) { throw `item ${i + 1}: ${e}`; } }); },
  obj: (shape, o = {}) => v => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw 'deve ser objeto';
    const out = {};
    for (const k of Object.keys(v)) if (!Object.prototype.hasOwnProperty.call(shape, k)) throw `campo não permitido: ${k}`;
    for (const [k, f] of Object.entries(shape)) {
      const opt = f.optional; const fn = f.fn || f;
      if (!Object.prototype.hasOwnProperty.call(v, k) || v[k] === undefined) { if (!opt) throw `campo obrigatório: ${k}`; continue; }
      if (v[k] === null && f.nullable) { out[k] = null; continue; }
      try { out[k] = fn(v[k]); } catch (e) { throw `${k}: ${e}`; }
    }
    return out;
  },
  opt: fn => ({ fn, optional: true }),
  optNull: fn => ({ fn, optional: true, nullable: true }),
};
function parse(schema, data) { try { return schema(data); } catch (e) { if (typeof e === 'string') throw E.bad(e, 'validation_error'); throw e; } }

const COMMON = new Set(['123456789012', 'password1234', 'senha1234567', 'qwertyuiop12', 'administrador', 'exame nexus', 'examenexus', 'nexus1234567', 'abcdefghijkl', 'mudar1234567', 'brasil123456', 'password12345', 'senha12345678', 'letmein123456', 'welcome12345', 'changeme1234']);
function checkPassword(pw, { min = 12, login = '', name = '' } = {}) {
  if (typeof pw !== 'string') return 'Senha inválida.';
  if (pw.length < min) return `A senha deve ter pelo menos ${min} caracteres.`;
  if (pw.length > 128) return 'A senha deve ter no máximo 128 caracteres.';
  const low = pw.toLowerCase();
  if (COMMON.has(low) || /^(.)\1+$/.test(pw)) return 'Senha muito comum ou previsível.';
  if (new Set(pw).size < 6) return 'A senha tem poucos caracteres distintos.';
  if (/^(0123456789|1234567890|abcdefghij|qwertyuiop|asdfghjkl)/i.test(pw)) return 'Senha com sequência previsível.';
  const l = String(login).toLowerCase().split('@')[0];
  if (l.length >= 4 && low.includes(l)) return 'A senha não pode conter o seu login.';
  for (const part of String(name).toLowerCase().split(/\s+/)) if (part.length >= 5 && low.includes(part)) return 'A senha não pode conter o seu nome.';
  return null;
}
// defesa contra injeção de fórmulas em planilhas (CSV/Excel)
const csvCell = x => { let s = String(x ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
module.exports = { T, parse, checkPassword, csvCell };

'use strict';
// Log JSON em stdout. Nunca registra corpo de requisição, cookies, senhas, tokens ou nomes.
const SENSITIVE = /pass|senha|token|secret|cookie|authorization|code|codigo|totp|resposta|answer|nome|name|login|email/i;
function create(level = 'info', sink = s => process.stdout.write(s + '\n')) {
  const order = { debug: 0, info: 1, warn: 2, error: 3 };
  const w = (lv) => (msg, f = {}) => {
    if (order[lv] < order[level]) return;
    const o = { ts: new Date().toISOString(), level: lv, msg };
    for (const [k, v] of Object.entries(f)) o[k] = SENSITIVE.test(k) ? '[redigido]' : v;
    sink(JSON.stringify(o));
  };
  return { debug: w('debug'), info: w('info'), warn: w('warn'), error: w('error') };
}
module.exports = { create };

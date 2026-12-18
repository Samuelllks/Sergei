'use strict';
const { T, parse } = require('./validate');
const DEFAULTS = {
  provaAberta: false,           // seguro por padrão: o administrador abre a prova
  tempoMin: 180, nQuestoes: 35, embaralharQuestoes: false, embaralharAlternativas: true, maxTentativas: 1,
  correcao: { modo: 'bloqueada', nota: true, alternativaCorreta: true, alternativaEscolhida: true, resolucao: true, formulas: true, explicacao: true, referencias: true },
};
const SCHEMA = T.obj({
  provaAberta: T.bool(), tempoMin: T.int({ min: 0, max: 600 }), nQuestoes: T.int({ min: 1, max: 500 }),
  embaralharQuestoes: T.bool(), embaralharAlternativas: T.bool(), maxTentativas: T.int({ min: 1, max: 10 }),
  correcao: T.obj({ modo: T.oneOf('bloqueada', 'imediata', 'apos_encerramento_geral'), nota: T.bool(), alternativaCorreta: T.bool(), alternativaEscolhida: T.bool(), resolucao: T.bool(), formulas: T.bool(), explicacao: T.bool(), referencias: T.bool() }),
});
function create(ctx) {
  const d = ctx.db.app;
  const get = () => {
    const r = d.prepare("SELECT value FROM config WHERE key='exam'").get(); let v = {};
    try { v = r ? JSON.parse(r.value) : {}; } catch { /* usa padrão */ }
    return Object.assign({}, DEFAULTS, v, { correcao: Object.assign({}, DEFAULTS.correcao, v.correcao || {}) });
  };
  function set(input, actor) {
    const v = parse(SCHEMA, input), old = get();
    const changed = Object.keys(v).filter(k => JSON.stringify(v[k]) !== JSON.stringify(old[k]));
    d.prepare("INSERT INTO config(key,value,updated_at,updated_by) VALUES('exam',?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by").run(JSON.stringify(v), ctx.now(), actor.id);
    return { config: v, changed };
  }
  return { get, set, DEFAULTS };
}
module.exports = { create, DEFAULTS };

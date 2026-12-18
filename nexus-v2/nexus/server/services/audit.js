'use strict';
// Trilha de auditoria append-only com cadeia de HMAC (detecta alteração, remoção ou reordenação).
// Nunca grava senhas, tokens, respostas ou dados pessoais: só ids, ação, resultado e IP "hasheado".
const SAFE_KEYS = new Set(['reason', 'role', 'count', 'fields', 'format', 'from', 'to', 'ids', 'mode', 'type', 'kind', 'keyId', 'file', 'imported', 'rejected', 'status', 'route', 'limit', 'active', 'released', 'n', 'attemptId', 'questionId']);
function create(ctx) {
  const { db, keyring } = ctx; const db_ = db.app;
  const last = db_.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1');
  const ins = db_.prepare('INSERT INTO audit_log(at,actor_id,actor_role,action,target_type,target_id,outcome,ip_hash,detail,prev_hash,hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const anchor = () => { const r = db_.prepare("SELECT value FROM meta WHERE key='audit_anchor'").get(); return r ? r.value : 'GENESIS'; };
  const canon = (e) => JSON.stringify([e.at, e.actor_id, e.actor_role, e.action, e.target_type, e.target_id, e.outcome, e.ip_hash, e.detail]);
  function clean(d) {
    if (!d) return null; const o = {};
    for (const [k, v] of Object.entries(d)) if (SAFE_KEYS.has(k) && (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string' && v.length <= 200 || Array.isArray(v) && v.length <= 50 && v.every(x => typeof x === 'string' || typeof x === 'number'))) o[k] = v;
    return Object.keys(o).length ? JSON.stringify(o) : null;
  }
  function log({ actor, action, target, outcome = 'ok', ip, detail }) {
    const prev = (last.get() || {}).hash || anchor();
    const e = { at: ctx.now(), actor_id: actor ? actor.id : null, actor_role: actor ? actor.role : null, action,
      target_type: target ? target.type : null, target_id: target ? String(target.id) : null, outcome,
      ip_hash: ip ? ctx.ipHash(ip) : null, detail: clean(detail) };
    const hash = keyring.mac('audit', prev + '|' + canon(e));
    ins.run(e.at, e.actor_id, e.actor_role, e.action, e.target_type, e.target_id, e.outcome, e.ip_hash, e.detail, prev, hash);
    ctx.log.info('audit', { action, outcome, actor: e.actor_id, target: e.target_id });
  }
  function verify() {
    let prev = anchor(), n = 0;
    for (const r of db_.prepare('SELECT * FROM audit_log ORDER BY id').iterate()) {
      if (r.prev_hash !== prev) return { ok: false, brokenAt: r.id, reason: 'encadeamento' };
      if (keyring.mac('audit', prev + '|' + canon(r)) !== r.hash) return { ok: false, brokenAt: r.id, reason: 'hash' };
      prev = r.hash; n++;
    }
    return { ok: true, entries: n };
  }
  function list({ limit = 100, beforeId = null, action = null, actor = null }) {
    const w = [], p = [];
    if (beforeId) { w.push('id < ?'); p.push(beforeId); }
    if (action) { w.push('action = ?'); p.push(action); }
    if (actor) { w.push('actor_id = ?'); p.push(actor); }
    return db_.prepare(`SELECT id,at,actor_id,actor_role,action,target_type,target_id,outcome,detail FROM audit_log ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`).all(...p, Math.min(limit, 500));
  }
  // retenção: remove entradas antigas preservando a verificabilidade (âncora = hash da última removida)
  function purgeOlderThan(cutoff) {
    const { tx } = require('../db/open');
    return tx(db_, () => {
      const lastOld = db_.prepare('SELECT id,hash FROM audit_log WHERE at < ? ORDER BY id DESC LIMIT 1').get(cutoff);
      if (!lastOld) return 0;
      db_.exec('DROP TRIGGER audit_no_delete');
      const r = db_.prepare('DELETE FROM audit_log WHERE id <= ?').run(lastOld.id);
      db_.exec("CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_log é append-only'); END;");
      db_.prepare("INSERT INTO meta(key,value) VALUES('audit_anchor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(lastOld.hash);
      return Number(r.changes);
    });
  }
  return { log, verify, list, purgeOlderThan };
}
module.exports = { create };

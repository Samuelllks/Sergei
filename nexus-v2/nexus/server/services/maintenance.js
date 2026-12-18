'use strict';
// Re-cifragem após rotação de DEK + varredura de uso de chaves.
const { tx } = require('../db/open');
function create(ctx) {
  const { keyring, db } = ctx;
  const targets = [
    { db: db.app, table: 'users', pk: ['id'], cols: { login_enc: r => `u:login:${r.id}`, name_enc: r => `u:name:${r.id}`, totp_enc: r => `u:totp:${r.id}`, totp_pending_enc: r => `u:totp:${r.id}` } },
    { db: db.app, table: 'attempts', pk: ['id'], cols: { layout_enc: r => 'at:layout:' + r.id, result_enc: r => 'at:result:' + r.id } },
    { db: db.app, table: 'answers', pk: ['attempt_id', 'question_id'], cols: { answer_enc: r => `at:ans:${r.attempt_id}:${r.question_id}` } },
    { db: db.bank, table: 'questions', pk: ['id'], cols: { payload_enc: r => 'q:' + r.id } },
    { db: db.bank, table: 'images', pk: ['id'], cols: { data_enc: r => 'i:' + r.id } },
    { db: db.grading, table: 'answer_keys', pk: ['question_id'], cols: { payload_enc: r => 'k:' + r.question_id } },
  ];
  function reencrypt() {
    const active = keyring.activeId; let moved = 0, failed = 0;
    for (const t of targets) {
      tx(t.db, () => {
        for (const r of t.db.prepare(`SELECT * FROM ${t.table}`).all()) for (const [col, aad] of Object.entries(t.cols)) {
          const v = r[col]; if (!v || keyring.keyIdOf(v) === active) continue;
          const a = aad(r); let nv;
          try { nv = keyring.encrypt(keyring.decrypt(v, a), a); } catch { failed++; ctx.log.error('reencrypt_failed', { table: t.table, col }); continue; } // registro corrompido/adulterado: não aborta a rotação
          t.db.prepare(`UPDATE ${t.table} SET ${col}=? WHERE ${t.pk.map(k => k + '=?').join(' AND ')}`).run(nv, ...t.pk.map(k => r[k])); moved++;
        }
      });
    }
    reencrypt.lastFailed = failed; return moved;
  }
  function keyUsage() {
    const use = {};
    for (const t of targets) for (const r of t.db.prepare(`SELECT * FROM ${t.table}`).all()) for (const col of Object.keys(t.cols)) { const k = r[col] && keyring.keyIdOf(r[col]); if (k) use[k] = (use[k] || 0) + 1; }
    return use;
  }
  function rotate() {
    const newId = keyring.rotate(), moved = reencrypt(), usage = keyUsage();
    for (const k of keyring.usedKeyIds()) if (k.status === 'retired' && !usage[k.id]) keyring.retire(k.id);
    return { newKeyId: newId, reencrypted: moved, failed: reencrypt.lastFailed, usage };
  }
  return { reencrypt, keyUsage, rotate };
}
module.exports = { create };

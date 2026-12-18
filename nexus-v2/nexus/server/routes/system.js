'use strict';
const path = require('node:path');
function register(ctx) {
  const { route, audit, backup, maint, keyring } = ctx;
  const ST = { auth: 'full', perm: 'system:manage', stepUp: true };
  const act = c => ({ id: c.cur.user.id, role: c.role });
  route('GET', '/api/admin/system/info', { auth: 'full', perm: 'system:manage' }, c => {
    const lv = ctx.db.app.prepare("SELECT value FROM meta WHERE key='last_backup_verified'").get();
    return { chaves: keyring.usedKeyIds(), uso: maint.keyUsage(), auditoria: audit.verify(), backups: backup.list().slice(0, 20), ultimoBackupVerificado: lv ? JSON.parse(lv.value) : null, retencaoAuditoriaDias: ctx.cfg.auditRetentionDays };
  });
  route('POST', '/api/admin/system/rotate-keys', Object.assign({ limit: 'heavy' }, ST), c => { const r = maint.rotate(); audit.log({ actor: act(c), action: 'system.rotate_keys', ip: c.ip, detail: { keyId: r.newKeyId, count: r.reencrypted } }); return r; });
  route('POST', '/api/admin/system/backup', Object.assign({ limit: 'heavy' }, ST), c => {
    const b = backup.run(); const v = backup.verify(b.file); backup.prune();
    audit.log({ actor: act(c), action: 'system.backup', ip: c.ip, detail: { file: path.basename(b.file), kind: 'manual' } });
    return { file: path.basename(b.file), bytes: b.bytes, verificado: v.files };
  });
}
module.exports = { register };

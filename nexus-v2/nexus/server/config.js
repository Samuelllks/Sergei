'use strict';
// Configuração exclusivamente por variáveis de ambiente. Nada secreto no código.
const path = require('node:path');
const root = path.join(__dirname, '..');
function load(env = process.env, overrides = {}) {
  const mode = env.NEXUS_ENV || 'production';          // production | development | test
  const prod = mode === 'production';
  const c = {
    mode, prod,
    host: env.HOST || '127.0.0.1', port: +(env.PORT || 8443),
    publicDir: path.join(root, 'public'),
    dataDir: path.resolve(env.NEXUS_DATA_DIR || path.join(root, 'var', 'data')),
    keysDir: path.resolve(env.NEXUS_KEYS_DIR || path.join(root, 'var', 'keys')),
    backupDir: path.resolve(env.NEXUS_BACKUP_DIR || path.join(root, 'var', 'backups')),
    kekFile: env.NEXUS_MASTER_KEY_FILE || (prod ? null : path.join(root, '.dev-secrets', 'master.key')),
    kekEnv: env.NEXUS_MASTER_KEY || null,
    publicOrigin: env.NEXUS_PUBLIC_ORIGIN || (prod ? null : `http://localhost:${env.PORT || 8443}`),
    tlsCert: env.NEXUS_TLS_CERT || null, tlsKey: env.NEXUS_TLS_KEY || null,
    trustProxy: +(env.NEXUS_TRUST_PROXY || 0),          // nº de proxies confiáveis à frente (0 = nenhum)
    argon: { m: +(env.NEXUS_ARGON_M || 19456), t: +(env.NEXUS_ARGON_T || 2), p: +(env.NEXUS_ARGON_P || 1) },
    backupEveryH: +(env.NEXUS_BACKUP_EVERY_H || 6), backupKeepDays: +(env.NEXUS_BACKUP_KEEP_DAYS || 30), backupMinKeep: +(env.NEXUS_BACKUP_MIN_KEEP || 7),
    auditRetentionDays: +(env.NEXUS_AUDIT_RETENTION_DAYS || 730),
    sess: { // tempos em ms
      staffIdle: 15 * 60e3, staffAbs: 8 * 3600e3, candIdle: 60 * 60e3, candAbs: 12 * 3600e3, pendingTtl: 10 * 60e3, stepUp: 5 * 60e3 },
    lockout: { maxFails: 5, baseMs: 5 * 60e3, maxMs: 60 * 60e3 },
    cookieName: null, secureCookies: prod, limitScale: 1,
  };
  Object.assign(c, overrides);
  if (overrides.argon) c.argon = overrides.argon;
  if (overrides.sess) c.sess = Object.assign({}, c.sess, overrides.sess);
  c.cookieName = c.secureCookies ? '__Host-nexus_sid' : 'nexus_sid';
  if (!c.publicOrigin && c.mode !== 'test') throw new Error('NEXUS_PUBLIC_ORIGIN é obrigatório (ex.: https://exame.suaorg.com.br).');
  if (c.prod) {
    if (c.limitScale !== 1) throw new Error('limitScale só é permitido fora de produção.');
    if (!/^https:\/\//.test(c.publicOrigin)) throw new Error('Em produção NEXUS_PUBLIC_ORIGIN deve ser https://');
    if (!(c.tlsCert && c.tlsKey) && !c.trustProxy) throw new Error('Em produção configure TLS nativo (NEXUS_TLS_CERT/KEY) ou proxy TLS 1.3 confiável (NEXUS_TRUST_PROXY=1).');
    if (!c.kekFile && !c.kekEnv) throw new Error('Em produção defina NEXUS_MASTER_KEY_FILE (ou NEXUS_MASTER_KEY).');
    if (c.argon.m < 19456 || c.argon.t < 2) throw new Error('Parâmetros Argon2id abaixo do mínimo OWASP (m>=19456, t>=2).');
  }
  return c;
}
module.exports = { load };

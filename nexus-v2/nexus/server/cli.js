'use strict';
// Operações administrativas locais (exigem acesso ao servidor + à chave-mestra). Nada disto é exposto via HTTP.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('./app');
const { loadKek } = require('./crypto/keyring');
const args = process.argv.slice(2), cmd = args[0];
const opt = n => { const i = args.indexOf('--' + n); return i > 0 ? args[i + 1] : undefined; };
const flag = n => args.includes('--' + n);

async function readHidden(q) {
  process.stdout.write(q); const rl = require('node:readline').createInterface({ input: process.stdin, terminal: false });
  return new Promise(r => rl.once('line', l => { rl.close(); r(l); }));
}
const HELP = `Uso: npm run cli -- <comando>
  create-superadmin --login L --name "Nome" [--password-stdin]   cria o 1º superadministrador (senha temporária; MFA obrigatório no 1º acesso)
  seed [--file authoring/seed/questoes.seed.json]                importa o banco inicial (cifrado) para bank.db/grading.db
  unlock-user --login L          remove bloqueio de login        reset-mfa --login L     remove o 2º fator (será recadastrado)
  reset-password --login L       gera senha temporária
  rotate-keys                    nova DEK + re-cifragem completa  rotate-kek --new-file F   re-embrulha o keyring com nova KEK
  backup                         backup cifrado + verificação     verify-backup --file F   testa restauração em diretório temporário
  restore --file F --to DIR      restaura em diretório VAZIO      prune-backups
  audit-verify                   verifica a cadeia de auditoria   audit-purge   aplica a retenção definida
  restore-attempt --id ID        desfaz exclusão lógica de uma prova    purge-deleted   remove definitivamente provas excluídas logicamente
  gen-key [--out FILE]           gera uma KEK de 32 bytes (base64)`;

(async () => {
  if (!cmd || cmd === 'help') return console.log(HELP);
  if (cmd === 'gen-key') {
    const k = crypto.randomBytes(32).toString('base64'), out = opt('out');
    if (out) { fs.writeFileSync(out, k + '\n', { mode: 0o600, flag: 'wx' }); console.log('KEK gravada em', out, '(permissão 600). Guarde uma cópia OFFLINE.'); } else console.log(k);
    return;
  }
  if (cmd === 'restore') { // não abre os bancos de produção
    const { createApp: _ } = require('./app'); const cfg = require('./config').load();
    const kek = loadKek({ file: cfg.kekFile, env: cfg.kekEnv, allowCreate: false, production: cfg.prod });
    const stub = { cfg, keyring: { kek, data: {} }, now: Date.now, db: {} };
    const rep = require('./services/backup').create(stub).restore(opt('file'), path.resolve(opt('to')), kek);
    return console.log('Restaurado e verificado:', JSON.stringify(rep, null, 1));
  }
  const app = createApp(), ctx = app.ctx, A = ctx.accounts, D = ctx.db.app;
  const sys = { id: 'cli', role: 'superadmin' };
  const user = () => { const u = A.byLogin(A.normLogin(opt('login'))); if (!u) throw new Error('usuário não encontrado'); return u; };
  switch (cmd) {
    case 'create-superadmin': {
      const login = opt('login'), nome = opt('name'); if (!login || !nome) throw new Error('informe --login e --name');
      const pwd = flag('password-stdin') ? (await readHidden('Senha (>=14 caracteres): ')).trim() : undefined;
      const r = await A.createUser({ role: 'superadmin', nome, login, password: pwd }, sys);
      ctx.audit.log({ actor: sys, action: 'user.create', target: { type: 'user', id: r.id }, detail: { role: 'superadmin', kind: 'cli' } });
      console.log('Superadministrador criado:', r.login); if (r.tempPassword) console.log('Senha temporária (exibida UMA vez):', r.tempPassword);
      console.log('No primeiro acesso será exigida a troca de senha e o cadastro do autenticador (TOTP).'); break;
    }
    case 'seed': {
      const file = path.resolve(opt('file') || path.join(__dirname, '..', 'authoring', 'seed', 'questoes.seed.json'));
      const data = JSON.parse(fs.readFileSync(file, 'utf8')); const r = ctx.bank.importBatch(data, sys, 'seed');
      ctx.audit.log({ actor: sys, action: 'bank.import', detail: { imported: r.imported.length, rejected: r.rejected.length, kind: 'seed' } });
      console.log(`Importadas: ${r.imported.length}; rejeitadas: ${r.rejected.length}`); r.rejected.forEach(x => console.log(' -', x)); break;
    }
    case 'unlock-user': { const u = user(); D.prepare('UPDATE users SET failed_count=0,locked_until=0 WHERE id=?').run(u.id); ctx.audit.log({ actor: sys, action: 'user.unlock', target: { type: 'user', id: u.id } }); console.log('Desbloqueado.'); break; }
    case 'reset-mfa': { const u = user(); A.adminResetMfa(u.id, sys); ctx.audit.log({ actor: sys, action: 'user.mfa_reset', target: { type: 'user', id: u.id } }); console.log('MFA removido; será recadastrado no próximo login.'); break; }
    case 'reset-password': { const u = user(); const r = await A.adminResetPassword(u.id, sys); ctx.audit.log({ actor: sys, action: 'user.password_reset', target: { type: 'user', id: u.id } }); console.log('Senha temporária (UMA vez):', r.tempPassword); break; }
    case 'rotate-keys': { const r = ctx.maint.rotate(); ctx.audit.log({ actor: sys, action: 'system.rotate_keys', detail: { keyId: r.newKeyId, count: r.reencrypted } }); console.log(JSON.stringify(r)); break; }
    case 'rotate-kek': {
      const nf = opt('new-file'); if (!nf) throw new Error('informe --new-file (use gen-key --out)');
      ctx.keyring.rewrap(loadKek({ file: nf, allowCreate: false, production: ctx.cfg.prod }));
      ctx.audit.log({ actor: sys, action: 'system.rotate_kek' }); console.log('Keyring re-embrulhado. Aponte NEXUS_MASTER_KEY_FILE para', nf, 'e mantenha a KEK antiga para restaurar backups antigos.'); break;
    }
    case 'backup': { const b = ctx.backup.run(); const v = ctx.backup.verify(b.file); ctx.backup.prune(); ctx.audit.log({ actor: sys, action: 'system.backup', detail: { file: path.basename(b.file), kind: 'cli' } }); console.log('Backup:', b.file, b.bytes, 'bytes; verificado:', JSON.stringify(v.files)); break; }
    case 'verify-backup': console.log('OK', JSON.stringify(ctx.backup.verify(path.resolve(opt('file'))))); break;
    case 'prune-backups': console.log('Removidos:', ctx.backup.prune()); break;
    case 'audit-verify': { const r = ctx.audit.verify(); console.log(JSON.stringify(r)); if (!r.ok) process.exitCode = 2; break; }
    case 'audit-purge': console.log('Removidas:', ctx.audit.purgeOlderThan(Date.now() - ctx.cfg.auditRetentionDays * 86400e3)); break;
    case 'restore-attempt': { const r = D.prepare('UPDATE attempts SET deleted_at=NULL,deleted_by=NULL WHERE id=?').run(opt('id')); ctx.audit.log({ actor: sys, action: 'attempt.restore', target: { type: 'attempt', id: opt('id') } }); console.log('Restauradas:', Number(r.changes)); break; }
    case 'purge-deleted': {
      if (!flag('yes')) throw new Error('operação irreversível: repita com --yes');
      const ids = D.prepare('SELECT id FROM attempts WHERE deleted_at IS NOT NULL').all().map(r => r.id);
      for (const id of ids) { D.prepare('DELETE FROM answers WHERE attempt_id=?').run(id); D.prepare('DELETE FROM attempt_events WHERE attempt_id=?').run(id); D.prepare('DELETE FROM attempts WHERE id=?').run(id); }
      ctx.audit.log({ actor: sys, action: 'attempt.purge', detail: { count: ids.length } }); console.log('Removidas definitivamente:', ids.length); break;
    }
    default: console.log(HELP); process.exitCode = 1;
  }
  await app.close();
})().catch(e => { console.error('Erro:', e.message); process.exit(1); });

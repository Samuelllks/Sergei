'use strict';
// Backup cifrado (AES-256-GCM, chave derivada da KEK por HKDF + salt aleatório por arquivo). Contém os 3 bancos (VACUUM INTO) + keyring.json (já embrulhado).
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const MAGIC = Buffer.from('NXBKENC1');
const FILES = ['app.db', 'bank.db', 'grading.db'];

function create(ctx) {
  const { cfg, keyring } = ctx;
  const bkKey = salt => Buffer.from(crypto.hkdfSync('sha256', keyring.kek, salt, 'nexus-backup-v1', 32));
  const stamp = () => new Date(ctx.now()).toISOString().replace(/[-:T]/g, '').slice(0, 14);
  function encrypt(plain, salt) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', bkKey(salt), iv, { authTagLength: 16 });
    c.setAAD(MAGIC); const ct = Buffer.concat([c.update(plain), c.final()]);
    return Buffer.concat([MAGIC, salt, iv, ct, c.getAuthTag()]);
  }
  function decrypt(buf, kek = keyring.kek) {
    if (!buf.subarray(0, 8).equals(MAGIC)) throw new Error('arquivo de backup inválido');
    const salt = buf.subarray(8, 24), iv = buf.subarray(24, 36), tag = buf.subarray(buf.length - 16);
    const key = Buffer.from(crypto.hkdfSync('sha256', kek, salt, 'nexus-backup-v1', 32));
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 }); d.setAAD(MAGIC); d.setAuthTag(tag);
    return Buffer.concat([d.update(buf.subarray(36, buf.length - 16)), d.final()]); // falha se adulterado ou KEK errada
  }
  function run() {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nxbk-')); const parts = [];
    try {
      for (const n of FILES) {
        const f = path.join(tmp, n), key = n.replace('.db', '');
        ctx.db[key === 'app' ? 'app' : key].exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
        parts.push({ name: n, data: fs.readFileSync(f) });
      }
      parts.push({ name: 'keyring.json', data: fs.readFileSync(path.join(cfg.keysDir, 'keyring.json')) });
      const header = Buffer.from(JSON.stringify({ v: 1, createdAt: ctx.now(), kekFp: keyring.data.kekFp, files: parts.map(p => ({ name: p.name, size: p.data.length, sha256: crypto.createHash('sha256').update(p.data).digest('hex') })) }));
      const len = Buffer.alloc(4); len.writeUInt32BE(header.length);
      const out = encrypt(Buffer.concat([len, header, ...parts.map(p => p.data)]), crypto.randomBytes(16));
      fs.mkdirSync(cfg.backupDir, { recursive: true, mode: 0o700 });
      const file = path.join(cfg.backupDir, `nexus-${stamp()}-${crypto.randomBytes(3).toString('hex')}.nxbk`);
      fs.writeFileSync(file, out, { mode: 0o600 });
      return { file, bytes: out.length };
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  function unpack(file, kek) {
    const plain = decrypt(fs.readFileSync(file), kek), hl = plain.readUInt32BE(0);
    const header = JSON.parse(plain.subarray(4, 4 + hl).toString('utf8')); let off = 4 + hl; const files = {};
    for (const f of header.files) {
      const data = plain.subarray(off, off + f.size); off += f.size;
      if (crypto.createHash('sha256').update(data).digest('hex') !== f.sha256) throw new Error('hash divergente em ' + f.name);
      files[f.name] = data;
    }
    return { header, files };
  }
  // restaura para um diretório NOVO e vazio (nunca sobrescreve produção) e valida integridade dos bancos
  function restore(file, targetDir, kek) {
    if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).length) throw new Error('o diretório de destino deve estar vazio');
    const { header, files } = unpack(file, kek); fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
    const report = { createdAt: header.createdAt, files: {} };
    for (const [n, data] of Object.entries(files)) {
      const p = path.join(targetDir, n); fs.writeFileSync(p, data, { mode: 0o600 });
      if (n.endsWith('.db')) { const d = new DatabaseSync(p); const r = d.prepare('PRAGMA integrity_check').get(); d.close(); report.files[n] = Object.values(r)[0]; if (Object.values(r)[0] !== 'ok') throw new Error('integrity_check falhou em ' + n); }
      else report.files[n] = 'ok';
    }
    return report;
  }
  function verify(file) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nxvf-'));
    try { const rep = restore(file, path.join(tmp, 'r'), keyring.kek); ctx.db.app.prepare("INSERT INTO meta(key,value) VALUES('last_backup_verified',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify({ at: ctx.now(), file: path.basename(file) })); return rep; }
    finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  const list = () => fs.existsSync(cfg.backupDir) ? fs.readdirSync(cfg.backupDir).filter(f => f.endsWith('.nxbk')).sort().reverse().map(f => { const s = fs.statSync(path.join(cfg.backupDir, f)); return { file: f, bytes: s.size, at: s.mtimeMs }; }) : [];
  function prune() {
    const all = list(), cutoff = ctx.now() - cfg.backupKeepDays * 86400e3; let n = 0;
    all.forEach((b, i) => { if (i >= cfg.backupMinKeep && b.at < cutoff) { fs.unlinkSync(path.join(cfg.backupDir, b.file)); n++; } });
    return n;
  }
  return { run, restore, verify, list, prune, decrypt };
}
module.exports = { create };

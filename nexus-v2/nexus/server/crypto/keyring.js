'use strict';
// Gerenciamento de chaves (envelope encryption):
//   KEK  (chave-mestra)  -> arquivo/variável de ambiente FORA do diretório de dados (ideal: KMS/HSM/secret manager)
//   root + DEKs          -> keyring.json (cifrados com a KEK, AES-256-GCM) em diretório separado dos bancos
//   dados                -> AES-256-GCM com a DEK ativa; cada texto cifrado leva o id da chave (rotação sem parar o sistema)
// Sub-chaves (índice cego, pepper, HMAC de auditoria/selo) derivadas da `root` via HKDF-SHA256.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const b64u = b => Buffer.from(b).toString('base64url');
function sealRaw(key, pt, aad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(pt), c.final()]);
  return Buffer.concat([iv, ct, c.getAuthTag()]);
}
function openRaw(key, blob, aad) {
  if (blob.length < 28) throw new Error('texto cifrado inválido');
  const d = crypto.createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(aad)); d.setAuthTag(blob.subarray(blob.length - 16));
  return Buffer.concat([d.update(blob.subarray(12, blob.length - 16)), d.final()]);
}
const kekFingerprint = kek => crypto.createHash('sha256').update('nexus-kek-check').update(kek).digest('hex').slice(0, 16);

function loadKek({ file, env, allowCreate, production }) {
  let raw;
  if (file && fs.existsSync(file)) {
    if (process.platform !== 'win32') {
      const mode = fs.statSync(file).mode & 0o077;
      if (mode && production) throw new Error(`Permissões inseguras em ${file} (use chmod 600)`);
    }
    raw = fs.readFileSync(file, 'utf8').trim();
  } else if (env) raw = env.trim();
  else if (allowCreate && file) {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    raw = crypto.randomBytes(32).toString('base64'); fs.writeFileSync(file, raw + '\n', { mode: 0o600 });
  } else throw new Error('Chave-mestra (KEK) não configurada: defina NEXUS_MASTER_KEY_FILE (ou NEXUS_MASTER_KEY).');
  const k = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (k.length !== 32) throw new Error('A KEK deve ter exatamente 32 bytes (base64 ou hex).');
  return k;
}

class Keyring {
  constructor(file, kek, data) { this.file = file; this.kek = kek; this.data = data; this._load(); }
  static open(keysDir, kek, { create = true } = {}) {
    const file = path.join(keysDir, 'keyring.json');
    fs.mkdirSync(keysDir, { recursive: true, mode: 0o700 });
    if (!fs.existsSync(file)) {
      if (!create) throw new Error('keyring.json não encontrado');
      const data = { version: 1, kekFp: kekFingerprint(kek), root: null, keys: [] };
      data.root = 'w1.' + b64u(sealRaw(kek, crypto.randomBytes(32), 'nexus-keyring:root'));
      data.keys.push({ id: 1, status: 'active', createdAt: Date.now(), wrapped: 'w1.' + b64u(sealRaw(kek, crypto.randomBytes(32), 'nexus-keyring:dek:1')) });
      const kr = new Keyring(file, kek, data); kr._save(); return kr;
    }
    return new Keyring(file, kek, JSON.parse(fs.readFileSync(file, 'utf8')));
  }
  _load() {
    if (this.data.kekFp !== kekFingerprint(this.kek)) throw new Error('A KEK fornecida não corresponde a este keyring.');
    const unwrap = (w, aad) => openRaw(this.kek, Buffer.from(w.slice(3), 'base64url'), aad);
    this.root = unwrap(this.data.root, 'nexus-keyring:root');
    this.deks = new Map(this.data.keys.map(k => [k.id, unwrap(k.wrapped, 'nexus-keyring:dek:' + k.id)]));
    this.subkeys = new Map();
  }
  _save() {
    const tmp = this.file + '.tmp';
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.bak');
    const fd = fs.openSync(tmp, 'w', 0o600); fs.writeSync(fd, JSON.stringify(this.data, null, 1)); fs.fsyncSync(fd); fs.closeSync(fd);
    fs.renameSync(tmp, this.file);
  }
  get activeId() { return this.data.keys.find(k => k.status === 'active').id; }
  derive(label) {
    if (!this.subkeys.has(label)) this.subkeys.set(label, Buffer.from(crypto.hkdfSync('sha256', this.root, Buffer.alloc(0), 'nexus:' + label, 32)));
    return this.subkeys.get(label);
  }
  encrypt(plain, aad) {
    const id = this.activeId, pt = Buffer.isBuffer(plain) ? plain : Buffer.from(String(plain), 'utf8');
    return `n1.${id}.${b64u(sealRaw(this.deks.get(id), pt, aad))}`;
  }
  keyIdOf(token) { const m = /^n1\.(\d+)\./.exec(token); return m ? +m[1] : null; }
  decrypt(token, aad) {
    const m = /^n1\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(String(token)); if (!m) throw new Error('formato cifrado inválido');
    const k = this.deks.get(+m[1]); if (!k) throw new Error('chave desconhecida');
    return openRaw(k, Buffer.from(m[2], 'base64url'), aad);
  }
  encryptJSON(o, aad) { return this.encrypt(JSON.stringify(o), aad); }
  decryptJSON(t, aad) { return JSON.parse(this.decrypt(t, aad).toString('utf8')); }
  decryptStr(t, aad) { return this.decrypt(t, aad).toString('utf8'); }
  blind(label, value) { return crypto.createHmac('sha256', this.derive('blind:' + label)).update(String(value)).digest('hex'); }
  mac(label, data) { return crypto.createHmac('sha256', this.derive('mac:' + label)).update(data).digest('hex'); }
  // Rotação de DEK: nova chave ativa; a anterior fica "retired" (só decifra) até o re-encrypt terminar.
  rotate() {
    const old = this.data.keys.find(k => k.status === 'active'); old.status = 'retired'; old.retiredAt = Date.now();
    const id = Math.max(...this.data.keys.map(k => k.id)) + 1, dek = crypto.randomBytes(32);
    this.data.keys.push({ id, status: 'active', createdAt: Date.now(), wrapped: 'w1.' + b64u(sealRaw(this.kek, dek, 'nexus-keyring:dek:' + id)) });
    this.deks.set(id, dek); this._save(); return id;
  }
  retire(id) { const k = this.data.keys.find(x => x.id === id); if (k && k.status === 'retired') { k.status = 'destroyed'; delete k.wrapped; this.deks.delete(id); this._save(); } }
  // Rotação da KEK: re-embrulha root e DEKs com a nova KEK (dados não mudam).
  rewrap(newKek) {
    const w = (raw, aad) => 'w1.' + b64u(sealRaw(newKek, raw, aad));
    this.data.root = w(this.root, 'nexus-keyring:root');
    for (const k of this.data.keys) if (k.wrapped) k.wrapped = w(this.deks.get(k.id), 'nexus-keyring:dek:' + k.id);
    this.data.kekFp = kekFingerprint(newKek); this.kek = newKek; this._save();
  }
  usedKeyIds() { return this.data.keys.map(k => ({ id: k.id, status: k.status, createdAt: k.createdAt })); }
}
module.exports = { Keyring, loadKek, sealRaw, openRaw, kekFingerprint };

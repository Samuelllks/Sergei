'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { argon2idRaw } = require('../server/crypto/argon2id');
const { blake2bJs } = require('../server/crypto/blake2b');
const totp = require('../server/crypto/totp');
const pw = require('../server/crypto/passwords');
const { Keyring } = require('../server/crypto/keyring');
const { sanitizeSvg, checkRaster } = require('../server/services/svg');
const { checkPassword, csvCell, T, parse } = require('../server/services/validate');

test('BLAKE2b JS == blake2b512 nativo', () => { for (const n of [0, 1, 127, 128, 129, 1000]) { const d = crypto.randomBytes(n); assert(blake2bJs(d, 64).equals(crypto.createHash('blake2b512').update(d).digest())); } });
test('Argon2id: vetor oficial da RFC 9106 §5.3', () => {
  const tag = argon2idRaw({ password: Buffer.alloc(32, 1), salt: Buffer.alloc(16, 2), secret: Buffer.alloc(8, 3), ad: Buffer.alloc(12, 4), m: 32, t: 3, p: 4, tagLength: 32 });
  assert.strictEqual(tag.toString('hex'), '0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659');
});
test('TOTP: vetor RFC 6238 e bloqueio de reutilização do código', () => {
  const s = Buffer.from('12345678901234567890'); assert.strictEqual(totp.hotp(s, 1, 8), '94287082');
  const now = 1_700_000_000_000, code = totp.hotp(s, totp.step(now));
  const st = totp.verifyTotp(s, code, now, 0); assert.strictEqual(st, totp.step(now));
  assert.strictEqual(totp.verifyTotp(s, code, now, st), null, 'o mesmo código não pode ser aceito duas vezes');
  assert.strictEqual(totp.verifyTotp(s, '000000', now, 0), null); assert.strictEqual(totp.verifyTotp(s, 'abc', now, 0), null);
});
test('Senhas: Argon2id PHC, pepper, rehash e adulteração', async () => {
  const pep = crypto.randomBytes(32), params = { m: 64, t: 1, p: 1 };
  const h = await pw.hashPassword(pep, 'correct horse battery', params);
  assert.match(h, /^\$argon2id\$v=19\$m=64,t=1,p=1\$/);
  assert(await pw.verifyPassword(pep, 'correct horse battery', h)); assert(!(await pw.verifyPassword(pep, 'wrong', h)));
  assert(!(await pw.verifyPassword(crypto.randomBytes(32), 'correct horse battery', h)), 'pepper diferente deve falhar');
  assert(pw.needsRehash(h, { m: 19456, t: 2, p: 1 })); assert(!pw.needsRehash(h, params));
  assert(!(await pw.verifyPassword(pep, 'x', h.replace('m=64', 'm=99999999'))), 'parâmetros abusivos rejeitados');
});
test('Senha pesada (19 MiB, t=2) roda em worker e confere', async () => {
  const pep = crypto.randomBytes(32), h = await pw.hashPassword(pep, 'senha-forte-123', { m: 19456, t: 2, p: 1 });
  assert(await pw.verifyPassword(pep, 'senha-forte-123', h));
});
test('AES-256-GCM: AAD, adulteração e rotação de chaves (DEK + KEK)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-')), kek = crypto.randomBytes(32), kr = Keyring.open(dir, kek);
  const t = kr.encrypt('segredo', 'ctx:a'); assert.strictEqual(kr.decryptStr(t, 'ctx:a'), 'segredo');
  assert.throws(() => kr.decrypt(t, 'ctx:b'), 'AAD diferente deve falhar');
  const parts = t.split('.'), buf = Buffer.from(parts[2], 'base64url'); buf[20] ^= 1; parts[2] = buf.toString('base64url');
  assert.throws(() => kr.decrypt(parts.join('.'), 'ctx:a'), 'texto adulterado deve falhar');
  assert.notStrictEqual(kr.encrypt('segredo', 'ctx:a'), kr.encrypt('segredo', 'ctx:a'), 'IV aleatório');
  const id2 = kr.rotate(); assert.strictEqual(kr.keyIdOf(kr.encrypt('x', 'a')), id2); assert.strictEqual(kr.decryptStr(t, 'ctx:a'), 'segredo');
  assert.throws(() => Keyring.open(dir, crypto.randomBytes(32)), /KEK/);
  const kek2 = crypto.randomBytes(32); kr.rewrap(kek2); assert.strictEqual(Keyring.open(dir, kek2).decryptStr(t, 'ctx:a'), 'segredo');
  assert.throws(() => Keyring.open(dir, kek), /KEK/);
  assert(!fs.readFileSync(path.join(dir, 'keyring.json'), 'utf8').includes(kek.toString('base64')));
});
test('SVG: aceita figuras legítimas e rejeita vetores de XSS/SSRF', () => {
  const dir = path.join(__dirname, '..', 'authoring', 'img'); let n = 0;
  for (const f of fs.readdirSync(dir)) { sanitizeSvg(fs.readFileSync(path.join(dir, f), 'utf8')); n++; } assert.strictEqual(n, 18);
  const bad = ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"/>', '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><iframe/></foreignObject></svg>', '<svg xmlns="http://www.w3.org/2000/svg"><image href="http://evil/x.png"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg"><use href="http://evil/#a"/></svg>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>', '<svg xmlns="http://www.w3.org/2000/svg"><rect style="background:url(http://e/x)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(http://evil/x)"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" values="javascript:alert(1)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[<script>]]></svg>', '<svg xmlns="http://www.w3.org/2000/svg"/><svg/>', '<html><svg/></html>', '<svg xmlns="http://www.w3.org/2000/svg"><text>&bomb;</text></svg>'];
  for (const b of bad) assert.throws(() => sanitizeSvg(b), undefined, 'deveria rejeitar: ' + b.slice(0, 60));
  assert.throws(() => sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg">' + '<g>'.repeat(100) + '</g>'.repeat(100) + '</svg>'));
  assert.throws(() => sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg">' + 'a'.repeat(300 * 1024) + '</svg>'));
  const out = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><text x="1">a &amp; b &lt;c&gt;</text></svg>'); assert(!/<c>/.test(out));
});
test('Imagens raster: assinatura/estrutura validadas', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from([0, 0, 0, 0]), Buffer.from('IEND'), Buffer.from([0xae, 0x42, 0x60, 0x82])]);
  assert.strictEqual(checkRaster(png), 'image/png');
  assert.throws(() => checkRaster(Buffer.concat([png, Buffer.from('<script>alert(1)</script>')])), /malformado/);
  assert.throws(() => checkRaster(Buffer.from('<html><script>alert(1)</script></html>')));
  assert.throws(() => checkRaster(Buffer.alloc(2 * 1024 * 1024, 1)));
});
test('Validação estrita: campos extras, tipos e limites', () => {
  const s = T.obj({ a: T.int({ min: 1, max: 5 }), b: T.opt(T.str({ max: 3 })) });
  assert.deepStrictEqual(parse(s, { a: 2 }), { a: 2 });
  for (const bad of [{ a: 2, x: 1 }, { a: '2' }, { a: 9 }, { a: 1, b: 'abcd' }, {}, [], null, { a: 1, __proto__: { x: 1 }, constructor: 1 }]) assert.throws(() => parse(s, bad));
  assert.throws(() => parse(s, JSON.parse('{"a":1,"__proto__":{"admin":true}}')));
  assert.strictEqual({}.admin, undefined);
});
test('Política de senha e injeção de fórmulas em CSV', () => {
  assert(checkPassword('curta')); assert(checkPassword('aaaaaaaaaaaaaa')); assert(checkPassword('123456789012')); assert(checkPassword('joaosilva-2026-x', { login: 'joaosilva@x.com' }));
  assert.strictEqual(checkPassword('uma-frase-longa-e-unica-42'), null);
  assert.strictEqual(csvCell('=HYPERLINK("http://x")'), `"'=HYPERLINK(""http://x"")"`); assert.strictEqual(csvCell('+1'), `"'+1"`); assert.strictEqual(csvCell('@a'), `"'@a"`); assert.strictEqual(csvCell('Ana'), '"Ana"');
});

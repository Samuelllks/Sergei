'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const serverFiles = walk(path.join(root, 'server')).filter(f => f.endsWith('.js'));
const publicFiles = walk(path.join(root, 'public'));

test('SQL: toda interpolação ${} em prepare/exec é construção revisada (sem entrada do usuário)', () => {
  // lista revisada manualmente: fragmentos constantes ou ternários sobre flags booleanas; valores sempre via "?"
  const allowed = [
    "${onlyActive ? 'WHERE active=1' : ''}", "${role ? 'WHERE role=?' : ''}", "${w.length ? 'WHERE ' + w.join(' AND ') : ''}",
    '${t.table}', '${col}', "${t.pk.map(k => k + '=?').join(' AND ')}", "${status ? 'AND status=?' : ''}",
    "${f.replace(/'/g, \"''\")}"
  ];
  const found = [];
  for (const f of serverFiles) for (const [i, line] of fs.readFileSync(f, 'utf8').split('\n').entries()) {
    if (!/\.(prepare|exec)\(/.test(line) || !line.includes('${')) continue;
    for (const m of line.matchAll(/\$\{[^}]*(?:\{[^}]*\}[^}]*)*\}/g)) if (!allowed.some(a => m[0] === a || line.includes(a))) found.push(`${path.relative(root, f)}:${i + 1} ${m[0]}`);
  }
  assert.deepStrictEqual(found, [], 'interpolação SQL não revisada');
  // nomes de tabela/coluna vêm de lista interna
  const m = fs.readFileSync(path.join(root, 'server/services/maintenance.js'), 'utf8');
  assert(!/req\.|body\.|query\./.test(m), 'maintenance não deve tocar entrada HTTP');
});

test('SQL: sem concatenação de string com + em chamadas prepare', () => {
  for (const f of serverFiles) for (const [i, l] of fs.readFileSync(f, 'utf8').split('\n').entries())
    assert(!/\.prepare\(\s*['"`][^'"`]*['"`]\s*\+/.test(l), `${f}:${i + 1}`);
});

test('sem eval/new Function/child_process/innerHTML/document.write no código', () => {
  for (const f of serverFiles) { const s = fs.readFileSync(f, 'utf8'); assert(!/\beval\(|new Function\(|require\(['"]child_process/.test(s), f); }
  for (const f of publicFiles.filter(f => f.endsWith('.js') || f.endsWith('.html'))) {
    const s = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
    assert(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(s), f);
    assert(!/localStorage|sessionStorage|indexedDB/.test(s), 'armazenamento local em ' + f);
  }
});

test('public/ não contém segredos, PIN, gabarito nem bancos', () => {
  const bad = /("correta"|"resolucao"|"gabarito"|nexus\.pin|BEGIN (RSA |EC )?PRIVATE KEY|NEXUS_KEK\s*=|keyring)/i;
  for (const f of publicFiles) {
    assert(!/\.(json|db|sqlite|env|pem|key|bak|zip)$/i.test(f), 'arquivo inesperado ' + f);
    const s = fs.readFileSync(f, 'utf8'); assert(!bad.test(s), 'padrão sensível em ' + f);
    assert(!/pin\s*[:=]\s*['"]admin['"]/i.test(s), 'PIN padrão em ' + f);
  }
});

test('servidor/CLI não contém senha/PIN/chave fixos', () => {
  for (const f of serverFiles) {
    const s = fs.readFileSync(f, 'utf8');
    assert(!/(password|senha|pin|secret)\s*[:=]\s*['"][^'"]{4,}['"]/i.test(s.replace(/\/\/.*$/gm, '')) || /test|rfc/i.test(f), 'segredo literal em ' + f);
  }
});

test('config de produção: validações recusam configuração insegura', () => {
  const config = require('../server/config.js');
  const base = { NEXUS_ENV: 'production' };
  const tries = [
    { ...base },
    { ...base, NEXUS_PUBLIC_ORIGIN: 'http://exemplo.com' },
    { ...base, NEXUS_PUBLIC_ORIGIN: 'https://exemplo.com' },
    { ...base, NEXUS_PUBLIC_ORIGIN: 'https://exemplo.com', NEXUS_TRUST_PROXY: '1' }
  ];
  let rejected = 0;
  for (const env of tries) { try { config.load(env); } catch { rejected++; } }
  assert(rejected >= 3, `esperava >=3 recusas, houve ${rejected}`);
});

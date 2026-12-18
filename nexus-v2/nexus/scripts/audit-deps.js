// Inventário de dependências. Honesto: `npm audit` exige rede/registry; aqui verificamos o que é verificável offline.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
let bad = 0;
const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies };
console.log('Dependências declaradas de terceiros:', Object.keys(deps).length);
if (Object.keys(deps).length) { bad++; console.log('  ->', Object.keys(deps).join(', '), '(rode `npm audit` com rede)'); }
if (fs.existsSync(path.join(root, 'node_modules'))) { bad++; console.log('AVISO: node_modules presente — não deveria existir.'); }
const [maj, min] = process.versions.node.split('.').map(Number);
console.log('Node', process.version, (maj > 22 || (maj === 22 && min >= 13)) ? 'OK (>=22.13)' : 'ABAIXO do mínimo'); if (!(maj > 22 || (maj === 22 && min >= 13))) bad++;
// imports de módulos não-nativos
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const ext = new Set();
for (const f of walk(path.join(root, 'server'))) if (f.endsWith('.js')) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)|from\s+['"]([^'"]+)['"]/g)) {
    const n = m[1] || m[2]; if (!n.startsWith('.') && !n.startsWith('node:') && !require('module').builtinModules.includes(n)) ext.add(n);
  }
}
console.log('Imports não-nativos no servidor:', ext.size ? [...ext].join(', ') : 'nenhum'); if (ext.size) bad++;
console.log('Limite: vulnerabilidades do próprio Node/OpenSSL dependem de manter o runtime atualizado (patches de segurança).');
process.exit(bad ? 1 : 0);

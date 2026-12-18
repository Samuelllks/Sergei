// utilitários para testar de verdade os códigos mostrados nas questões
const cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-run-'));
function runNode(code) {
  const f = path.join(tmp, 'x' + Math.random().toString(36).slice(2) + '.js');
  fs.writeFileSync(f, code);
  const r = cp.spawnSync('node', [f], { encoding: 'utf8', timeout: 10000 });
  if (r.status !== 0) throw new Error('node falhou: ' + r.stderr);
  return r.stdout;
}
function runCpp(code, std = 'c++17') {
  const id = Math.random().toString(36).slice(2), src = path.join(tmp, id + '.cpp'), exe = path.join(tmp, id);
  fs.writeFileSync(src, code);
  const c = cp.spawnSync('g++', ['-std=' + std, '-O0', '-Wall', '-o', exe, src], { encoding: 'utf8' });
  if (c.status !== 0) throw new Error('g++ falhou:\n' + c.stderr);
  const r = cp.spawnSync(exe, [], { encoding: 'utf8', timeout: 10000 });
  return r.stdout;
}
module.exports = { runNode, runCpp, tmp };

// executa uma página HTML no Chromium e devolve as linhas de console.log + árvore de acessibilidade
function runBrowser(html, wantAria = false) {
  const id = Math.random().toString(36).slice(2);
  const f = path.join(tmp, id + '.html'), s = path.join(tmp, id + '.runner.js');
  fs.writeFileSync(f, html);
  fs.writeFileSync(s, `
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const logs = [];
  p.on('console', m => logs.push(m.text())); p.on('pageerror', e => logs.push('ERRO: ' + e.message));
  await p.goto('file://${f}');
  const aria = ${wantAria} ? await p.locator('body').ariaSnapshot() : '';
  console.log(JSON.stringify({ logs, aria })); await b.close();
})();`);
  const r = cp.spawnSync('node', [s], { encoding: 'utf8', timeout: 60000, env: Object.assign({}, process.env, { NODE_PATH: '/opt/npm-tools/node_modules' }) });
  if (r.status !== 0) throw new Error('browser falhou: ' + r.stderr);
  return JSON.parse(r.stdout);
}
module.exports.runBrowser = runBrowser;

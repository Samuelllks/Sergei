'use strict';
// E2E em Chromium real (Playwright). Uso: NODE_PATH=/opt/npm-tools/node_modules node test-e2e/run.js
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const { setup, readSeed } = require('../test/helpers');
const totp = require('../server/crypto/totp');
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-shots-'));
const KEYSET = new Set(['correta', 'resolucao', 'explicacao', 'formulas', 'referencias', 'gabarito', 'escolhida', 'situacao', 'chave']);
const keysOf = (o, acc = new Set()) => { if (Array.isArray(o)) o.forEach(x => keysOf(x, acc)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { acc.add(k); keysOf(v, acc); } return acc; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = []; const ok = (n) => { results.push(n); console.log('  ✔', n); };

(async () => {
  const env = await setup({ limitScale: 100 }, { seed: true }); env.clock.t = Date.now(); env.ctx.now = () => Date.now();
  // relógio real para o E2E
  const realEnv = env; const base = env.base;
  const browser = await chromium.launch();
  const problems = [];
  global.__pages = []; const watch = (page, tag) => { global.__pages.push(page); page.on('console', m => { if (m.type() === 'error') problems.push(`[${tag}] console: ${m.text()}`); }); page.on('pageerror', e => problems.push(`[${tag}] pageerror: ${e.message}`));
    page.on('response', r => { if (r.status() >= 500) problems.push(`[${tag}] HTTP ${r.status()} ${r.url()}`); }); };
  const sa = await env.mkUser('superadmin', 'chefe@nexus.test', 'Chefe da Prova', undefined);
  // senha temporária (fluxo real): recria com senha gerada
  const gen = await env.ctx.accounts.createUser({ role: 'superadmin', nome: 'Chefe Real', login: 'chefe.real@nexus.test' }, { id: 'cli', role: 'superadmin' });
  async function codigoNovo(secret, last) { for (;;) { const st = totp.step(Date.now()); if (st > last.v) { last.v = st; return totp.hotp(totp.unbase32(secret), st); } await sleep(1000); } }
  const last = { v: 0 };

  // ─────────── Administrador ───────────
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }); const A = await adminCtx.newPage(); watch(A, 'admin');
  const csp = []; await A.exposeFunction('__csp', v => csp.push(v)); await A.addInitScript(() => document.addEventListener('securitypolicyviolation', e => window.__csp(e.violatedDirective + ' ' + e.blockedURI)));
  await A.goto(base + '/'); await A.waitForSelector('#login'); await A.screenshot({ path: path.join(SHOTS, '01-login.png') });
  assert.strictEqual(await A.evaluate(() => document.cookie), '', 'cookie de sessão HttpOnly não é legível por JS');
  await A.fill('#login', 'chefe.real@nexus.test'); await A.fill('#senha', 'senha-errada-123'); await A.click('button[type=submit]'); await A.waitForSelector('.erro:not(:empty)'); ok('login inválido mostra erro genérico');
  await A.fill('#senha', gen.tempPassword); await A.click('button[type=submit]'); await A.waitForSelector('#nova'); ok('senha temporária força a troca');
  const NOVA = 'frase-longa-do-comando-2026!'; await A.fill('#atual', gen.tempPassword); await A.fill('#nova', NOVA); await A.fill('#nova2', NOVA); await A.click('button[type=submit]');
  await A.waitForSelector('.cod-box'); const secret = (await A.locator('.cod-box, span.cod-box').first().textContent()).replace(/\s/g, ''); const sec = (await A.locator('li span.cod-box').first().textContent()).replace(/\s/g, '');
  assert(/^[A-Z2-7]{32}$/.test(sec), 'segredo TOTP exibido'); await A.screenshot({ path: path.join(SHOTS, '02-mfa-enroll.png') });
  await A.fill('#cod', await codigoNovo(sec, last)); await A.click('form button[type=submit]'); await A.waitForSelector('pre.cod-box'); const rec = (await A.locator('pre.cod-box').textContent()).trim().split('\n'); assert.strictEqual(rec.length, 10); ok('MFA obrigatório cadastrado e 10 códigos de recuperação exibidos');
  await A.click('text=Guardei os códigos'); await A.waitForSelector('role=tab[name="Configuração"]'); ok('painel administrativo liberado somente após MFA');

  // configurar prova pela UI
  await A.click('role=tab[name="Configuração"]'); await A.waitForSelector('text=Prova fechada'); await A.check('text=Prova aberta (candidatos podem iniciar)'); await A.click('text=Salvar configuração'); await A.waitForSelector('text=Configuração salva.'); await A.waitForSelector('text=Prova ABERTA para candidatos'); ok('administrador abre a prova (padrão era fechada)');
  await A.screenshot({ path: path.join(SHOTS, '03-admin-config.png'), fullPage: true });
  // criar candidato com nome malicioso (XSS)
  const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>Fulano';
  await A.click('role=tab[name="Usuários"]'); await A.fill('#nu-nome', XSS); await A.fill('#nu-login', 'cand.xss@exemplo.com'); await A.click('form >> text=Criar'); await A.waitForSelector('pre.cod-box');
  const temp = (await A.locator('pre.cod-box').textContent()).trim(); assert.strictEqual(temp.length, 20); await A.click('.modal-caixa >> text=Fechar'); ok('candidato criado com senha temporária aleatória (exibida uma vez)');
  assert.strictEqual(await A.evaluate(() => window.__xss), undefined, 'XSS na lista de usuários'); assert((await A.locator('td', { hasText: '<img src=x' }).count()) >= 1, 'nome malicioso aparece como TEXTO'); ok('XSS por nome de candidato neutralizado no painel');

  // ─────────── Candidato ───────────
  const cCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const C = await cCtx.newPage(); watch(C, 'cand');
  const net = []; C.on('response', async r => { if (r.url().includes('/api/') && (r.headers()['content-type'] || '').includes('json')) { try { net.push({ url: r.url(), body: await r.json() }); } catch { /* */ } } });
  await C.addInitScript(() => document.addEventListener('securitypolicyviolation', e => console.error('CSP ' + e.violatedDirective + ' ' + e.blockedURI)));
  await C.goto(base + '/'); await C.fill('#login', 'cand.xss@exemplo.com'); await C.fill('#senha', temp); await C.click('button[type=submit]'); await C.waitForSelector('#nova');
  const CP = 'minha-senha-de-candidato-77'; await C.fill('#atual', temp); await C.fill('#nova', CP); await C.fill('#nova2', CP); await C.click('button[type=submit]'); await C.waitForSelector('text=Iniciar prova'); ok('candidato troca a senha e vê a prova');
  assert.strictEqual(await C.evaluate(() => window.__xss), undefined); assert((await C.locator('text=Fulano').count()) >= 1); await C.screenshot({ path: path.join(SHOTS, '04-candidato-inicio.png') });
  await C.click('text=Iniciar prova'); await C.waitForSelector('.timer'); await C.waitForSelector('.alts input'); ok('prova iniciada; cronômetro visível');
  await C.screenshot({ path: path.join(SHOTS, '05-prova.png') });
  const t1 = await C.locator('.timer').textContent(); assert(/^\d+:\d\d:\d\d$|^\d\d:\d\d$/.test(t1), t1);
  const seed = Object.fromEntries(readSeed().map(q => [q.id, q]));
  for (let i = 0; i < 4; i++) { await C.locator('.alts label').nth(i % 5).click(); await C.keyboard.press('ArrowRight'); } await C.waitForSelector('text=4/35 respondidas'); ok('respostas salvas pelo servidor (contador 4/35)');
  // atalho de teclado + marcar + limpar
  await C.keyboard.press('c'); await C.check('text=Marcar para revisar'); await sleep(300);
  // reload: estado restaurado do SERVIDOR (nada em localStorage)
  await C.reload(); await C.waitForSelector('text=Continuar prova'); await C.click('text=Continuar prova'); await C.waitForSelector('.timer'); await C.waitForSelector('text=/\\d+\\/35 respondidas/'); ok('recarregar a página retoma a prova a partir do servidor');
  const nResp = parseInt((await C.locator('.topo-info .mut').first().textContent()).split('/')[0], 10); assert(nResp >= 4);
  // figura + zoom
  const comFig = await (async () => { for (let i = 0; i < 35; i++) { if (await C.locator('figure.fig img').count()) return i; await C.keyboard.press('ArrowRight'); await sleep(40); } return -1; })(); assert(comFig >= 0, 'achou questão com figura');
  await C.waitForFunction(() => { const i = document.querySelector('figure.fig img'); return i && i.complete && i.naturalWidth > 0; }); await C.click('figure.fig button'); await C.waitForSelector('#zoom:not([hidden])'); await C.screenshot({ path: path.join(SHOTS, '06-zoom.png') }); await C.keyboard.press('Escape'); ok('figura (SVG servido por rota autenticada) carrega e amplia');
  // eventos de fiscalização
  await C.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(500);
  // INSPEÇÃO "como candidato": rede, armazenamento, DOM, código-fonte
  const stor = await C.evaluate(() => ({ ls: Object.keys(localStorage), ss: Object.keys(sessionStorage), ck: document.cookie, idb: (indexedDB.databases ? 1 : 0) })); assert.deepStrictEqual([stor.ls, stor.ss, stor.ck], [[], [], ''], 'nada no localStorage/sessionStorage/cookies legíveis');
  const bad = net.filter(n => [...keysOf(n.body)].some(k => KEYSET.has(k))); assert.strictEqual(bad.length, 0, 'resposta de API com campo de gabarito: ' + JSON.stringify(bad.map(b => b.url))); ok(`${net.length} respostas de API inspecionadas durante a prova: nenhuma contém gabarito/resolução`);
  const html = await C.content(); const fontes = await Promise.all(['/js/main.js', '/js/candidate.js', '/js/staff.js', '/js/api.js', '/js/dom.js', '/js/auth.js', '/css/style.css', '/'].map(p => C.evaluate(u => fetch(u).then(r => r.text()), p)));
  for (const f of [html, ...fontes]) for (const q of Object.values(seed)) { const alt = q.alternativas.find(a => a.id === q.correta).texto; assert(!f.includes(q.explicacao.slice(0, 40)) && !(Array.isArray(q.resolucao) ? q.resolucao[0] : q.resolucao).includes('\u0000') && (alt.length < 15 || !f.includes(alt))); }
  const rotas = await Promise.all(['/data/questoes.json', '/data/questoes.js', '/authoring/seed/questoes.seed.json', '/package.json', '/server/config.js', '/api/admin/bank', '/api/admin/config'].map(p => C.evaluate(u => fetch(u).then(r => r.status), p))); assert(rotas.every(s => [403, 404].includes(s)), 'rotas internas: ' + rotas); ok('código-fonte, fontes e rotas internas não expõem gabarito nem dados administrativos');
  const adminTry = await C.evaluate(() => fetch('/api/admin/users').then(r => r.status)); assert.strictEqual(adminTry, 403); ok('candidato não alcança a API administrativa (403)');
  const forged = await C.evaluate(() => fetch('/api/exam/status', { method: 'GET', headers: { Cookie: 'nexus_sid=forjado' } }).then(r => r.status)); assert.strictEqual(forged, 200 /* cookie real da sessão segue valendo; o forjado é ignorado pelo navegador */);
  // encerrar
  for (let i = 0; i < 35; i++) { const sel = await C.locator('.alts input:checked').count(); if (!sel) await C.locator('.alts label').first().click(); await C.keyboard.press('ArrowRight'); } 
  await C.click('text=Encerrar prova'); await C.click('.modal-caixa >> text=Encerrar agora'); await C.waitForSelector('text=Prova encerrada'); await C.waitForSelector('text=ainda não foram liberados'); ok('correção/gabarito NÃO aparecem após encerrar (aguardando liberação do administrador)');
  await C.screenshot({ path: path.join(SHOTS, '07-aguardando.png') });
  const aposFim = net.filter(n => [...keysOf(n.body)].some(k => KEYSET.has(k))); assert.strictEqual(aposFim.length, 0);

  // ─────────── Administrador libera com step-up ───────────
  await A.click('role=tab[name="Resultados"]'); await A.waitForSelector('text=encerrada'); assert.strictEqual(await A.evaluate(() => window.__xss), undefined); assert((await A.locator('td', { hasText: '<img src=x' }).count()) >= 1);
  await A.click('button:has-text("Liberar") >> nth=0'); await A.waitForSelector('#su-pw'); await A.screenshot({ path: path.join(SHOTS, '08-stepup.png') });
  await A.fill('#su-pw', NOVA); await A.fill('#su-cod', await codigoNovo(sec, last)); await A.click('.modal-caixa button[type=submit]'); await A.waitForSelector('text=liberada'); ok('liberar gabarito exige confirmação de identidade (senha + TOTP) e funciona');
  await A.click('button:has-text("Ver") >> nth=0'); await A.waitForSelector('text=Correção comentada, article.card.rev', { timeout: 5000 }).catch(() => {}); await A.waitForSelector('article.card.rev'); await A.screenshot({ path: path.join(SHOTS, '09-admin-detalhe.png') }); ok('administrador vê a correção completa da tentativa');

  // ─────────── Candidato vê a correção liberada ───────────
  await C.click('text=Voltar ao início'); await C.waitForSelector('text=Minhas provas'); await C.click('text=Abrir'); await C.waitForSelector('text=Correção comentada'); await C.waitForSelector('text=gabarito'); await C.screenshot({ path: path.join(SHOTS, '10-resultado.png') }); ok('após a liberação o candidato recebe nota, gabarito, resolução e explicação');
  const nota = await C.locator('.nota').textContent(); assert(/^\d+\/35$/.test(nota), nota);

  // ─────────── Segurança de sessão no navegador ───────────
  await C.click('text=Sair'); await C.waitForSelector('#login'); const pos = await C.evaluate(() => fetch('/api/exam/status').then(r => r.status)); assert.strictEqual(pos, 401); await C.goBack().catch(() => {}); ok('logout invalida a sessão no servidor');
  assert.deepStrictEqual(csp, [], 'violações de CSP (admin): ' + csp.join('|'));
  const real = problems.filter(p => !/401|403|409|404|Failed to load resource/.test(p)); assert.deepStrictEqual(real, [], 'erros de console/página: ' + real.join('\n'));
  ok('nenhuma violação de CSP / Trusted Types e nenhum erro de JavaScript nos fluxos');
  await browser.close(); await env.close();
  console.log(`\nE2E OK — ${results.length} verificações. Capturas em ${SHOTS}`);
})().catch(async e => { console.error('\nE2E FALHOU:', e && e.stack || e); for (const [i, pg] of (global.__pages || []).entries()) { try { await pg.screenshot({ path: path.join(SHOTS, 'falha-' + i + '.png') }); console.error('URL', pg.url(), (await pg.locator('#app').innerText()).slice(0, 400)); } catch { /* */ } } process.exit(1); });

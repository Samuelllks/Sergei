const assert = require('assert');
const L = require('./lib');
const { svg, ln, ci, tx, arrow, rc } = L;
const { runNode, runBrowser } = require('./run');

const REF_FLAN = 'FLANAGAN, D. JavaScript: The Definitive Guide. O\'Reilly Media.';
const REF_MDN = 'MDN Web Docs — JavaScript Guide: Closures; Using Promises; Event loop. developer.mozilla.org.';
const REF_ECMA = 'ECMA-262 — ECMAScript Language Specification (Job Queue, PromiseCapability, Promise.any/allSettled).';
const REF_DOM = 'WHATWG DOM Standard — Event dispatch (capture, target, bubble). dom.spec.whatwg.org.';
const REF_CORMEN = 'CORMEN, T. H. et al. Algoritmos: Teoria e Prática. Rio de Janeiro: Elsevier (árvores binárias e recursão).';

const Q = [];

// ------------------------------------------------------------------ JS-01 closures (intermediária)
{
  const codigo =
`function criarContador() {
  let c = 0;
  return {
    inc: () => ++c,
    get: () => c,
  };
}

const a = criarContador();
const b = criarContador();
a.inc();
a.inc();
b.inc();

const f = a.inc;
f();

console.log(a.get(), b.get());`;
  const out = runNode(codigo).trim();
  assert.strictEqual(out, '3 1');
  Q.push({
    id: 'JS-01', disciplina: 'JavaScript', assunto: 'Closures — escopo léxico e estado privado',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'Observe o código JavaScript abaixo. O que é impresso no console?',
    codigo: { linguagem: 'javascript', texto: codigo },
    correta: '3 1',
    erradas: ['2 1', '4 1', '3 3', 'undefined 1'],
    resolucao: [
      'Cada chamada de criarContador() cria um novo ambiente léxico com sua própria variável c; a e b têm contadores independentes.',
      'a.inc() duas vezes: c de a vale 2. b.inc(): c de b vale 1.',
      'const f = a.inc copia apenas a referência da arrow function. Como inc não usa this — usa a variável c capturada pela closure — o contexto de chamada é irrelevante.',
      'f() incrementa o mesmo c de a: passa a valer 3.',
      'a.get() = 3 e b.get() = 1, portanto a saída é “3 1”.'
    ],
    formulas: ['Closure = função + ambiente léxico em que foi criada'],
    explicacao: 'A alternativa “2 1” ignora a chamada f(); “3 3” supõe que a e b compartilham c; “undefined 1” supõe que, ao extrair o método, ele perde o contexto (isso aconteceria se inc dependesse de this, mas aqui o estado vem da closure).',
    referencias: [REF_MDN, REF_FLAN + ' (cap. Funções).']
  });
}

// ------------------------------------------------------------------ JS-02 event loop (difícil)
{
  const codigo =
`console.log('A');

setTimeout(() => console.log('B'), 0);

Promise.resolve()
  .then(() => console.log('C'))
  .then(() => console.log('D'));

queueMicrotask(() => console.log('E'));

(async () => {
  console.log('F');
  await null;
  console.log('G');
})();

console.log('H');`;
  const out = runNode(codigo).trim().split('\n').join(' ');
  assert.strictEqual(out, 'A F H C E G D B');
  Q.push({
    id: 'JS-02', disciplina: 'JavaScript', assunto: 'Event Loop — pilha, fila de microtarefas e macrotarefas',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'Assuma a execução do script abaixo em Node.js ou em um navegador moderno. A ordem exata em que as letras aparecem no console é:',
    codigo: { linguagem: 'javascript', texto: codigo },
    correta: 'A F H C E G D B',
    erradas: ['A F H B C D E G', 'A B C D E F G H', 'A F H C D E G B', 'A F C E G H D B'],
    resolucao: [
      'Fase síncrona (pilha de chamadas): imprime A; agenda o timeout (macrotarefa); registra .then de C (microtarefa); registra E (microtarefa); entra na async: imprime F e, ao encontrar await null, agenda a continuação G (microtarefa); imprime H.',
      'Até aqui: A F H. Fila de microtarefas, em ordem de enfileiramento: [C, E, G].',
      'Com a pilha vazia, o loop esvazia todas as microtarefas antes de qualquer macrotarefa: executa C (que enfileira D no final da fila), depois E, depois G, depois D.',
      'Só então a fila de macrotarefas é processada: B.',
      'Ordem final: A F H C E G D B.'
    ],
    formulas: ['Ordem: código síncrono → todas as microtarefas (inclusive as novas) → próxima macrotarefa'],
    explicacao: 'O ponto-chave é que D, encadeado por um segundo .then, só é enfileirado depois que C termina; por isso entra depois de E e G (que já estavam na fila), mas ainda antes de B. Quem coloca B antes das microtarefas confunde setTimeout(…, 0) com execução imediata.',
    referencias: [REF_MDN, REF_ECMA]
  });
}

// ------------------------------------------------------------------ JS-03 combinadores de Promise (difícil)
{
  const codigo =
`const esperar = (ms, valor, falha = false) =>
  new Promise((ok, erro) =>
    setTimeout(() => (falha ? erro(new Error(valor)) : ok(valor)), ms));

async function main() {
  const r = await Promise.allSettled([
    esperar(30, 'a'),
    esperar(10, 'b', true),
    esperar(20, 'c'),
  ]);
  console.log(r.map(x => x.status === 'fulfilled' ? x.value : 'X').join(''));

  try {
    console.log(await Promise.race([esperar(30, 'x'), esperar(10, 'y', true)]));
  } catch (e) {
    console.log('E:' + e.message);
  }

  console.log(await Promise.any([esperar(10, 'p', true), esperar(20, 'q')]));
}
main();`;
  const out = runNode(codigo).trim().split('\n').join(' | ');
  assert.strictEqual(out, 'aXc | E:y | q');
  Q.push({
    id: 'JS-03', disciplina: 'JavaScript', assunto: 'Promises e async/await — allSettled, race e any',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'O que o código abaixo imprime, linha a linha?',
    codigo: { linguagem: 'javascript', texto: codigo },
    correta: 'aXc / E:y / q',
    erradas: ['abc / y / p', 'aXc / y / q', 'aXc / E:y / p', 'Erro não tratado (UnhandledPromiseRejection) antes de qualquer impressão'],
    resolucao: [
      'Promise.allSettled nunca rejeita: espera todas as promessas e devolve, na ORDEM DO ARRAY (não na ordem de conclusão), os resultados: a (fulfilled), b (rejected), c (fulfilled). O map produz “a”, “X”, “c” → linha 1: aXc.',
      'Promise.race assume o estado da primeira promessa a se resolver OU rejeitar. A de 10 ms (y) rejeita antes da de 30 ms, portanto a race rejeita com Error("y"); o try/catch imprime “E:y”.',
      'Promise.any assume a primeira promessa CUMPRIDA, ignorando rejeições (só rejeitaria com AggregateError se todas falhassem). A de 10 ms rejeita e é ignorada; a de 20 ms cumpre com “q”.',
      'Saída: aXc, E:y, q.'
    ],
    formulas: ['all: rejeita na 1ª rejeição', 'allSettled: nunca rejeita', 'race: 1ª a concluir (qualquer estado)', 'any: 1ª a cumprir'],
    explicacao: 'As alternativas erradas trocam a semântica dos combinadores: tratar race como any (“y” sem erro, ou “p”), esquecer que allSettled mantém a ordem do array, ou supor que a rejeição é “não tratada” — ela é capturada pelo await dentro do try/catch ou absorvida por allSettled/any.',
    referencias: [REF_MDN, REF_ECMA]
  });
}

// ------------------------------------------------------------------ JS-04 recursão em árvore binária (difícil)
{
  const codigo =
`const no = (v, esq = null, dir = null) => ({ v, esq, dir });

const raiz = no(8,
  no(3, no(1), no(6, no(4), no(7))),
  no(10, null, no(14, no(13), null))
);

function g(n, d = 0) {
  if (!n) return 0;
  if (!n.esq && !n.dir) return n.v * d;
  return g(n.esq, d + 1) + g(n.dir, d + 1);
}

console.log(g(raiz));`;
  const out = runNode(codigo).trim();
  assert.strictEqual(out, '74');
  const alt = (fn) => runNode(codigo.replace(/function g[\s\S]*?\n}\n/, fn + '\n')).trim();
  const v45 = alt('function g(n, d = 0) {\n  if (!n) return 0;\n  if (!n.esq || !n.dir) return n.v * d;\n  return g(n.esq, d + 1) + g(n.dir, d + 1);\n}');
  const v99 = alt('function g(n, d = 1) {\n  if (!n) return 0;\n  if (!n.esq && !n.dir) return n.v * d;\n  return g(n.esq, d + 1) + g(n.dir, d + 1);\n}');
  assert.strictEqual(v45, '45'); assert.strictEqual(v99, '99');

  // figura da árvore
  const pos = { 8: [300, 40], 3: [170, 110], 10: [440, 110], 1: [100, 180], 6: [240, 180], 14: [500, 180], 4: [190, 250], 7: [290, 250], 13: [450, 250] };
  const edges = [[8, 3], [8, 10], [3, 1], [3, 6], [10, 14], [6, 4], [6, 7], [14, 13]];
  const leaves = new Set([1, 4, 7, 13]);
  const depth = { 8: 0, 3: 1, 10: 1, 1: 2, 6: 2, 14: 2, 4: 3, 7: 3, 13: 3 };
  let b = '';
  for (const [p, c] of edges) b += ln(pos[p][0], pos[p][1], pos[c][0], pos[c][1], { sw: 1.8 });
  for (const k in pos) {
    const [x, y] = pos[k];
    b += ci(x, y, 19, { fill: leaves.has(+k) ? '#d9ead3' : '#fff', sw: 2 }) + tx(x, y + 5, k, { anchor: 'middle', fw: 'bold', fs: 14 });
  }
  b += tx(600, 45, 'nível 0', { fill: '#0b5394', fw: 'bold' }) + tx(600, 115, 'nível 1', { fill: '#0b5394', fw: 'bold' }) + tx(600, 185, 'nível 2', { fill: '#0b5394', fw: 'bold' }) + tx(600, 255, 'nível 3', { fill: '#0b5394', fw: 'bold' });
  b += tx(20, 290, 'Verde = nó sem filhos. Cada nó exibe apenas o campo v; as ligações ausentes são null.', { fs: 12, fill: '#444' });
  const fig = svg(700, 305, b, 'Árvore binária com raiz 8, filhos 3 e 10, e demais nós 1, 6, 14, 4, 7 e 13');

  Q.push({
    id: 'JS-04', disciplina: 'JavaScript', assunto: 'Recursividade e estruturas de dados — percurso em árvore binária',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'A estrutura criada pelo código é a árvore da figura. Qual valor a função recursiva g imprime?',
    imagem: { svg: fig, alt: 'Árvore binária: 8 → (3 → (1, 6 → (4, 7)), 10 → (nulo, 14 → (13, nulo)))', legenda: 'Figura — árvore binária construída por no(…). Nós verdes não têm filhos.' },
    codigo: { linguagem: 'javascript', texto: codigo },
    correta: '74',
    erradas: ['99', '45', '25', 'TypeError, por acessar propriedade de null'],
    resolucao: [
      'g devolve 0 para null e, para um nó sem filhos (folha), devolve v × profundidade d; nos demais nós soma os resultados dos filhos, com d + 1.',
      'Somente as folhas contribuem: 1 (nível 2), 4 (nível 3), 7 (nível 3) e 13 (nível 3).',
      '1·2 = 2; 4·3 = 12; 7·3 = 21; 13·3 = 39.',
      'Total: 2 + 12 + 21 + 39 = 74.',
      'O nó 10 tem esq = null, mas isso não gera erro: g(null) retorna 0 antes de qualquer acesso a propriedades. O nó 10 não é folha (tem dir), portanto não contribui diretamente.'
    ],
    formulas: ['g(folha) = v · profundidade', 'g(nó) = g(esq) + g(dir)'],
    explicacao: 'Alternativas típicas de erro: 99 = iniciar a profundidade em 1; 45 = tratar como folha qualquer nó com ao menos um filho ausente (somando 10·1 do nó 10); 25 = somar apenas os valores das folhas (1+4+7+13), ignorando a profundidade. TypeError não ocorre porque a verificação !n vem primeiro.',
    referencias: [REF_CORMEN, REF_FLAN]
  });
}

// ------------------------------------------------------------------ JS-05 DOM — propagação de eventos (muito difícil)
{
  const html =
`<ul id="lista">
  <li><button data-n="1">A</button></li>
  <li><button data-n="2">B</button></li>
</ul>
<script>
const log = [];
const ul = document.getElementById('lista');

ul.addEventListener('click', () => log.push('ul-captura'), true);
ul.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) log.push('ul-' + b.dataset.n);
});

document.querySelectorAll('button').forEach(b => {
  b.addEventListener('click', e => {
    log.push('btn-' + b.dataset.n);
    if (b.dataset.n === '2') e.stopPropagation();
  });
});

document.body.addEventListener('click', () => log.push('body'));

const [b1, b2] = ul.querySelectorAll('button');
b1.click();
b2.click();

const li = document.createElement('li');
li.innerHTML = '<button data-n="3">C</button>';
ul.appendChild(li);
li.firstChild.click();

console.log(log.join(' '));
</script>`;
  const r = runBrowser('<!doctype html><html><body>' + html + '</body></html>');
  assert.deepStrictEqual(r.logs, ['ul-captura btn-1 ul-1 body ul-captura btn-2 ul-captura ul-3 body']);
  Q.push({
    id: 'JS-05', disciplina: 'JavaScript', assunto: 'DOM — captura, propagação (bubbling), stopPropagation e delegação de eventos',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'O fragmento abaixo é executado em um documento HTML cujo <body> contém apenas esse trecho. Considerando o fluxo de eventos do DOM, o que será impresso no console?',
    codigo: { linguagem: 'html', texto: html },
    correta: 'ul-captura btn-1 ul-1 body ul-captura btn-2 ul-captura ul-3 body',
    erradas: [
      'btn-1 ul-1 body btn-2 ul-3 body',
      'ul-captura btn-1 ul-1 body ul-captura btn-2 ul-2 body ul-captura btn-3 ul-3 body',
      'ul-captura btn-1 ul-1 body ul-captura btn-2 ul-captura btn-3 ul-3 body',
      'ul-captura btn-1 ul-1 body ul-captura btn-2 ul-2 ul-captura ul-3 body'
    ],
    resolucao: [
      'O fluxo de um clique tem três fases: captura (de window até o pai do alvo), alvo e propagação ascendente (bubbling). Listeners registrados com a opção true na fase de captura rodam primeiro; os demais, no alvo e na subida.',
      'b1.click(): captura em ul → “ul-captura”; alvo: listener do botão 1 → “btn-1”; bubbling: listener delegado do ul → “ul-1”; depois o listener do body → “body”.',
      'b2.click(): “ul-captura” e “btn-2”. Esse listener chama e.stopPropagation(), que impede a propagação ascendente: nem “ul-2” nem “body” ocorrem.',
      'O botão 3 foi criado depois de o forEach registrar listeners, portanto não possui listener próprio (não aparece “btn-3”). Porém, o listener delegado do ul (que usa e.target.closest) atende botões criados dinamicamente: “ul-captura”, “ul-3” e depois “body”.',
      'Saída: ul-captura btn-1 ul-1 body ul-captura btn-2 ul-captura ul-3 body.'
    ],
    formulas: ['Ordem do fluxo: captura → alvo → bubbling', 'stopPropagation interrompe a propagação para os ancestrais'],
    explicacao: 'A questão combina três conceitos: (1) o listener com true roda na captura, antes de qualquer outro; (2) stopPropagation chamado no alvo impede apenas os listeners dos ancestrais na fase de bubbling — a captura já ocorreu; (3) delegação de eventos funciona para elementos inseridos depois, ao contrário de listeners ligados diretamente com forEach.',
    referencias: [REF_DOM, REF_MDN]
  });
}

module.exports = Q;

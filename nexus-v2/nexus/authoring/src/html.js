const assert = require('assert');
const { runBrowser } = require('./run');

const REF_WHATWG = 'WHATWG HTML Living Standard. html.spec.whatwg.org.';
const REF_WCAG = 'W3C. Web Content Accessibility Guidelines (WCAG) 2.2 — critérios 1.1.1, 1.3.1, 2.1.1, 3.1.1, 4.1.2.';
const REF_ARIA = 'W3C. WAI-ARIA 1.2 e HTML-AAM — mapeamento de elementos HTML para papéis (landmarks).';
const REF_MDN = 'MDN Web Docs — HTML: elementos, formulários e acessibilidade. developer.mozilla.org.';

const Q = [];

// ------------------------------------------------------------------ HTML-01 (intermediária) semântica e acessibilidade
{
  const codigo =
`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Loja NEXUS</title>
</head>
<body>
  <header>
    <h1>Loja NEXUS</h1>
    <nav aria-label="Principal">
      <ul>
        <li><a href="/">Início</a></li>
        <li><a href="/produtos">Produtos</a></li>
      </ul>
    </nav>
  </header>

  <main>
    <h3>Destaques da semana</h3>
    <img src="robo.jpg">
    <p>Kit de robótica com <strong>20% de desconto</strong>.</p>
    <div class="botao" onclick="comprar()">Comprar</div>
  </main>

  <footer><p>© 2026 NEXUS</p></footer>
</body>
</html>`;
  const r = runBrowser(codigo + '<script>' +
    'console.log(JSON.stringify({lang: document.documentElement.lang, title: document.title, charset: document.characterSet,' +
    'alt: document.querySelector("img").getAttribute("alt"), h: [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(h=>h.tagName),' +
    'divRole: document.querySelector(".botao").getAttribute("role"), divTab: document.querySelector(".botao").tabIndex}))</script>');
  const info = JSON.parse(r.logs.find(l => l.startsWith('{')));
  assert.strictEqual(info.lang, ''); assert.strictEqual(info.title, 'Loja NEXUS'); assert.strictEqual(info.alt, null);
  assert.deepStrictEqual(info.h, ['H1', 'H3']); assert.strictEqual(info.divTab, -1);
  Q.push({
    id: 'HTML-01', disciplina: 'HTML', assunto: 'Semântica, acessibilidade e organização do documento',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'Um revisor de acessibilidade analisou o documento abaixo e listou problemas reais de semântica/acessibilidade. Assinale a alternativa que contém SOMENTE problemas que de fato existem no código e que reúne TODOS os quatro problemas presentes.',
    codigo: { linguagem: 'html', texto: codigo },
    correta: 'Ausência do atributo lang em <html>; salto de <h1> para <h3>; <img> sem alternativa textual (alt); <div> com onclick usado como botão',
    erradas: [
      'Ausência do atributo lang em <html>; falta do elemento <title>; <img> sem alternativa textual (alt); <div> com onclick usado como botão',
      'Salto de <h1> para <h3>; <img> sem alternativa textual (alt); <div> com onclick usado como botão; <nav> não pode ser filho de <header>',
      'Ausência do atributo lang em <html>; salto de <h1> para <h3>; <img> sem alternativa textual (alt); ausência de <meta charset>',
      'Ausência do atributo lang em <html>; salto de <h1> para <h3>; <div> com onclick usado como botão; uso de <strong> em vez de <b> para destacar o desconto'
    ],
    resolucao: [
      'lang: <html> não declara o idioma. Leitores de tela dependem desse atributo para escolher a pronúncia (WCAG 3.1.1). Correção: <html lang="pt-BR">.',
      'Hierarquia de títulos: o documento vai de <h1> direto a <h3>, quebrando a estrutura de navegação por títulos (WCAG 1.3.1). Correção: usar <h2>.',
      'Imagem: <img src="robo.jpg"> não tem alt; sem ele, o leitor de tela costuma ler o nome do arquivo (WCAG 1.1.1). Correção: alt descritivo (ou alt="" se for decorativa).',
      'Botão: um <div> com onclick não recebe foco por teclado (tabIndex = −1 no teste), não é anunciado como botão e não responde a Enter/Espaço (WCAG 2.1.1 e 4.1.2). Correção: <button type="button">.',
      'Itens que NÃO são problemas: <title> existe (“Loja NEXUS”); <meta charset="utf-8"> existe; <nav> dentro de <header> é perfeitamente válido; <strong> é o elemento adequado para ênfase de importância.'
    ],
    formulas: [],
    explicacao: 'Cada alternativa errada substitui um problema real por uma afirmação falsa: o título e o charset estão presentes, nav pode ser descendente de header e strong é recomendado para ênfase semântica (b é apenas estilístico). O teste no navegador confirmou lang vazio, alt ausente, títulos H1→H3 e div fora da ordem de tabulação.',
    referencias: [REF_WCAG, REF_WHATWG, REF_MDN]
  });
}

// ------------------------------------------------------------------ HTML-02 (intermediária) formulários e rótulos
{
  const codigo =
`<form action="/cadastro" method="post">
  <label for="email">E-mail</label>
  <input type="email" id="e-mail" name="email" required>

  <p>Nível de acesso</p>
  <input type="radio" name="nivel" id="n1" value="1">
  <label for="n1">Básico</label>
  <input type="radio" name="nivel" id="n2" value="2">
  <label for="n2">Avançado</label>

  <button>Enviar</button>
</form>`;
  const r = runBrowser('<!doctype html><html lang="pt-BR"><body>' + codigo + '<script>' +
    'const f=document.forms[0]; const em=f.querySelector("input[type=email]");' +
    'console.log(JSON.stringify({labels: em.labels.length, btnType: f.querySelector("button").type,' +
    'grupo: f.elements["nivel"].length, vazioValido: em.checkValidity(), formatoInvalido: (em.value="abc", em.checkValidity()), n1labels: f.querySelector("#n1").labels.length}))</script></body></html>');
  const i = JSON.parse(r.logs[0]);
  assert.deepStrictEqual(i, { labels: 0, btnType: 'submit', grupo: 2, vazioValido: false, formatoInvalido: false, n1labels: 1 });
  Q.push({
    id: 'HTML-02', disciplina: 'HTML', assunto: 'Formulários — associação de rótulos, grupos de opções e validação nativa',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'Analise o formulário abaixo. Qual das afirmações sobre o seu comportamento em um navegador moderno é VERDADEIRA?',
    codigo: { linguagem: 'html', texto: codigo },
    correta: 'O rótulo “E-mail” não fica associado ao campo, pois for="email" não coincide com id="e-mail"; clicar no texto não leva o foco ao campo e o leitor de tela não anuncia o rótulo',
    erradas: [
      'Os dois botões de rádio não formam um grupo exclusivo, pois possuem ids diferentes',
      'O botão “Enviar” não envia o formulário, pois não declara type="submit"',
      'O atributo required só tem efeito se houver validação em JavaScript, e type="email" aceita qualquer texto',
      'O rótulo “E-mail” fica corretamente associado ao campo porque o atributo name do input é "email"'
    ],
    resolucao: [
      'A associação explícita label–controle usa o atributo for do <label>, que deve ser IGUAL ao id do controle. Aqui for="email", mas o input tem id="e-mail". Não existe controle com id “email”, então o rótulo fica órfão (no teste, input.labels.length = 0).',
      'O atributo name serve ao envio de dados e ao agrupamento de rádios; não participa da associação de rótulos.',
      'Os rádios formam grupo exclusivo pelo MESMO name (“nivel”), independentemente dos ids (no teste, o grupo tem 2 elementos).',
      '<button> sem type dentro de um formulário assume o tipo padrão submit.',
      'required e type="email" são validações nativas: campo vazio ou formato inválido (“abc”) tornam checkValidity() falso, sem JavaScript.'
    ],
    formulas: [],
    explicacao: 'Cada afirmação errada contraria uma regra padronizada do HTML: grupo de rádios por name, tipo padrão submit do botão e validação nativa de required/email. Observação de boas práticas (não pedida): o grupo de rádios deveria estar em <fieldset> com <legend> em vez de <p>, para anunciar “Nível de acesso” aos usuários de leitor de tela.',
    referencias: [REF_WHATWG + ' (seção de formulários).', REF_MDN, REF_WCAG]
  });
}

// ------------------------------------------------------------------ HTML-03 (difícil) landmarks
{
  const body =
`<body>
  <header>
    <h1>Portal NEXUS</h1>
  </header>

  <nav aria-label="Principal"><a href="/">Início</a></nav>

  <div role="search">
    <input type="search" aria-label="Buscar no portal">
  </div>

  <main>
    <article>
      <header><h2>Sensores ultrassônicos</h2></header>
      <section><p>Introdução.</p></section>
      <section aria-labelledby="t-res">
        <h3 id="t-res">Resultados</h3>
        <p>…</p>
      </section>
    </article>
  </main>

  <aside><h2>Links úteis</h2></aside>

  <form action="/news">
    <label>E-mail <input type="email"></label>
  </form>

  <footer><p>© 2026 NEXUS</p></footer>
</body>`;
  const r = runBrowser('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>t</title></head>' + body + '</html>', true);
  const roles = ['banner', 'navigation', 'search', 'main', 'region', 'complementary', 'contentinfo', 'form'];
  const found = roles.filter(ro => new RegExp('^\\s*- ' + ro + '\\b', 'm').test(r.aria));
  assert.deepStrictEqual(found, ['banner', 'navigation', 'search', 'main', 'region', 'complementary', 'contentinfo']);
  Q.push({
    id: 'HTML-03', disciplina: 'HTML', assunto: 'Acessibilidade — regiões (landmarks) expostas pela árvore de acessibilidade',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'Um usuário de leitor de tela lista as regiões de referência (landmarks) da página abaixo. Considerando o mapeamento padrão de HTML para papéis ARIA (HTML-AAM), quantas regiões DISTINTAS o leitor apresentará?',
    codigo: { linguagem: 'html', texto: body },
    correta: '7 (banner, navigation, search, main, region, complementary e contentinfo)',
    erradas: [
      '9 (as sete anteriores, mais o <header> dentro do <article> e o <section> sem nome)',
      '8 (as sete anteriores, mais o <form> sem nome acessível)',
      '5 (apenas banner, navigation, main, complementary e contentinfo)',
      '6 (as sete anteriores, exceto region, pois nenhum <section> é landmark)'
    ],
    resolucao: [
      '<header> filho direto de <body> → banner. <nav> → navigation (aqui nomeado “Principal”). role="search" → search. <main> → main. <aside> → complementary. <footer> filho direto de <body> → contentinfo.',
      '<section> só se torna região (role region) quando possui nome acessível. O primeiro <section> não tem nome → não é landmark. O segundo usa aria-labelledby apontando para “Resultados” → region.',
      '<header> dentro de <article> NÃO é banner (banner exige escopo de body); <article> tem papel article, que não é landmark.',
      '<form> só vira landmark (role form) se tiver nome acessível; sem aria-label/aria-labelledby/title, não conta. O <label> interno nomeia o campo de e-mail, não o formulário.',
      'Total: banner, navigation, search, main, region, complementary, contentinfo = 7. A árvore de acessibilidade do Chromium confirma essa lista.'
    ],
    formulas: [],
    explicacao: 'O erro comum é contar todo elemento “estrutural”. Na prática, header/footer só são landmarks no escopo do body, section e form exigem nome acessível, e article não é landmark. Fornecer nomes únicos para landmarks do mesmo tipo (por exemplo, dois <nav>) melhora a navegação.',
    referencias: [REF_ARIA, REF_WHATWG, REF_WCAG]
  });
}

module.exports = Q;

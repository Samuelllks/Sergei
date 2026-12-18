const assert = require('assert');
const L = require('./lib');
const { svg, ln, pl, pg, ci, path, tx, arrow, dot, rc } = L;

const REF_IEZZI = 'IEZZI, G. et al. Fundamentos de Matemática Elementar. São Paulo: Atual.';
const REF_STEWART = 'STEWART, J. Cálculo. São Paulo: Cengage Learning.';
const REF_LAY = 'LAY, D. C. Álgebra Linear e suas Aplicações. Rio de Janeiro: LTC.';
const REF_ROSS = 'ROSS, S. A First Course in Probability. Pearson.';
const REF_GS = 'GRINSTEAD, C. M.; SNELL, J. L. Introduction to Probability (cap. sobre cadeias de Markov absorventes). American Mathematical Society.';
const REF_BOLDRINI = 'BOLDRINI, J. L. et al. Álgebra Linear. São Paulo: Harbra.';
const REF_STEINBRUCH = 'STEINBRUCH, A.; WINTERLE, P. Geometria Analítica. São Paulo: Pearson.';

const Q = [];

// ------------------------------------------------------------------ MAT-01 (intermediária) De Moivre
{
  const O = [140, 200], u = 80;
  const P = (x, y) => [O[0] + u * x, O[1] - u * y];
  const s3 = Math.sqrt(3);
  const t1 = P(1, s3), t2 = P(1, -1);
  const arc = (r, a0, a1) => {
    const A = [O[0] + r * Math.cos(a0), O[1] - r * Math.sin(a0)], B = [O[0] + r * Math.cos(a1), O[1] - r * Math.sin(a1)];
    return path(`M ${A[0]} ${A[1]} A ${r} ${r} 0 0 ${a1 > a0 ? 0 : 1} ${B[0]} ${B[1]}`, { fill: 'none', sw: 1.5, stroke: '#555' });
  };
  let b = '';
  for (let k = -1; k <= 3; k++) b += ln(O[0] + k * u, 40, O[0] + k * u, 340, { stroke: '#e6e6e6', sw: 1 });
  for (let k = -2; k <= 2; k++) b += ln(20, O[1] - k * u, 400, O[1] - k * u, { stroke: '#e6e6e6', sw: 1 });
  b += arrow(20, O[1], 400, O[1]) + arrow(O[0], 350, O[0], 24);
  b += tx(396, O[1] + 20, 'Re', { anchor: 'end', fw: 'bold' }) + tx(O[0] + 10, 36, 'Im', { fw: 'bold' });
  b += arrow(O[0], O[1], t1[0], t1[1], { stroke: '#b03a2e', sw: 2.6 }) + arrow(O[0], O[1], t2[0], t2[1], { stroke: '#1e7e34', sw: 2.6 });
  b += arc(36, 0, Math.PI / 3) + arc(44, 0, -Math.PI / 4);
  b += tx(t1[0] + 8, t1[1] - 4, 'z₁', { fw: 'bold', fs: 16, fill: '#b03a2e' });
  b += tx(t2[0] + 8, t2[1] + 14, 'z₂', { fw: 'bold', fs: 16, fill: '#1e7e34' });
  b += tx(O[0] + 52, O[1] - 38, 'θ₁ = 60°', { fill: '#b03a2e', fw: 'bold' });
  b += tx(O[0] + 56, O[1] + 28, 'θ₂ = −45°', { fill: '#1e7e34', fw: 'bold' });
  b += tx(O[0] - 112, O[1] - 76, '|z₁| = 2', { fill: '#b03a2e', fw: 'bold', fs: 14 });
  b += tx(O[0] - 112, O[1] + 78, '|z₂| = √2', { fill: '#1e7e34', fw: 'bold', fs: 14 });
  b += tx(O[0] - 12, O[1] + 16, 'O', { anchor: 'end' });
  const fig = svg(420, 370, b, 'Plano de Argand com z1 de módulo 2 e argumento 60 graus e z2 de módulo raiz de 2 e argumento menos 45 graus');

  // verificação numérica
  const w = [2 / Math.SQRT2, (60 + 45) * Math.PI / 180];
  const mod = Math.pow(w[0], 12), arg = w[1] * 12;
  const re = mod * Math.cos(arg), im = mod * Math.sin(arg);
  assert(Math.abs(re + 64) < 1e-6 && Math.abs(im) < 1e-6, 'MAT-01');

  Q.push({
    id: 'MAT-01', disciplina: 'Matemática', assunto: 'Números complexos — forma trigonométrica e fórmula de De Moivre',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'Os números complexos z₁ e z₂ estão representados no plano de Argand da figura; as únicas informações sobre eles são o módulo e o argumento indicados. Considere w = z₁ / z₂. Utilizando a fórmula de De Moivre, o valor de w¹² é:',
    imagem: { svg: fig, alt: 'Plano de Argand com os vetores z1 e z2, com módulos e argumentos indicados', legenda: 'Figura — z₁ e z₂ no plano de Argand (módulo e argumento indicados).' },
    formula: 'zⁿ = |z|ⁿ · [cos(nθ) + i·sen(nθ)]     z₁/z₂ = (|z₁|/|z₂|) · [cos(θ₁ − θ₂) + i·sen(θ₁ − θ₂)]',
    correta: '−64',
    erradas: ['64', '64i', '−4096', '−64i'],
    resolucao: [
      'Lendo a figura: z₁ = 2·(cos 60° + i·sen 60°) e z₂ = √2·(cos(−45°) + i·sen(−45°)).',
      'Quociente: |w| = 2/√2 = √2 e arg(w) = 60° − (−45°) = 105°.',
      'De Moivre: w¹² tem módulo (√2)¹² = 2⁶ = 64 e argumento 12·105° = 1260°.',
      'Redução à 1ª volta: 1260° − 3·360° = 180°.',
      'w¹² = 64·(cos 180° + i·sen 180°) = −64.'
    ],
    formulas: ['zⁿ = rⁿ·[cos(nθ) + i·sen(nθ)]', 'z₁/z₂ = (r₁/r₂)·cis(θ₁ − θ₂)'],
    explicacao: 'Na forma trigonométrica, a divisão de complexos divide os módulos e subtrai os argumentos; a potenciação eleva o módulo à n-ésima potência e multiplica o argumento por n. O resultado é real e negativo porque o argumento final, reduzido ao intervalo [0°, 360°), é 180°. Erro típico: subtrair os módulos ou usar |w| = 2 (esquecendo de dividir por √2), o que leva a 4096.',
    referencias: [REF_IEZZI + ' (vol. 6 — Complexos, Polinômios e Equações).']
  });
}

// ------------------------------------------------------------------ MAT-02 (difícil) Potência de matriz
{
  const mul = (X, Y) => X.map((r, i) => Y[0].map((_, j) => r.reduce((s, _, k) => s + X[i][k] * Y[k][j], 0)));
  let A = [[4, -2], [1, 1]], R = [[1, 0], [0, 1]];
  for (let i = 0; i < 6; i++) R = mul(R, A);
  assert.deepStrictEqual(R, [[1394, -1330], [665, -601]], 'MAT-02');
  // Cayley–Hamilton: A^n = (3^n − 2^n)·A + (3·2^n − 2·3^n)·I
  const p = 3 ** 6 - 2 ** 6, q = 3 * 2 ** 6 - 2 * 3 ** 6;
  assert.strictEqual(p * 4 + q, 1394);
  Q.push({
    id: 'MAT-02', disciplina: 'Matemática', assunto: 'Álgebra linear — potência de matriz (Cayley–Hamilton / diagonalização)',
    nivel: 'dificil', origem: 'autoral (estilo ITA/IME)',
    enunciado: 'Seja A a matriz real 2×2 dada abaixo. Calcule o elemento da primeira linha e primeira coluna da matriz A⁶, isto é, a₁₁ de A⁶.',
    formula: 'A = [ 4  −2 ]\n    [ 1   1 ]',
    correta: '1394',
    erradas: ['793', '1330', '4096', '665'],
    resolucao: [
      'Polinômio característico: λ² − tr(A)·λ + det(A) = λ² − 5λ + 6, com autovalores 2 e 3.',
      'Cayley–Hamilton: como A² = 5A − 6I, vale Aⁿ = pₙ·A + qₙ·I, onde pₙ e qₙ são determinados por λⁿ = pₙ·λ + qₙ para λ = 2 e λ = 3.',
      'Resolvendo: pₙ = 3ⁿ − 2ⁿ e qₙ = 3·2ⁿ − 2·3ⁿ.',
      'Para n = 6: p = 729 − 64 = 665 e q = 192 − 1458 = −1266.',
      'a₁₁ = 665·4 + (−1266) = 2660 − 1266 = 1394.',
      'Conferência: A⁶ = [[1394, −1330], [665, −601]]; traço = 793 = 3⁶ + 2⁶.'
    ],
    formulas: ['p(λ) = det(A − λI)', 'Aⁿ = pₙ·A + qₙ·I (pelo Teorema de Cayley–Hamilton)', 'tr(Aⁿ) = λ₁ⁿ + λ₂ⁿ'],
    explicacao: 'Elevar a matriz elemento a elemento (4⁶ = 4096) é um erro conceitual: a potência de matriz é produto matricial repetido. O valor 793 é o traço de A⁶ (soma das potências dos autovalores), não o elemento a₁₁. Já 665 é o elemento a₂₁ e 1330 é o módulo de a₁₂.',
    referencias: [REF_LAY, REF_BOLDRINI]
  });
}

// ------------------------------------------------------------------ MAT-03 (difícil) Volume por discos/arruelas a partir do gráfico
{
  const X0 = 150, Y0 = 330, u = 62;
  const mx = x => X0 + u * x, my = y => Y0 - u * y;
  let b = '';
  for (let k = -2; k <= 3; k++) b += ln(mx(k), my(0), mx(k), my(5), { stroke: '#ececec', sw: 1 });
  for (let k = 1; k <= 5; k++) b += ln(mx(-2), my(k), mx(3), my(k), { stroke: '#ececec', sw: 1 });
  // região sombreada
  const pts = [];
  for (let x = -1; x <= 2.0001; x += 0.05) pts.push([mx(x), my(x + 2)]);
  for (let x = 2; x >= -1.0001; x -= 0.05) pts.push([mx(x), my(x * x)]);
  b += pg(pts, { fill: '#9fc5e8', stroke: 'none', op: '0.55' });
  b += arrow(mx(-2.1), my(0), mx(3.2), my(0)) + arrow(mx(0), my(-0.2), mx(0), my(5.3));
  for (let k = -2; k <= 3; k++) if (k !== 0) b += ln(mx(k), my(0) - 4, mx(k), my(0) + 4, { sw: 1.4 }) + tx(mx(k), my(0) + 18, String(k), { anchor: 'middle' });
  for (let k = 1; k <= 5; k++) b += ln(mx(0) - 4, my(k), mx(0) + 4, my(k), { sw: 1.4 }) + tx(mx(0) - 10, my(k) + 4, String(k), { anchor: 'end' });
  b += tx(mx(3.2), my(0) + 18, 'x', { fw: 'bold', fs: 15 }) + tx(mx(0) + 8, my(5.3) + 6, 'y', { fw: 'bold', fs: 15 });
  // curvas
  const par = []; for (let x = -1.75; x <= 2.3; x += 0.05) par.push([mx(x), my(x * x)]);
  b += pl(par, { stroke: '#b03a2e', sw: 2.6 });
  b += ln(mx(-1.5), my(0.5), mx(2.6), my(4.6), { stroke: '#1e7e34', sw: 2.6 });
  b += dot(mx(-1), my(1)) + dot(mx(2), my(4)) + dot(mx(0), my(0));
  b += tx(mx(-1) - 8, my(1) - 8, '(−1, 1)', { anchor: 'end', fw: 'bold' });
  b += tx(mx(2) + 8, my(4) + 18, '(2, 4)', { fw: 'bold' });
  b += tx(mx(0), my(0) + 40, 'V = (0, 0)', { fw: 'bold', anchor: 'middle' });
  b += tx(mx(1.75), my(2.1), 'parábola\n(eixo vertical)', { fill: '#b03a2e', fw: 'bold' });
  b += tx(mx(0.4), my(3.65), 'reta', { fill: '#1e7e34', fw: 'bold', fs: 14 });
  b += tx(mx(0.5), my(1.35) , 'R', { anchor: 'middle', fs: 20, fw: 'bold', fill: '#0b5394' });
  const fig = svg(430, 400, b, 'Região R limitada por uma parábola de vértice na origem e por uma reta que se cortam nos pontos (-1,1) e (2,4)');

  // y = x² (vértice na origem, passa por (2,4) → a = 1); reta por (−1,1) e (2,4) → y = x + 2
  const N = 200000, a = -1, bnd = 2, h = (bnd - a) / N;
  let V = 0, Vsq = 0, Vshell = 0;
  for (let i = 0; i < N; i++) {
    const x = a + (i + 0.5) * h;
    V += Math.PI * ((x + 2) ** 2 - x ** 4) * h;
    Vsq += Math.PI * (x + 2 - x * x) ** 2 * h;
    Vshell += 2 * Math.PI * Math.abs(x) * (x + 2 - x * x) * h;
  }
  assert(Math.abs(V - 72 * Math.PI / 5) < 1e-6, 'MAT-03');
  const fmt = v => (v / Math.PI).toFixed(4);
  // valores dos distratores (em múltiplos de π), usados no texto abaixo
  assert(Math.abs(Vsq / Math.PI - 81 / 10) < 1e-4, 'MAT-03 dist sq');
  assert(Math.abs(21 - 33 / 5 - 72 / 5) < 1e-12);

  Q.push({
    id: 'MAT-03', disciplina: 'Matemática', assunto: 'Cálculo integral — volume de sólido de revolução (método das arruelas)',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'A figura mostra a região R, limitada por uma parábola de vértice na origem e eixo vertical e por uma reta; ambas passam pelos pontos assinalados. A região R gira uma volta completa em torno do eixo x. O volume do sólido gerado é:',
    imagem: { svg: fig, alt: 'Região R entre a parábola e a reta, com pontos (-1,1), (2,4) e vértice na origem', legenda: 'Figura — região R (sombreada). As equações das curvas devem ser obtidas a partir dos pontos indicados.' },
    formula: 'V = π ∫ₐᵇ [ R(x)² − r(x)² ] dx',
    correta: '72π/5',
    erradas: ['81π/10', '9π/2', '21π', '33π/5'],
    resolucao: [
      'Parábola com vértice na origem e eixo vertical: y = k·x². Passando por (2, 4): k = 1, logo y = x².',
      'Reta por (−1, 1) e (2, 4): coeficiente angular 1, logo y = x + 2.',
      'Em [−1, 2] tem-se x + 2 ≥ x² ≥ 0, então a reta é o raio externo e a parábola o raio interno.',
      'V = π ∫₋₁² [(x + 2)² − x⁴] dx = π [ (x + 2)³/3 − x⁵/5 ]₋₁².',
      'Em x = 2: 64/3 − 32/5. Em x = −1: 1/3 + 1/5. Diferença: 21 − 33/5 = 72/5.',
      'V = 72π/5 ≈ 45,24 unidades de volume.'
    ],
    formulas: ['V = π ∫ [R² − r²] dx (arruelas)', '∫ (x + 2)² dx = (x + 2)³/3', '∫ x⁴ dx = x⁵/5'],
    explicacao: 'O erro mais comum é calcular π ∫ (R − r)² dx (quadrado da diferença) em vez da diferença dos quadrados, o que fornece 81π/10. O valor 9π/2 é π·(área da região), confundindo área com volume; 21π ignora a cavidade deixada pela parábola (só o raio externo); 33π/5 é o volume gerado apenas pela parábola. Como a região está inteiramente acima do eixo de rotação, o método das arruelas se aplica diretamente.',
    referencias: [REF_STEWART + ' (aplicações da integral: volumes).']
  });
}

// ------------------------------------------------------------------ MAT-04 (difícil) Limite
{
  const f = x => (Math.exp(x * x) - Math.cos(Math.SQRT2 * x) - 2 * x * x) / x ** 4;
  assert(Math.abs(f(0.02) - 1 / 3) < 1e-2, 'MAT-04');
  // coeficientes de x^4 (série de Maclaurin) — conferência racional
  const e4 = 1 / 2, c4 = (Math.SQRT2 ** 4) / 24;
  assert(Math.abs((e4 - c4) - 1 / 3) < 1e-12);
  Q.push({
    id: 'MAT-04', disciplina: 'Matemática', assunto: 'Limites — séries de Maclaurin / indeterminação 0/0',
    nivel: 'dificil', origem: 'autoral (estilo ITA/IME)',
    enunciado: 'Calcule o limite abaixo.',
    formula: '            e^(x²) − cos(√2·x) − 2x²\nL = lim  ─────────────────────────────\n    x→0              x⁴',
    correta: '1/3',
    erradas: ['1/2', '1/6', '2/3', '0'],
    resolucao: [
      'Numerador e denominador tendem a 0; usa-se a série de Maclaurin até a ordem x⁴.',
      'e^(x²) = 1 + x² + x⁴/2 + O(x⁶).',
      'cos(√2·x) = 1 − (√2·x)²/2 + (√2·x)⁴/24 − … = 1 − x² + x⁴/6 + O(x⁶).',
      'Numerador: (1 + x² + x⁴/2) − (1 − x² + x⁴/6) − 2x² = x⁴·(1/2 − 1/6) + O(x⁶) = x⁴/3 + O(x⁶).',
      'Logo L = lim (x⁴/3 + O(x⁶)) / x⁴ = 1/3.'
    ],
    formulas: ['eᵘ = 1 + u + u²/2! + …', 'cos u = 1 − u²/2! + u⁴/4! − …'],
    explicacao: 'Os termos de ordem 0 e 2 se cancelam por construção; o limite depende apenas dos coeficientes de x⁴. Considerar só o termo de e^(x²) daria 1/2; considerar só o do cosseno (com sinal trocado) daria valores como 1/6. A aplicação direta de L’Hôpital exige quatro derivações sucessivas e conduz ao mesmo resultado.',
    referencias: [REF_STEWART + ' (séries de Taylor e Maclaurin; formas indeterminadas).']
  });
}

// ------------------------------------------------------------------ MAT-05 (muito difícil) Elipse: triângulo mínimo
{
  const O = [260, 200], u = 45;
  const P = (x, y) => [O[0] + u * x, O[1] - u * y];
  const th = Math.PI / 6;
  const Pt = [3 * Math.cos(th), 2 * Math.sin(th)];
  const A = [3 / Math.cos(th), 0], B = [0, 2 / Math.sin(th)];
  let b = '';
  const el = []; for (let t = 0; t <= 2 * Math.PI + 0.05; t += 0.05) el.push(P(3 * Math.cos(t), 2 * Math.sin(t)));
  b += pg([P(0, 0), P(...A), P(...B)], { fill: '#f9cb9c', op: '0.5', stroke: 'none' });
  b += arrow(O[0] - 190, O[1], O[0] + 215, O[1]) + arrow(O[0], O[1] + 120, O[0], 12);
  b += tx(O[0] + 212, O[1] + 18, 'x', { fw: 'bold', fs: 15 }) + tx(O[0] - 14, 20, 'y', { fw: 'bold', fs: 15, anchor: 'end' });
  b += pl(el, { stroke: '#0b5394', sw: 2.6 });
  b += ln(...P(...A), ...P(...B), { stroke: '#b03a2e', sw: 2.4 });
  b += dot(...P(3, 0)) + dot(...P(-3, 0)) + dot(...P(0, 2)) + dot(...P(0, -2)) + dot(...P(...Pt)) + dot(...P(...A)) + dot(...P(...B));
  b += tx(...P(3, 0).map((v, i) => v + (i ? 18 : -2)), '(3, 0)', { fw: 'bold', anchor: 'end' });
  b += tx(...P(-3, 0).map((v, i) => v + (i ? 18 : 2)), '(−3, 0)', { fw: 'bold' });
  b += tx(...P(0, 2).map((v, i) => v + (i ? 18 : 8)), '(0, 2)', { fw: 'bold' });
  b += tx(...P(0, -2).map((v, i) => v + (i ? 16 : 8)), '(0, −2)', { fw: 'bold' });
  b += tx(P(...Pt)[0] + 8, P(...Pt)[1] - 8, 'P', { fw: 'bold', fs: 15 });
  b += tx(P(...A)[0] + 6, P(...A)[1] + 18, 'A', { fw: 'bold', fs: 15 });
  b += tx(P(...B)[0] + 10, P(...B)[1] + 6, 'B', { fw: 'bold', fs: 15 });
  b += tx(P(0.6, 0.55)[0], P(0.6, 0.55)[1], 'O', { fw: 'bold' });
  b += rc(14, 14, 20, 14, { fill: '#f9cb9c', stroke: '#7f6000', sw: 1 }) + tx(40, 26, 'triângulo OAB', { fill: '#7f6000', fw: 'bold' });
  b += tx(P(3.5, 1.2)[0], P(3.5, 1.2)[1] , 'tangente em P', { fill: '#b03a2e', fw: 'bold' });
  const fig = svg(520, 340, b, 'Elipse com vértices (3,0), (-3,0), (0,2), (0,-2) e uma reta tangente num ponto P do primeiro quadrante que corta os eixos em A e B');

  // mínimo numérico de 6/sen(2θ)
  let mn = 1e9; for (let t = 0.01; t < Math.PI / 2; t += 0.0001) { const ar = 0.5 * (3 / Math.cos(t)) * (2 / Math.sin(t)); if (ar < mn) mn = ar; }
  assert(Math.abs(mn - 6) < 1e-4, 'MAT-05');
  assert(Math.abs(0.5 * (3 / Math.cos(th)) * (2 / Math.sin(th)) - 4 * Math.sqrt(3)) < 1e-9);

  Q.push({
    id: 'MAT-05', disciplina: 'Matemática', assunto: 'Geometria analítica e derivadas — tangente à elipse e otimização',
    nivel: 'muito_dificil', origem: 'autoral (estilo ITA/IME)',
    enunciado: 'A elipse da figura é centrada na origem e tem os vértices indicados. Uma reta tangente à elipse em um ponto P do primeiro quadrante intercepta os eixos coordenados em A (sobre o eixo x) e B (sobre o eixo y), formando o triângulo OAB. O ponto P pode ser qualquer ponto do arco do primeiro quadrante; a reta desenhada é apenas um exemplo. A menor área possível do triângulo OAB é:',
    imagem: { svg: fig, alt: 'Elipse de semieixos 3 e 2 com reta tangente no primeiro quadrante e triângulo OAB sombreado', legenda: 'Figura — elipse, tangente em P e triângulo OAB (a posição de P é ilustrativa).' },
    formula: 'x²/a² + y²/b² = 1     tangente em (x₀, y₀):  x·x₀/a² + y·y₀/b² = 1',
    correta: '6',
    erradas: ['4√3', '3√3', '6√2', '9'],
    resolucao: [
      'Pelos vértices: a = 3 e b = 2, logo x²/9 + y²/4 = 1.',
      'Parametrização do primeiro quadrante: P = (3·cos θ, 2·sen θ), 0 < θ < π/2.',
      'Reta tangente em P: x·cos θ/3 + y·sen θ/2 = 1.',
      'Interceptos: A = (3/cos θ, 0) e B = (0, 2/sen θ).',
      'Área: S(θ) = ½·(3/cos θ)·(2/sen θ) = 3/(sen θ·cos θ) = 6/sen 2θ.',
      'Como sen 2θ ≤ 1, S(θ) ≥ 6, com igualdade em θ = 45°. A menor área é 6.',
      'Verificação por derivada: S′(θ) = −12·cos 2θ/sen² 2θ se anula em θ = π/4 e S″ > 0 ali (mínimo).'
    ],
    formulas: ['Tangente: x·x₀/a² + y·y₀/b² = 1', 'S = ½·|OA|·|OB|', 'sen 2θ = 2·sen θ·cos θ'],
    explicacao: 'A área mínima da tangente a uma elipse com os eixos coordenados é a·b, resultado independente das duas medidas separadamente. O valor 4√3 é a área da reta mostrada (θ = 30°), que não é a mínima; 3√3 é menor que a·b, portanto impossível; 6√2 e 9 resultam de erros de parametrização ou de interceptos.',
    referencias: [REF_STEINBRUCH, REF_STEWART + ' (otimização; derivadas).']
  });
}

// ------------------------------------------------------------------ MAT-06 (muito difícil) Cadeia de Markov absorvente
{
  const n = 6; // estados 0..5
  const p = 0.6, q = 0.4;
  // resolve h_i = p h_{i+1} + q h_{i-1}, h_0 = 0, h_5 = 1 (Gauss)
  const M = Array.from({ length: n }, () => Array(n + 1).fill(0));
  for (let i = 0; i < n; i++) {
    if (i === 0) { M[i][0] = 1; M[i][n] = 0; }
    else if (i === n - 1) { M[i][n - 1] = 1; M[i][n] = 1; }
    else { M[i][i] = 1; M[i][i + 1] = -p; M[i][i - 1] = -q; }
  }
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const h = M.map((r, i) => r[n] / r[i]);
  assert(Math.abs(h[2] - 135 / 211) < 1e-12, 'MAT-06');
  // simulação independente (iteração de valor)
  let v = [0, 0, 0, 0, 0, 1];
  for (let it = 0; it < 2000; it++) { const w = v.slice(); for (let i = 1; i < 5; i++) w[i] = p * v[i + 1] + q * v[i - 1]; v = w; }
  assert(Math.abs(v[2] - 135 / 211) < 1e-9);

  let b = '';
  const cx = i => 70 + i * 84, cy = 150;
  for (let i = 0; i < n; i++) {
    const abs = i === 0 || i === n - 1;
    b += ci(cx(i), cy, 24, { fill: abs ? '#d9ead3' : '#fff', sw: 2.2 }) + (abs ? ci(cx(i), cy, 19, { fill: 'none', sw: 1.4 }) : '');
    b += tx(cx(i), cy + 5, String(i), { anchor: 'middle', fs: 16, fw: 'bold' });
  }
  for (let i = 1; i <= 4; i++) {
    // seta para cima (i -> i+1), curva superior
    const x1 = cx(i) + 12, x2 = cx(i + 1) - 12;
    b += path(`M ${x1} ${cy - 21} Q ${(x1 + x2) / 2} ${cy - 62} ${x2} ${cy - 21}`, { fill: 'none', stroke: '#1e7e34', sw: 2 });
    b += pg([[x2, cy - 21], [x2 - 9, cy - 31], [x2 - 1, cy - 33]], { fill: '#1e7e34', stroke: '#1e7e34', sw: 1 });
    b += tx((x1 + x2) / 2, cy - 48, '0,6', { anchor: 'middle', fill: '#1e7e34', fw: 'bold' });
    // seta de volta (i+1 -> i), curva inferior
    const y1 = cx(i + 1) - 12, y2 = cx(i) + 12;
    b += path(`M ${y1} ${cy + 21} Q ${(y1 + y2) / 2} ${cy + 62} ${y2} ${cy + 21}`, { fill: 'none', stroke: '#b03a2e', sw: 2 });
    b += pg([[y2, cy + 21], [y2 + 9, cy + 31], [y2 + 1, cy + 33]], { fill: '#b03a2e', stroke: '#b03a2e', sw: 1 });
    b += tx((y1 + y2) / 2, cy + 64, '0,4', { anchor: 'middle', fill: '#b03a2e', fw: 'bold' });
  }
  b += tx(cx(0), cy + 52, 'absorvente', { anchor: 'middle', fs: 12, fill: '#38761d' });
  b += tx(cx(5) - 4, cy + 52, 'absorvente', { anchor: 'start', fs: 12, fill: '#38761d' });
  b += tx(cx(2), 30, 'início: estado 2', { anchor: 'middle', fw: 'bold', fill: '#0b5394' });
  b += arrow(cx(2), 36, cx(2), cy - 70, { stroke: '#0b5394', sw: 1.6, head: 7 });
  const fig = svg(600, 250, b, 'Diagrama de transições de uma cadeia de Markov com estados 0 a 5, probabilidade 0,6 de subir e 0,4 de descer, estados 0 e 5 absorventes');

  Q.push({
    id: 'MAT-06', disciplina: 'Matemática', assunto: 'Probabilidade — cadeia de Markov absorvente (ruína do jogador)',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'Um robô de armazém se move entre seis posições numeradas de 0 a 5 de uma esteira, segundo o diagrama de transições da figura. Nas posições 1, 2, 3 e 4, a cada passo ele avança uma posição com probabilidade 0,6 ou recua uma com probabilidade 0,4, independentemente do passado. As posições 0 e 5 são absorventes (o robô para ao atingi-las). Sabendo que ele parte da posição 2, a probabilidade de que seja absorvido na posição 5 é:',
    imagem: { svg: fig, alt: 'Diagrama de estados 0 a 5 com setas 0,6 para a direita e 0,4 para a esquerda', legenda: 'Figura — diagrama de transições; estados 0 e 5 absorventes.' },
    formula: 'hᵢ = 0,6·hᵢ₊₁ + 0,4·hᵢ₋₁   (i = 1,…,4),   h₀ = 0,  h₅ = 1',
    correta: '135/211 ≈ 0,640',
    erradas: ['2/5 = 0,400', '3/5 = 0,600', '9/13 ≈ 0,692', '27/125 = 0,216'],
    resolucao: [
      'Seja hᵢ a probabilidade de absorção em 5 partindo de i. Condição de contorno: h₀ = 0 e h₅ = 1.',
      'Para 1 ≤ i ≤ 4: hᵢ = 0,6·hᵢ₊₁ + 0,4·hᵢ₋₁, uma recorrência linear homogênea.',
      'Equação característica: 0,6·r² − r + 0,4 = 0, com raízes r = 1 e r = 2/3. Logo hᵢ = A + B·(2/3)ⁱ.',
      'h₀ = 0 ⇒ A = −B. h₅ = 1 ⇒ A·[1 − (2/3)⁵] = 1 ⇒ A = 1/(1 − 32/243) = 243/211.',
      'h₂ = A·[1 − (2/3)²] = (243/211)·(5/9) = 135/211 ≈ 0,640.',
      'Conferência numérica: o sistema linear completo e a iteração de valores fornecem o mesmo número.'
    ],
    formulas: ['hᵢ = (1 − rⁱ)/(1 − rᴺ), com r = q/p = 2/3 e N = 5', 'Recorrência: p·hᵢ₊₁ − hᵢ + q·hᵢ₋₁ = 0'],
    explicacao: 'O problema é o clássico da ruína do jogador com passeio viesado. Se o passeio fosse simétrico (p = q) a resposta seria i/N = 2/5, que é o distrator mais intuitivo. Usar 0,6 diretamente ignora o risco de absorção em 0; 0,6³ = 0,216 considera apenas a trajetória que avança três vezes seguidas, desprezando todas as demais que também terminam em 5.',
    referencias: [REF_GS, REF_ROSS]
  });
}

module.exports = Q;

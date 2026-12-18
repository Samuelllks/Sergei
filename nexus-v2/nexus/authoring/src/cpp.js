const assert = require('assert');
const L = require('./lib');
const { svg, ln, pl, ci, tx, arrow, rc } = L;
const { runCpp } = require('./run');

const REF_STROUSTRUP = 'STROUSTRUP, B. A Linguagem de Programação C++. Porto Alegre: Bookman.';
const REF_MEYERS = 'MEYERS, S. Effective Modern C++. O\'Reilly Media (itens sobre move semantics e noexcept).';
const REF_CPPREF = 'cppreference.com — std::accumulate, std::vector::push_back, std::move_if_noexcept, default arguments.';
const REF_CORMEN = 'CORMEN, T. H. et al. Algoritmos: Teoria e Prática. Rio de Janeiro: Elsevier (análise de algoritmos).';
const REF_SEDGEWICK = 'SEDGEWICK, R.; WAYNE, K. Algorithms. Addison-Wesley (hipótese de razão dobrada).';

const Q = [];
const ppt = (x, d = 1) => x.toFixed(d).replace('.', ',');

// ------------------------------------------------------------------ CPP-01 ponteiros e referências (intermediária)
{
  const codigo =
`#include <iostream>

int main() {
    int a = 10, b = 20;
    int* p = &a;
    int& r = a;

    p = &b;
    r = b;
    *p += 5;
    r++;

    std::cout << a << ' ' << b << ' ' << *p << '\\n';
}`;
  const out = runCpp(codigo).trim();
  assert.strictEqual(out, '21 25 25');
  Q.push({
    id: 'CPP-01', disciplina: 'C++', assunto: 'Ponteiros e referências — religação versus atribuição',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'Qual é a saída do programa C++ abaixo?',
    codigo: { linguagem: 'cpp', texto: codigo },
    correta: '21 25 25',
    erradas: ['10 26 26', '26 20 26', '20 25 25', '21 20 20'],
    resolucao: [
      'int& r = a faz de r um apelido permanente de a: uma referência não pode ser religada a outro objeto.',
      'p = &b religa o PONTEIRO: agora p aponta para b (ponteiros podem ser reatribuídos).',
      'r = b NÃO religa a referência; é uma atribuição ao objeto referenciado: a recebe 20.',
      '*p += 5 altera b (para onde p aponta): b = 25.',
      'r++ incrementa a: a = 21.',
      'Impressão: a = 21, b = 25, *p = b = 25 → “21 25 25”.'
    ],
    formulas: [],
    explicacao: '“10 26 26” supõe que r = b religa r a b; “26 20 26” ignora que p foi redirecionado para b; “20 25 25” esquece r++; “21 20 20” esquece *p += 5. O programa foi compilado e executado com g++ para conferência.',
    referencias: [REF_STROUSTRUP + ' (ponteiros e referências).']
  });
}

// ------------------------------------------------------------------ CPP-02 polimorfismo, argumentos padrão e fatiamento (difícil)
{
  const codigo =
`#include <iostream>

struct Base {
    virtual void f(int x = 1) { std::cout << "B" << x << ' '; }
    virtual ~Base() = default;
};

struct Der : Base {
    void f(int x = 2) override { std::cout << "D" << x << ' '; }
};

void g(Base b) { b.f(); }

int main() {
    Der d;
    Base* p = &d;
    Base& r = d;

    p->f();
    r.f();
    g(d);
    d.f();
    std::cout << '\\n';
}`;
  const out = runCpp(codigo).trim();
  assert.strictEqual(out, 'D1 D1 B1 D2');
  Q.push({
    id: 'CPP-02', disciplina: 'C++', assunto: 'Polimorfismo — despacho virtual, argumentos padrão e fatiamento (object slicing)',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'Qual é a saída do programa abaixo?',
    codigo: { linguagem: 'cpp', texto: codigo },
    correta: 'D1 D1 B1 D2',
    erradas: ['D2 D2 D2 D2', 'D1 D1 D1 D2', 'B1 B1 B1 D2', 'D2 D2 B1 D2'],
    resolucao: [
      'A função chamada em f() virtual é escolhida em TEMPO DE EXECUÇÃO pelo tipo dinâmico do objeto; já o argumento padrão é resolvido em TEMPO DE COMPILAÇÃO pelo tipo estático da expressão.',
      'p->f(): tipo dinâmico Der → executa Der::f; tipo estático Base* → argumento padrão 1. Resultado: D1.',
      'r.f(): mesmo caso, via Base& → D1.',
      'g(d): o parâmetro é Base por valor; d é copiado como Base (object slicing) e o objeto local é de fato um Base. b.f() chama Base::f com x = 1 → B1.',
      'd.f(): tipo estático Der → argumento padrão 2 e Der::f → D2.',
      'Saída: D1 D1 B1 D2.'
    ],
    formulas: [],
    explicacao: 'Quem espera “D2” nas chamadas virtuais ignora que argumentos padrão não participam do despacho dinâmico (por isso redefinir argumentos padrão em funções virtuais é desaconselhado). Quem espera “D” na chamada g(d) esquece o fatiamento causado pela passagem por valor. O código foi compilado e executado com g++.',
    referencias: [REF_STROUSTRUP + ' (classes derivadas, funções virtuais).', REF_MEYERS, REF_CPPREF]
  });
}

// ------------------------------------------------------------------ CPP-03 templates e STL (difícil)
{
  const codigo =
`#include <iostream>
#include <map>
#include <numeric>
#include <string>
#include <vector>

template <typename T>
T soma(const std::vector<T>& v) {
    return std::accumulate(v.begin(), v.end(), T{});
}

int main() {
    std::vector<double> d = {0.5, 1.5, 2.0};
    std::vector<int> i = {1, 2, 3};

    std::cout << std::accumulate(d.begin(), d.end(), 0) << ' '
              << soma(d) << ' ' << soma(i) << '\\n';

    std::map<std::string, int> m;
    m["a"]++;
    m["b"] += 2;
    if (m["c"] == 0) m["a"] += 10;
    auto it = m.find("d");

    std::cout << m.size() << ' ' << m["a"] << ' ' << (it == m.end()) << '\\n';
}`;
  const out = runCpp(codigo).trim().split('\n');
  assert.deepStrictEqual(out, ['3 4 6', '3 11 1']);
  Q.push({
    id: 'CPP-03', disciplina: 'C++', assunto: 'Templates e STL — std::accumulate (tipo do valor inicial) e std::map::operator[]',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'Qual é a saída completa (duas linhas) do programa abaixo?',
    codigo: { linguagem: 'cpp', texto: codigo },
    correta: '3 4 6 / 3 11 1',
    erradas: ['4 4 6 / 2 1 1', '3 4 6 / 2 11 1', '4 4 6 / 3 11 1', '3 4 6 / 3 1 0'],
    resolucao: [
      'std::accumulate deduz o tipo do acumulador a partir do VALOR INICIAL. Com 0 (int), cada soma é convertida de volta para int: 0 + 0,5 = 0,5 → 0; 0 + 1,5 = 1,5 → 1; 1 + 2,0 = 3. Resultado: 3 (e não 4).',
      'Em soma(d), T = double e T{} = 0,0: 0,5 + 1,5 + 2,0 = 4 → imprime 4. Em soma(i), T = int: 6.',
      'Primeira linha: “3 4 6”.',
      'std::map::operator[] INSERE a chave se ela não existe (com valor 0). m["a"]++ → a=1; m["b"] += 2 → b=2; m["c"] insere c=0, o teste é verdadeiro, então a += 10 → a = 11.',
      'm.find("d") não insere: devolve end(); (it == m.end()) é true → imprime 1. Tamanho do mapa: a, b, c = 3.',
      'Segunda linha: “3 11 1”.'
    ],
    formulas: [],
    explicacao: 'Duas armadilhas clássicas: (1) o tipo do acumulador em std::accumulate é o do valor inicial; (2) operator[] em std::map modifica o contêiner ao consultar uma chave ausente, ao contrário de find. A leitura de m["c"] aumenta o tamanho para 3, e não 2.',
    referencias: [REF_CPPREF, REF_STROUSTRUP + ' (contêineres e algoritmos).']
  });
}

// ------------------------------------------------------------------ CPP-04 complexidade a partir de dados experimentais (difícil)
{
  const codigo =
`long long contar(const std::vector<int>& v) {
    long long c = 0;
    for (std::size_t i = 0; i < v.size(); ++i)
        for (std::size_t j = i + 1; j < v.size(); ++j)
            if (v[i] + v[j] == 0) ++c;
    return c;
}`;
  const N = [1000, 2000, 4000, 8000, 16000];
  const T = [12.3, 48.9, 194.6, 781, 3105];
  // ajuste log-log por mínimos quadrados
  const lx = N.map(Math.log), ly = T.map(Math.log), n = N.length;
  const mx = lx.reduce((a, b) => a + b) / n, my = ly.reduce((a, b) => a + b) / n;
  const k = lx.reduce((s, x, i) => s + (x - mx) * (ly[i] - my), 0) / lx.reduce((s, x) => s + (x - mx) ** 2, 0);
  assert(Math.abs(k - 2) < 0.02, 'CPP-04 k=' + k);
  const N2 = 64000, t16 = T[4];
  const tq = t16 * (N2 / 16000) ** 2, tl = t16 * 4, tnl = t16 * 4 * Math.log2(N2) / Math.log2(16000), tc = t16 * 64, tk = t16 * 32;
  assert(Math.abs(tq / 1000 - 49.68) < 0.05);

  // figura: gráfico log-log + tabela
  const x0 = 70, x1 = 390, y0 = 260, y1 = 40;
  const lxmin = Math.log10(1000), lxmax = Math.log10(64000), lymin = 0, lymax = 5;
  const X = nn => x0 + (Math.log10(nn) - lxmin) / (lxmax - lxmin) * (x1 - x0);
  const Y = tt => y0 - (Math.log10(tt) - lymin) / (lymax - lymin) * (y0 - y1);
  let b = '';
  for (const nn of [1000, 2000, 4000, 8000, 16000, 32000, 64000]) { b += ln(X(nn), y0, X(nn), y1, { stroke: '#e6e6e6', sw: 1 }) + tx(X(nn), y0 + 18, nn >= 1000 ? (nn / 1000) + 'k' : nn, { anchor: 'middle', fs: 12 }); }
  for (const tt of [1, 10, 100, 1000, 10000, 100000]) { b += ln(x0, Y(tt), x1, Y(tt), { stroke: '#e6e6e6', sw: 1 }) + tx(x0 - 8, Y(tt) + 4, tt >= 1000 ? (tt / 1000) + ' s' : tt + ' ms', { anchor: 'end', fs: 12 }); }
  b += ln(x0, y0, x1, y0) + ln(x0, y0, x0, y1);
  b += tx((x0 + x1) / 2, y0 + 40, 'n (tamanho do vetor) — escala logarítmica', { anchor: 'middle', fs: 12, fw: 'bold' });
  b += `<g transform="rotate(-90 18 150)">` + tx(18, 150, 'tempo — escala logarítmica', { anchor: 'middle', fs: 12, fw: 'bold' }) + `</g>`;
  N.forEach((nn, i) => { b += ci(X(nn), Y(T[i]), 5, { fill: '#b03a2e', stroke: '#7b241c', sw: 1.2 }); });
  b += tx(x0 + 8, y1 - 8, 'Medições no ESP32 @ 240 MHz', { fs: 12, fill: '#444' });
  // tabela
  const tx0 = 450, ty0 = 70, cw = [60, 90], rh = 28;
  b += rc(tx0, ty0, cw[0] + cw[1], rh, { fill: '#d9e2f3', stroke: '#111', sw: 1.2 }) + tx(tx0 + cw[0] / 2, ty0 + 19, 'n', { anchor: 'middle', fw: 'bold' }) + tx(tx0 + cw[0] + cw[1] / 2, ty0 + 19, 'tempo (ms)', { anchor: 'middle', fw: 'bold' });
  N.forEach((nn, i) => {
    const yy = ty0 + rh * (i + 1);
    b += rc(tx0, yy, cw[0], rh, { fill: '#fff', stroke: '#111', sw: 1 }) + rc(tx0 + cw[0], yy, cw[1], rh, { fill: '#fff', stroke: '#111', sw: 1 });
    b += tx(tx0 + cw[0] - 8, yy + 19, nn.toLocaleString('en-US').replace(',', '.'), { anchor: 'end' }) + tx(tx0 + cw[0] + cw[1] - 10, yy + 19, ppt(T[i], 1).replace(/^(\d)(\d{3},)/, '$1.$2'), { anchor: 'end' });
  });
  b += tx(tx0, ty0 + rh * 6 + 20, 'Cada tempo é a média de\n10 execuções de contar(v).', { fs: 12, fill: '#444' });
  const fig = svg(640, 320, b, 'Gráfico log-log de tempo de execução contra tamanho n do vetor e tabela com cinco medições');

  Q.push({
    id: 'CPP-04', disciplina: 'C++', assunto: 'Complexidade algorítmica — análise de código e extrapolação de dados experimentais',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'A função abaixo foi cronometrada em um ESP32 para vetores de tamanhos crescentes, com os resultados do gráfico e da tabela. Usando a análise do código e os dados medidos, o tempo esperado para n = 64.000 é, aproximadamente:',
    imagem: { svg: fig, alt: 'Gráfico log-log com cinco pontos e tabela de tempos: 12,3 ms para n=1000 até 3105 ms para n=16000', legenda: 'Figura — tempos medidos de contar(v) em função de n (escalas logarítmicas) e tabela de dados.' },
    codigo: { linguagem: 'cpp', texto: codigo },
    correta: `≈ ${ppt(tq / 1000, 0)} s`,
    erradas: [`≈ ${ppt(tl / 1000, 0)} s`, `≈ ${ppt(tnl / 1000, 0)} s`, `≈ ${ppt(tk / 1000, 0)} s`, `≈ ${ppt(tc / 1000, 0)} s`],
    resolucao: [
      'Análise do código: o laço externo percorre n elementos e o interno, i+1…n−1. Total de comparações = (n−1) + (n−2) + … + 1 = n(n−1)/2, logo T(n) = Θ(n²).',
      'Confirmação pelos dados (razão dobrada): quando n dobra, T deveria multiplicar por 4. 48,9/12,3 ≈ 3,98; 194,6/48,9 ≈ 3,98; 781/194,6 ≈ 4,01; 3105/781 ≈ 3,98.',
      `No gráfico log-log os pontos ficam alinhados com inclinação ≈ ${ppt(k, 2)} (a inclinação é o expoente de n).`,
      'De 16.000 para 64.000, n é multiplicado por 4, então T é multiplicado por 4² = 16.',
      `T(64.000) ≈ 16 × 3,105 s ≈ ${ppt(tq / 1000, 1)} s ≈ ${ppt(tq / 1000, 0)} s.`
    ],
    formulas: ['T(n) = c·nᵏ ⇒ T(a·n)/T(n) = aᵏ', 'k = inclinação no gráfico log-log', 'Σ (n−i) = n(n−1)/2'],
    explicacao: `Respostas erradas correspondem a modelos inadequados: linear (≈ ${ppt(tl / 1000, 0)} s, fator 4), n·log n (≈ ${ppt(tnl / 1000, 0)} s), n^2,5 (≈ ${ppt(tk / 1000, 0)} s, fator 32) e cúbico (≈ ${ppt(tc / 1000, 0)} s, fator 64). Os dados e a análise estática do código concordam em Θ(n²).`,
    referencias: [REF_CORMEN, REF_SEDGEWICK]
  });
}

// ------------------------------------------------------------------ CPP-05 gerenciamento de memória e semântica de movimento (muito difícil)
{
  const codigo =
`#include <iostream>
#include <utility>
#include <vector>

struct Buf {
    static inline int ctor = 0, cop = 0, mov = 0;
    int* p;
    int  n;

    explicit Buf(int n) : p(new int[n]), n(n) { ++ctor; }
    Buf(const Buf& o)   : p(new int[o.n]), n(o.n) { ++cop; }
    Buf(Buf&& o)        : p(o.p), n(o.n) { o.p = nullptr; ++mov; }
    ~Buf() { delete[] p; }
};

Buf make() { return Buf(3); }

int main() {
    Buf a = make();
    Buf b = a;
    Buf c = std::move(a);

    std::vector<Buf> v;
    v.reserve(1);
    v.push_back(std::move(b));
    v.push_back(Buf(2));

    std::cout << Buf::ctor << ' ' << Buf::cop << ' ' << Buf::mov << '\\n';
}`;
  const out = runCpp(codigo).trim();
  assert.strictEqual(out, '2 2 3');
  const codNoexcept = codigo.replace('Buf(Buf&& o)        :', 'Buf(Buf&& o) noexcept :');
  assert.strictEqual(runCpp(codNoexcept).trim(), '2 1 4');
  Q.push({
    id: 'CPP-05', disciplina: 'C++', assunto: 'Gerenciamento de memória — semântica de movimento, noexcept e realocação de std::vector',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'A classe Buf conta quantas vezes cada construtor é invocado. Considerando C++17 e uma biblioteca padrão conforme (a reserva de capacidade 1 e a realocação do vector ocorrem como descrito pelo padrão), o programa imprime “ctor cop mov”. Quais são esses três valores?',
    codigo: { linguagem: 'cpp', texto: codigo },
    correta: '2 2 3',
    erradas: ['2 1 4', '3 1 3', '2 2 4', '3 2 2'],
    resolucao: [
      'make() devolve um prvalue: a partir do C++17 há elisão garantida de cópia, e a em main é construída diretamente → ctor = 1 (nenhum move).',
      'Buf b = a → construtor de cópia: cop = 1.',
      'Buf c = std::move(a) → construtor de movimento: mov = 1 (a fica com p = nullptr, o que o destrutor tolera).',
      'v.reserve(1): capacidade 1. v.push_back(std::move(b)) constrói o elemento no armazenamento com o construtor de movimento: mov = 2.',
      'v.push_back(Buf(2)): cria o temporário Buf(2) → ctor = 2. Como o vetor está cheio, ocorre REALOCAÇÃO: o novo elemento é movido para o armazenamento novo (mov = 3) e o elemento antigo é transferido com std::move_if_noexcept.',
      'O construtor de movimento de Buf NÃO é noexcept e Buf é copiável; por isso move_if_noexcept escolhe a CÓPIA, para preservar a garantia forte de exceção: cop = 2.',
      'Resultado: ctor = 2, cop = 2, mov = 3. Com “noexcept” no construtor de movimento, a saída seria “2 1 4” (verificado por execução).'
    ],
    formulas: ['std::vector realoca com std::move_if_noexcept: move só se o movimento é noexcept ou se não há cópia disponível'],
    explicacao: '“2 1 4” é a resposta de quem assume que o movimento sempre é usado na realocação (correta apenas se o construtor de movimento fosse noexcept). Esquecer a elisão garantida eleva ctor para 3; esquecer a cópia imposta pela realocação reduz cop. Regra prática: marque operações de movimento como noexcept sempre que possível.',
    referencias: [REF_MEYERS + ' (Itens 14 e 23–25).', REF_CPPREF, REF_STROUSTRUP]
  });
}

module.exports = Q;

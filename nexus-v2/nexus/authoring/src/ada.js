const assert = require('assert');

const REF_BARNES = 'BARNES, J. Programming in Ada 2012. Cambridge University Press.';
const REF_BURNS = 'BURNS, A.; WELLINGS, A. Concurrent and Real-Time Programming in Ada. Cambridge University Press.';
const REF_ARM = 'Ada Reference Manual (ISO/IEC 8652:2012) — seções 4.5 (operadores), 3.5.4 (tipos modulares), 9.5 (tarefas e objetos protegidos), 9.7 (select).';

const Q = [];

// ------------------------------------------------------------------ ADA-01 (intermediária) mod, rem e divisão com negativos
{
  const adaMod = (a, b) => { let r = a % b; if (r !== 0 && (r < 0) !== (b < 0)) r += b; return r; };
  const adaRem = (a, b) => a % b;
  const A = -17, B = 5;
  const out = [adaMod(A, B), adaMod(A, -B), adaRem(A, -B), Math.trunc(A / -B)];
  assert.deepStrictEqual(out, [3, -2, -2, 3], 'ADA-01');
  Q.push({
    id: 'ADA-01', disciplina: 'Linguagem Ada', assunto: 'Operadores mod, rem e “/” com operandos negativos',
    nivel: 'intermediaria', origem: 'autoral',
    enunciado: 'Considere o programa Ada abaixo. Ignorando o espaço que Integer\'Image coloca antes de valores não negativos, os quatro valores impressos, nesta ordem, são:',
    codigo: {
      linguagem: 'ada', texto:
`with Ada.Text_IO; use Ada.Text_IO;

procedure Aritmetica is
   A : constant Integer := -17;
   B : constant Integer := 5;
begin
   Put_Line (Integer'Image (A mod B));
   Put_Line (Integer'Image (A mod (-B)));
   Put_Line (Integer'Image (A rem (-B)));
   Put_Line (Integer'Image (A / (-B)));
end Aritmetica;` },
    correta: '3, −2, −2 e 3',
    erradas: ['−2, −2, −2 e 3', '3, 3, −2 e 3', '3, −2, 3 e 3', '−2, 3, −2 e −3'],
    resolucao: [
      'Em Ada, X mod Y tem o sinal de Y e satisfaz X = Y·N + (X mod Y) para algum inteiro N.',
      '−17 mod 5: −17 = 5·(−4) + 3 ⇒ resultado 3.',
      '−17 mod (−5): o resto deve ter o sinal do divisor (negativo) e módulo menor que 5. A decomposição −17 = (−5)·4 + 3 não serve (resto positivo); −17 = (−5)·3 + (−2) serve ⇒ resultado −2.',
      'X rem Y tem o sinal de X e satisfaz X = (X/Y)·Y + (X rem Y) com “/” truncando em direção a zero: −17 rem (−5) = −17 − 3·(−5) = −2.',
      'A / (−B) = −17 / −5 = 3,4 truncado para zero = 3.',
      'Saída: 3, −2, −2, 3.'
    ],
    formulas: ['X = (X / Y)·Y + (X rem Y), com X / Y truncado em direção a zero', 'X mod Y: sinal de Y e |X mod Y| < |Y|'],
    explicacao: 'Em Ada, “/” trunca para zero (como em C), rem acompanha o sinal do dividendo e mod acompanha o sinal do divisor (como o operador % de Python/“floor modulo”). Por isso mod e rem só coincidem quando os operandos têm o mesmo sinal. A primeira alternativa errada aplica a semântica de % da linguagem C a todos os casos.',
    referencias: [REF_BARNES + ' (expressões e operadores).', REF_ARM]
  });
}

// ------------------------------------------------------------------ ADA-02 (difícil) Rendezvous com guardas
{
  // simulação determinística do pipeline: Produtor põe 1,4,9; main soma e imprime
  let soma = 0; const saida = [];
  for (const v of [1, 4, 9]) { soma += v; saida.push(soma); }
  assert.deepStrictEqual(saida, [1, 5, 14], 'ADA-02');
  Q.push({
    id: 'ADA-02', disciplina: 'Linguagem Ada', assunto: 'Tarefas — rendezvous, guardas (when) e select com terminate',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'No programa Ada abaixo, a tarefa Buffer guarda um único valor por vez e a tarefa Produtor envia os quadrados de 1 a 3. O programa principal consome os valores e imprime a soma acumulada. Qual é o comportamento do programa?',
    codigo: {
      linguagem: 'ada', texto:
`with Ada.Text_IO; use Ada.Text_IO;

procedure Pipeline is

   task Buffer is
      entry Put (X : in Integer);
      entry Get (X : out Integer);
   end Buffer;

   task body Buffer is
      Dado  : Integer := 0;
      Cheio : Boolean := False;
   begin
      loop
         select
            when not Cheio =>
               accept Put (X : in Integer) do
                  Dado := X;
               end Put;
               Cheio := True;
         or
            when Cheio =>
               accept Get (X : out Integer) do
                  X := Dado;
               end Get;
               Cheio := False;
         or
            terminate;
         end select;
      end loop;
   end Buffer;

   task Produtor;

   task body Produtor is
   begin
      for I in 1 .. 3 loop
         Buffer.Put (I * I);
      end loop;
   end Produtor;

   V, Soma : Integer := 0;

begin
   for K in 1 .. 3 loop
      Buffer.Get (V);
      Soma := Soma + V;
      Put_Line (Integer'Image (Soma));
   end loop;
end Pipeline;` },
    correta: 'Imprime 1, 5 e 14 (uma linha cada) e o programa termina normalmente',
    erradas: [
      'Imprime 1, 4 e 9 (uma linha cada) e o programa termina normalmente',
      'Imprime 14 três vezes, pois o produtor conclui antes de o consumidor começar a ler',
      'Entra em deadlock: a guarda “when Cheio” nunca é verdadeira porque Cheio começa em False',
      'Lança Constraint_Error na segunda chamada a Put, pois o buffer só comporta um valor'
    ],
    resolucao: [
      'As guardas são avaliadas a cada volta do loop do select. Inicialmente Cheio = False: só Put está aberto; Get está fechado.',
      'Produtor chama Put(1): rendezvous aceito, Dado := 1, Cheio := True. Agora só Get está aberto.',
      'A segunda chamada Put(4) do Produtor fica bloqueada na fila de entrada até que Get libere o buffer; não há perda nem exceção.',
      'O programa principal chama Get: recebe 1, imprime a soma 1. Cheio := False reabre Put, que aceita o 4; o próximo Get devolve 4 e a soma passa a 5.',
      'O mesmo ocorre com o 9: soma 14. A ordem de entrega preserva a ordem de envio (um único produtor, um único consumidor).',
      'Ao final, Produtor terminou e o programa principal concluiu; Buffer está suspensa no select com a alternativa terminate aberta, de modo que termina e o programa encerra.'
    ],
    formulas: ['Rendezvous: o chamador e o aceitador ficam sincronizados durante o corpo do accept', 'select com guardas: só alternativas com condição verdadeira podem ser aceitas'],
    explicacao: 'O desenho é um buffer de capacidade 1 com exclusão mútua garantida pelo próprio rendezvous: a tarefa servidora executa um accept por vez. As guardas alternam Put e Get. A alternativa “terminate” permite que a tarefa servidora seja encerrada automaticamente quando o programa principal e todas as tarefas dependentes que podem chamá-la já concluíram. Não há condição de corrida porque só o programa principal imprime.',
    referencias: [REF_BURNS + ' (tarefas, entradas e select).', REF_BARNES + ' (capítulo sobre tarefas).', REF_ARM]
  });
}

// ------------------------------------------------------------------ ADA-03 (difícil) Tipos modulares e operadores bit a bit
{
  const A = 200, B = 100;
  const out = [(A + B) % 256, A + B, 255 - A, A ^ B];
  assert.deepStrictEqual(out, [44, 300, 55, 172], 'ADA-03');
  assert.strictEqual(A & B, 64);
  Q.push({
    id: 'ADA-03', disciplina: 'Linguagem Ada', assunto: 'Tipos modulares — aritmética cíclica e operadores lógicos bit a bit',
    nivel: 'dificil', origem: 'autoral',
    enunciado: 'Analise o programa Ada. Os valores impressos nas quatro linhas (ignorando o espaço inicial de Image) são, nesta ordem:',
    codigo: {
      linguagem: 'ada', texto:
`with Ada.Text_IO; use Ada.Text_IO;

procedure Modular is
   type Byte is mod 256;
   A : Byte := 200;
   B : Byte := 100;
   C : Byte := A + B;
   D : Integer := Integer (A) + Integer (B);
begin
   Put_Line (Byte'Image (C));
   Put_Line (Integer'Image (D));
   Put_Line (Byte'Image (not A));
   Put_Line (Byte'Image (A xor B));
end Modular;` },
    correta: '44, 300, 55 e 172',
    erradas: [
      '300, 300, 55 e 172',
      '44, 300, −201 e 172',
      '44, 300, 55 e 300',
      'Constraint_Error na elaboração da declaração de C, pois 300 excede Byte\'Last'
    ],
    resolucao: [
      'Em um tipo modular, + − * são calculados módulo 256 e nunca geram Constraint_Error por estouro: C = (200 + 100) mod 256 = 300 − 256 = 44.',
      'D usa conversões explícitas para Integer antes da soma, portanto D = 300.',
      'Para tipos modulares, not A é o complemento bit a bit dentro de 8 bits: 255 − 200 = 55 (11001000 → 00110111).',
      'A xor B: 200 = 11001000₂ e 100 = 01100100₂ ⇒ 10101100₂ = 172.',
      'Saída: 44, 300, 55, 172.'
    ],
    formulas: ['X + Y (mod M) = (X + Y) mod M', 'not X = M − 1 − X (tipo mod M, M potência de 2)', 'xor bit a bit'],
    explicacao: 'Tipos modulares de Ada são sem sinal e cíclicos; os operadores and, or, xor e not são definidos bit a bit sobre eles (para M potência de 2). A confusão típica é esperar uma exceção de overflow (como em tipos de faixa, “range”) ou tratar not como negação aritmética com sinal (−201).',
    referencias: [REF_ARM, REF_BARNES + ' (tipos inteiros e modulares).']
  });
}

// ------------------------------------------------------------------ ADA-04 (muito difícil) Objeto protegido como barreira
{
  Q.push({
    id: 'ADA-04', disciplina: 'Linguagem Ada', assunto: 'Concorrência — objetos protegidos, barreiras de entrada e não determinismo',
    nivel: 'muito_dificil', origem: 'autoral',
    enunciado: 'No programa abaixo, quatro tarefas chamam o procedimento protegido Chegar, enquanto o programa principal espera na entrada Esperar, cuja barreira exige N ≥ 3. Depois de liberado, o programa principal imprime o valor de N. Assinale a afirmação correta sobre a execução.',
    codigo: {
      linguagem: 'ada', texto:
`with Ada.Text_IO; use Ada.Text_IO;

procedure Barreira_Demo is

   protected Barreira is
      procedure Chegar;
      entry Esperar;
      function Valor return Natural;
   private
      N : Natural := 0;
   end Barreira;

   protected body Barreira is
      procedure Chegar is
      begin
         N := N + 1;
      end Chegar;

      entry Esperar when N >= 3 is
      begin
         null;
      end Esperar;

      function Valor return Natural is
      begin
         return N;
      end Valor;
   end Barreira;

   task type Trabalhador;

   task body Trabalhador is
   begin
      Barreira.Chegar;
   end Trabalhador;

   Equipe : array (1 .. 4) of Trabalhador;

begin
   Barreira.Esperar;
   Put_Line (Natural'Image (Barreira.Valor));
end Barreira_Demo;` },
    correta: 'O programa sempre termina e imprime 3 ou 4; o resultado depende de quantas tarefas já executaram Chegar quando Valor é lida',
    erradas: [
      'O programa sempre imprime 4, porque as tarefas são ativadas e concluídas antes de o corpo do procedimento principal iniciar',
      'O programa sempre imprime 3, porque Esperar libera exatamente quando N chega a 3 e nenhuma outra chamada pode ocorrer depois',
      'O programa entra em deadlock, porque a barreira de Esperar só abre quando N é exatamente 3',
      'Program_Error é levantada, pois um procedimento protegido não pode ser chamado simultaneamente por várias tarefas'
    ],
    resolucao: [
      'As quatro tarefas da matriz Equipe são ativadas ao fim da parte declarativa, mas executam concorrentemente com o corpo do principal; nada garante que concluam antes dele.',
      'Chegar é um procedimento protegido: as chamadas são serializadas (exclusão mútua), logo N nunca perde incrementos e termina em 4. Chamadas simultâneas são permitidas — apenas esperam a sua vez.',
      'A barreira de Esperar é reavaliada quando um procedimento protegido termina. Ela fica verdadeira para N ≥ 3 (não “= 3”), de modo que o principal é liberado assim que a terceira tarefa registra a chegada.',
      'Função protegida Valor lê N depois da liberação. Nesse momento a quarta tarefa pode ainda não ter chamado Chegar (resultado 3) ou já ter chamado (resultado 4).',
      'Como a quarta chamada é inevitável e só incrementa, o programa termina e imprime 3 ou 4. Nenhum valor menor que 3 é possível.'
    ],
    formulas: ['Barreira de entrada: condição booleana reavaliada ao fim de cada ação protegida', 'Exclusão mútua em procedimentos/entradas protegidos; leituras concorrentes em funções'],
    explicacao: 'Objetos protegidos eliminam a condição de corrida sobre N, mas não ordenam o escalonamento entre o principal e as tarefas: o resultado é intrinsecamente não determinístico, o que torna a afirmação “sempre 3” ou “sempre 4” incorreta. Deadlock exigiria que a barreira jamais pudesse se tornar verdadeira (por exemplo, com apenas duas tarefas e limite 3). Program_Error não ocorre aqui: ela estaria associada, por exemplo, a chamadas bloqueantes proibidas dentro de ações protegidas.',
    referencias: [REF_BURNS + ' (objetos protegidos).', REF_BARNES + ' (capítulo sobre tarefas e objetos protegidos).', REF_ARM]
  });
}

module.exports = Q;

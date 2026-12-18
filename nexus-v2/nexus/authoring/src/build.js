// Gera authoring/seed/questoes.seed.json (SVG embutido; contém gabarito — NUNCA publicar) a partir dos módulos de questões, validando o banco.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const mods = ['mat', 'ele', 'ada', 'js', 'html', 'cpp', 'rob'];
const all = mods.flatMap(m => require('./' + m));
assert.strictEqual(all.length, 35, 'esperadas 35 questões, há ' + all.length);

const ids = new Set(), cont = { intermediaria: 0, dificil: 0, muito_dificil: 0 }, porDisc = {};
// embaralhamento determinístico (a posição da correta fica fixa no arquivo; o app ainda embaralha por candidato)
let seed = 20260101; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const letras = ['A', 'B', 'C', 'D', 'E'];
fs.mkdirSync(path.join(root, 'seed'), { recursive: true });

const banco = all.map(q => {
  assert(!ids.has(q.id), 'id duplicado ' + q.id); ids.add(q.id);
  assert(q.erradas.length === 4, q.id + ': precisa de 4 erradas');
  const textos = [q.correta, ...q.erradas];
  assert.strictEqual(new Set(textos.map(t => t.trim().toLowerCase())).size, 5, q.id + ': alternativas duplicadas');
  assert(q.resolucao && q.resolucao.length && q.explicacao && q.referencias && q.referencias.length, q.id + ': faltam campos');
  cont[q.nivel]++; porDisc[q.disciplina] = (porDisc[q.disciplina] || 0) + 1;
  const ordem = textos.map((t, i) => [t, i === 0, rnd()]).sort((a, b) => a[2] - b[2]);
  const alternativas = ordem.map((o, i) => ({ id: letras[i], texto: o[0] }));
  const correta = letras[ordem.findIndex(o => o[1])];
  let imagem = null;
  if (q.imagem) { imagem = { svg: q.imagem.svg, alt: q.imagem.alt, legenda: q.imagem.legenda }; }
  return {
    id: q.id, disciplina: q.disciplina, assunto: q.assunto, nivel: q.nivel, origem: q.origem,
    enunciado: q.enunciado, imagem, codigo: q.codigo || null, formula: q.formula || null,
    alternativas, correta,
    resolucao: q.resolucao, formulas: q.formulas || [], explicacao: q.explicacao, referencias: q.referencias
  };
});
assert.deepStrictEqual(cont, { intermediaria: 7, dificil: 18, muito_dificil: 10 }, JSON.stringify(cont));
fs.writeFileSync(path.join(root, 'seed', 'questoes.seed.json'), JSON.stringify({ versao: 1, titulo: 'EXAME NEXUS — banco de questões', questoes: banco }, null, 1));
console.log('OK', all.length, 'questões', cont, porDisc, 'com imagem:', banco.filter(q => q.imagem).length);
console.log('posição da correta:', banco.reduce((a, q) => (a[q.correta] = (a[q.correta] || 0) + 1, a), {}));

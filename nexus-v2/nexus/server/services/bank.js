'use strict';
// Banco de questões: enunciados/figuras (bank.db) e gabarito/resoluções (grading.db) em bases separadas, ambos cifrados (AES-256-GCM).
const crypto = require('node:crypto');
const { T, parse } = require('./validate');
const { sanitizeSvg, checkRaster } = require('./svg');
const { E } = require('../http/errors');
const { tx } = require('../db/open');
const NIVEIS = ['intermediaria', 'dificil', 'muito_dificil'];
const LANGS = ['cpp', 'c', 'ada', 'javascript', 'html', 'python', 'java', 'text'];
const str = (max, o = {}) => T.str(Object.assign({ max, multiline: true, trim: false }, o));
const id = T.str({ re: /^[A-Za-z0-9_-]{1,32}$/, msg: 'id inválido (letras, números, _ e -; até 32)' });
const QSCHEMA = T.obj({
  id, disciplina: T.str({ min: 1, max: 60 }), assunto: T.str({ min: 1, max: 200 }), nivel: T.oneOf(...NIVEIS),
  origem: T.opt(T.str({ max: 200 })), enunciado: T.str({ min: 1, max: 8000, multiline: true, trim: false }),
  imagem: T.optNull(T.obj({ svg: T.opt(str(200 * 1024)), data: T.opt(T.str({ max: 1.5 * 1024 * 1024, re: /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, trim: false })), alt: T.opt(T.str({ max: 300 })), legenda: T.opt(T.str({ max: 300 })) })),
  codigo: T.optNull(T.obj({ linguagem: T.oneOf(...LANGS), texto: str(20000) })),
  formula: T.optNull(str(4000)),
  alternativas: T.arr(T.obj({ id: T.str({ re: /^[A-Za-z0-9]{1,4}$/ }), texto: T.str({ min: 1, max: 1000 }) }), { min: 5, max: 5 }),
  correta: T.str({ re: /^[A-Za-z0-9]{1,4}$/ }),
  resolucao: v => Array.isArray(v) ? T.arr(str(4000), { min: 1, max: 40 })(v) : [str(4000)(v)],
  formulas: T.opt(T.arr(T.str({ max: 500 }), { max: 40 })),
  explicacao: T.str({ min: 1, max: 8000, multiline: true, trim: false }),
  referencias: T.opt(T.arr(T.str({ max: 500 }), { max: 40 })),
});
const BATCH = T.obj({ versao: T.opt(T.int()), titulo: T.opt(T.str({ max: 200 })), questoes: T.arr(QSCHEMA, { min: 1, max: 500 }) });
function validateQuestion(q) {
  const v = QSCHEMA(q);
  const ids = v.alternativas.map(a => a.id);
  if (new Set(ids).size !== 5) throw 'ids de alternativas repetidos';
  if (new Set(v.alternativas.map(a => a.texto.toLowerCase())).size !== 5) throw 'alternativas duplicadas';
  if (!ids.includes(v.correta)) throw 'correta deve ser o id de uma alternativa';
  return v;
}
function create(ctx) {
  const { keyring, db } = ctx; const B = db.bank, G = db.grading;
  const aadQ = id => 'q:' + id, aadK = id => 'k:' + id, aadI = id => 'i:' + id;
  const nextPos = () => (B.prepare('SELECT COALESCE(MAX(position),0)+1 p FROM questions').get().p);

  function insertQuestion(v, { source, actor, imageDataOverride }) {
    let imageId = null, imgMeta = null, mime, bytes;
    if (v.imagem) {
      if (v.imagem.svg && v.imagem.data) throw 'imagem: informe svg OU data';
      if (v.imagem.svg) { bytes = Buffer.from(sanitizeSvg(v.imagem.svg), 'utf8'); mime = 'image/svg+xml'; }
      else if (v.imagem.data) { bytes = Buffer.from(v.imagem.data.split(',')[1], 'base64'); mime = checkRaster(bytes); }
      else throw 'imagem sem svg/data';
      imageId = 'img_' + crypto.randomBytes(9).toString('base64url');
      imgMeta = { alt: v.imagem.alt || '', legenda: v.imagem.legenda || '' };
    }
    const payload = { assunto: v.assunto, origem: v.origem || '', enunciado: v.enunciado, imagem: imgMeta, codigo: v.codigo || null, formula: v.formula || null, alternativas: v.alternativas };
    const key = { correta: v.correta, resolucao: v.resolucao, formulas: v.formulas || [], explicacao: v.explicacao, referencias: v.referencias || [] };
    // grading primeiro; se a gravação do banco falhar, o gabarito órfão é removido
    G.prepare('INSERT INTO answer_keys(question_id,payload_enc) VALUES(?,?)').run(v.id, keyring.encryptJSON(key, aadK(v.id)));
    try {
      tx(B, () => {
        if (imageId) B.prepare('INSERT INTO images(id,mime,sha256,data_enc) VALUES(?,?,?,?)').run(imageId, mime, crypto.createHash('sha256').update(bytes).digest('hex'), keyring.encrypt(bytes, aadI(imageId)));
        B.prepare('INSERT INTO questions(id,disciplina,nivel,active,position,source,created_at,created_by,payload_enc,image_id) VALUES(?,?,?,?,?,?,?,?,?,?)')
          .run(v.id, v.disciplina, v.nivel, 1, nextPos(), source, ctx.now(), actor ? actor.id : null, keyring.encryptJSON(payload, aadQ(v.id)), imageId);
      });
    } catch (e) { G.prepare('DELETE FROM answer_keys WHERE question_id=?').run(v.id); throw e; }
  }
  // importação em lote: valida TUDO antes; aceita as válidas e relata as rejeitadas (como no app original)
  function importBatch(input, actor, source = 'import') {
    let list;
    if (input && typeof input === 'object' && !Array.isArray(input) && Object.keys(input).some(k => !['versao', 'titulo', 'questoes'].includes(k))) throw E.bad('Campo não permitido no arquivo.', 'validation_error');
    list = Array.isArray(input) ? input : input && input.questoes;
    if (!Array.isArray(list) || !list.length || list.length > 500) throw E.bad('Formato esperado: lista de questões ou { "questoes": [...] } (1 a 500).', 'validation_error');
    const accepted = [], rejected = [];
    const exists = new Set(B.prepare('SELECT id FROM questions').all().map(r => r.id));
    list.forEach((q, i) => {
      try {
        const v = validateQuestion(q);
        if (exists.has(v.id)) throw `id “${v.id}” já existe`;
        insertQuestion(v, { source, actor }); exists.add(v.id); accepted.push(v.id);
      } catch (e) { rejected.push(`#${i + 1} (${q && typeof q.id === 'string' ? q.id.slice(0, 32) : 'sem id'}): ${typeof e === 'string' ? e : e.message}`); }
    });
    return { imported: accepted, rejected };
  }
  const rows = (onlyActive) => B.prepare(`SELECT * FROM questions ${onlyActive ? 'WHERE active=1' : ''} ORDER BY position`).all();
  function publicOf(row) {
    const p = keyring.decryptJSON(row.payload_enc, aadQ(row.id));
    return { id: row.id, disciplina: row.disciplina, nivel: row.nivel, assunto: p.assunto, origem: p.origem, enunciado: p.enunciado,
      imagem: p.imagem ? { alt: p.imagem.alt, legenda: p.imagem.legenda } : null, codigo: p.codigo, formula: p.formula, alternativas: p.alternativas };
  }
  const getRow = id => B.prepare('SELECT * FROM questions WHERE id=?').get(id);
  const getKey = qid => { const r = G.prepare('SELECT payload_enc FROM answer_keys WHERE question_id=?').get(qid); return r ? keyring.decryptJSON(r.payload_enc, aadK(qid)) : null; };
  function image(qid) {
    const r = getRow(qid); if (!r || !r.image_id) return null;
    const im = B.prepare('SELECT * FROM images WHERE id=?').get(r.image_id);
    return { mime: im.mime, bytes: keyring.decrypt(im.data_enc, aadI(im.id)) };
  }
  const stats = () => {
    const all = B.prepare('SELECT disciplina,nivel,active FROM questions').all();
    return { total: all.length, ativas: all.filter(r => r.active).length,
      porNivel: Object.fromEntries(NIVEIS.map(n => [n, all.filter(r => r.active && r.nivel === n).length])),
      porDisciplina: all.filter(r => r.active).reduce((a, r) => (a[r.disciplina] = (a[r.disciplina] || 0) + 1, a), {}) };
  };
  const setActive = (qid, active) => { const r = B.prepare('UPDATE questions SET active=? WHERE id=?').run(active ? 1 : 0, qid); if (!Number(r.changes)) throw E.notFound(); };
  const adminView = row => Object.assign(publicOf(row), { ativa: !!row.active, fonte: row.source, chave: getKey(row.id) });
  return { importBatch, rows, publicOf, getKey, image, stats, setActive, getRow, adminView, validateQuestion, BATCH, QSCHEMA, NIVEIS };
}
module.exports = { create, validateQuestion, QSCHEMA, NIVEIS };

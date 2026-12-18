'use strict';
const { T } = require('../services/validate');
const { E } = require('../http/errors');
const rbac = require('../rbac');

function register(ctx) {
  const { route, exam: X, RAW } = ctx;
  const P = { auth: 'full', perm: 'exam:take' };
  route('GET', '/api/exam/status', P, c => X.candidateStatus(c.cur.user));
  route('POST', '/api/exam/start', Object.assign({ write: true, limit: 'write' }, P), c => ({ attempt: X.state(X.start(c.cur.user, c.ip)) }));
  route('GET', '/api/exam/attempts/:id', P, c => {
    let a = X.ownAttempt(c.cur.user, c.params.id, c.ip);
    if (a.status === 'em_andamento' && a.deadline_at && ctx.now() > a.deadline_at) a = X.finishBy(a, 'tempo', c.cur.user, c.ip);
    if (a.status === 'em_andamento') return { attempt: X.state(a) };
    return { attempt: { id: a.id, status: a.status, startedAt: a.started_at, closedAt: a.closed_at, closeReason: a.close_reason, released: X.isReleased(a) } };
  });
  route('PUT', '/api/exam/attempts/:id/answers/:qid', Object.assign({}, P, { limit: 'answer', body: T.obj({ alt: T.optNull(T.str({ re: /^[A-Za-z0-9]{1,4}$/ })), marked: T.opt(T.bool()), seq: T.int({ min: 1, max: 1e9 }) }) }), c => {
    const a = X.ownAttempt(c.cur.user, c.params.id, c.ip);
    return X.saveAnswer(a, c.params.qid, c.body, c.cur.user, c.ip);
  });
  route('POST', '/api/exam/attempts/:id/events', Object.assign({}, P, { limit: 'event', body: T.obj({ type: T.str({ max: 30 }) }) }), c => { X.clientEvent(X.ownAttempt(c.cur.user, c.params.id, c.ip), c.body.type); });
  route('POST', '/api/exam/attempts/:id/finish', P, c => {
    const a = X.finishBy(X.ownAttempt(c.cur.user, c.params.id, c.ip), 'manual', c.cur.user, c.ip);
    return { attempt: { id: a.id, status: a.status, closedAt: a.closed_at, released: X.isReleased(a) } };
  });
  route('GET', '/api/exam/attempts/:id/result', P, c => ({ result: X.candidateResult(X.ownAttempt(c.cur.user, c.params.id, c.ip), c.cur.user, c.ip) }));
  route('GET', '/api/exam/attempts/:id/images/:qid', P, c => {
    const a = X.ownAttempt(c.cur.user, c.params.id, c.ip);
    if (a.status !== 'em_andamento' && !(a.status === 'encerrada' && X.isReleased(a))) throw E.forbidden();
    const im = X.imageFor(a, c.params.qid); return sendImage(c, im);
  });
  function sendImage(c, im) {
    c.res.writeHead(200, { 'Content-Type': im.mime, 'Content-Length': im.bytes.length, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline; filename="figura"' });
    c.res.end(im.bytes); return RAW;
  }
  ctx.sendImage = sendImage;
}
module.exports = { register };

'use strict';
class HttpError extends Error { constructor(status, code, message, extra) { super(message || code); this.status = status; this.code = code; this.extra = extra; } }
const E = {
  bad: (m = 'Requisição inválida.', code = 'bad_request', extra) => new HttpError(400, code, m, extra),
  unauth: (m = 'Autenticação necessária.') => new HttpError(401, 'unauthenticated', m),
  forbidden: (m = 'Acesso negado.', code = 'forbidden') => new HttpError(403, code, m),
  notFound: (m = 'Não encontrado.') => new HttpError(404, 'not_found', m),
  conflict: (m, code = 'conflict') => new HttpError(409, code, m),
  tooMany: (m = 'Muitas requisições. Tente novamente mais tarde.', retry) => new HttpError(429, 'rate_limited', m, retry ? { retryAfter: retry } : undefined),
};
module.exports = { HttpError, E };

'use strict';
const rbac = require('../rbac');
const { T } = require('../services/validate');
const { E } = require('../http/errors');

function register(ctx) {
  const { route, accounts: A } = ctx;
  const brief = (c) => ({ id: c.user.id, role: c.user.role, nome: c.user.nome, login: c.user.login, perms: rbac.permsOf(c.user.role), mustChangePw: c.user.mustChangePw, mfa: c.user.mfa });
  const sess = (s) => ({ kind: s.kind, csrf: s.csrf });
  const pass = T.str({ min: 1, max: 256, trim: false });

  route('GET', '/api/auth/me', { auth: 'public' }, c => {
    if (!c.cur) return { user: null };
    return { user: brief(c), session: { kind: c.cur.session.kind, csrf: c.cur.session.csrf, expiresAt: c.cur.session.expires_at, idleMs: c.cur.session.idle_ms, stepUpUntil: c.cur.session.stepup_until }, serverNow: ctx.now() };
  });
  route('POST', '/api/auth/login', { auth: 'public', limit: 'login', body: T.obj({ login: T.str({ min: 1, max: 100 }), password: pass }) }, async c => {
    const r = ctx.lim.loginId.hit('id:' + ctx.keyring.blind('login', String(c.body.login).toLowerCase()));
    if (!r.ok) { ctx.audit.log({ action: 'security.rate_limited', outcome: 'deny', ip: c.ip, detail: { route: 'login_id' } }); throw E.tooMany(undefined, r.retryAfter); }
    const { session } = await A.login({ login: c.body.login, password: c.body.password, ip: c.ip, ua: c.meta.ua });
    // sessão anterior (se houver) é encerrada: nunca reaproveitar token antes do login
    if (c.cur) A.revoke(c.cur.hash, 'relogin');
    c.setSession(session); return { status: session.kind, csrf: session.csrf };
  });
  route('POST', '/api/auth/logout', { auth: ['pending_mfa', 'pending_pw', 'pending_enroll', 'full'] }, c => {
    A.revoke(c.cur.hash, 'logout'); ctx.audit.log({ actor: { id: c.cur.user.id, role: c.role }, action: 'auth.logout', ip: c.ip }); c.clearCookie = true;
  });
  route('POST', '/api/auth/mfa/verify', { auth: ['pending_mfa'], limit: 'mfa', body: T.obj({ code: T.opt(T.str({ re: /^\d{6}$/ })), recoveryCode: T.opt(T.str({ min: 8, max: 20 })) }) }, c => {
    if (!c.body.code === !c.body.recoveryCode) throw E.bad('Informe o código ou um código de recuperação.', 'validation_error');
    const s = A.mfaVerify(c.cur, c.body, c.meta); c.setSession(s); return { status: s.kind, csrf: s.csrf };
  });
  route('POST', '/api/auth/mfa/enroll/start', { auth: ['pending_enroll'], limit: 'mfa' }, c => A.enrollStart(c.cur));
  route('POST', '/api/auth/mfa/enroll/confirm', { auth: ['pending_enroll'], limit: 'mfa', body: T.obj({ code: T.str({ re: /^\d{6}$/ }) }) }, c => {
    const r = A.enrollConfirm(c.cur, c.body.code, c.meta); c.setSession(r.session); return { status: r.session.kind, csrf: r.session.csrf, recoveryCodes: r.recoveryCodes };
  });
  route('POST', '/api/auth/password', { auth: ['pending_pw', 'full'], limit: 'mfa', body: T.obj({ current: pass, next: pass }) }, async c => {
    const s = await A.changePassword(c.cur, { current: c.body.current, next: c.body.next }, c.meta); c.setSession(s); return { status: s.kind, csrf: s.csrf };
  });
  route('POST', '/api/auth/stepup', { auth: 'full', limit: 'mfa', body: T.obj({ password: pass, code: T.opt(T.str({ re: /^\d{6}$/ })) }) }, c => A.stepUp(c.cur, c.body, c.meta));
  route('GET', '/api/auth/sessions', { auth: 'full' }, c => ({ items: A.listSessions(c.cur.user.id).map(s => Object.assign(s, { current: s.public_id === c.cur.session.public_id })) }));
  route('DELETE', '/api/auth/sessions/:id', { auth: 'full' }, c => { A.revokeByPublicId(c.cur.user.id, c.params.id); ctx.audit.log({ actor: { id: c.cur.user.id, role: c.role }, action: 'session.revoke', ip: c.ip }); });
  route('POST', '/api/auth/sessions/revoke-others', { auth: 'full' }, c => { A.revokeAll(c.cur.user.id, 'revoke_others', c.cur.hash); ctx.audit.log({ actor: { id: c.cur.user.id, role: c.role }, action: 'session.revoke_others', ip: c.ip }); });
}
module.exports = { register };

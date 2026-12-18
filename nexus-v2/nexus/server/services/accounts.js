'use strict';
const crypto = require('node:crypto');
const rbac = require('../rbac');
const pw = require('../crypto/passwords');
const totp = require('../crypto/totp');
const { token, sha256, id: newId, tempPassword } = require('../crypto/tokens');
const { checkPassword } = require('./validate');
const { E } = require('../http/errors');
const { tx } = require('../db/open');

const LOGIN_RE = /^[a-z0-9._@+-]{3,80}$/;
const GENERIC = 'Credenciais inválidas ou conta temporariamente bloqueada.';

function create(ctx) {
  const { keyring, db, cfg } = ctx; const D = db.app;
  const pepper = keyring.derive('pepper');
  const aad = (f, id) => `u:${f}:${id}`;
  let dummyHash = null;
  const dummy = async () => { dummyHash ||= await pw.hashPassword(pepper, 'dummy-' + crypto.randomBytes(8).toString('hex'), cfg.argon); return dummyHash; };
  const normLogin = l => { const s = String(l ?? '').trim().toLowerCase(); if (!LOGIN_RE.test(s)) throw E.bad('Login inválido (3–80 caracteres: letras, números, . _ @ + -).', 'validation_error'); return s; };
  const loginIdx = l => keyring.blind('login', l);

  const view = r => ({ id: r.id, role: r.role, login: keyring.decryptStr(r.login_enc, aad('login', r.id)), nome: keyring.decryptStr(r.name_enc, aad('name', r.id)),
    status: r.status, mfa: !!r.totp_enabled, mustChangePw: !!r.must_change_pw, createdAt: r.created_at, lastLoginAt: r.last_login_at, locked: r.locked_until > ctx.now() });
  const byId = id => D.prepare('SELECT * FROM users WHERE id=?').get(id);
  const byLogin = l => D.prepare('SELECT * FROM users WHERE login_idx=?').get(loginIdx(l));
  const minLen = role => rbac.isStaff(role) ? 14 : 12;

  // ───────── usuários ─────────
  async function createUser({ role, nome, login, password }, actor) {
    if (!rbac.ROLES.includes(role)) throw E.bad('Função inválida.', 'validation_error');
    if (!actor || !rbac.canManage(actor.role, role)) throw E.forbidden('Sem permissão para criar esta função.');
    login = normLogin(login);
    if (byLogin(login)) throw E.conflict('Já existe um usuário com este login.', 'login_taken');
    let temp = null;
    if (!password) { temp = tempPassword(); password = temp; }
    else { const err = checkPassword(password, { min: minLen(role), login, name: nome }); if (err) throw E.bad(err, 'weak_password'); }
    const id = newId('u_'), now = ctx.now(), hash = await pw.hashPassword(pepper, password, cfg.argon);
    D.prepare('INSERT INTO users(id,role,login_idx,login_enc,name_enc,pw_hash,must_change_pw,created_at,created_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id, role, loginIdx(login), keyring.encrypt(login, aad('login', id)), keyring.encrypt(nome, aad('name', id)), hash, 1, now, actor.id, now);
    return { id, login, role, tempPassword: temp };
  }
  function list({ role, q, limit = 50, offset = 0 }) {
    let rows = D.prepare(`SELECT * FROM users ${role ? 'WHERE role=?' : ''} ORDER BY created_at DESC`).all(...(role ? [role] : []));
    let v = rows.map(view); if (q) { const t = q.toLowerCase(); v = v.filter(u => (u.nome + ' ' + u.login).toLowerCase().includes(t)); }
    return { total: v.length, items: v.slice(offset, offset + Math.min(limit, 200)) };
  }
  function update(id, patch, actor) {
    const r = byId(id); if (!r) throw E.notFound();
    if (!rbac.canManage(actor.role, r.role) || r.id === actor.id && (patch.status || patch.role)) throw E.forbidden('Sem permissão sobre este usuário.');
    if (patch.role && (actor.role !== 'superadmin' || !rbac.ROLES.includes(patch.role))) throw E.forbidden('Somente o superadministrador altera funções.');
    const lastSuper = () => r.role === 'superadmin' && Number(D.prepare("SELECT COUNT(*) c FROM users WHERE role='superadmin' AND status='active'").get().c) <= 1;
    if ((patch.status === 'disabled' || (patch.role && patch.role !== 'superadmin')) && lastSuper()) throw E.conflict('Não é possível remover o último superadministrador.', 'last_superadmin');
    tx(D, () => {
      if (patch.nome) D.prepare('UPDATE users SET name_enc=?,updated_at=? WHERE id=?').run(keyring.encrypt(patch.nome, aad('name', id)), ctx.now(), id);
      if (patch.status) D.prepare('UPDATE users SET status=?,updated_at=? WHERE id=?').run(patch.status, ctx.now(), id);
      if (patch.role) D.prepare('UPDATE users SET role=?,updated_at=? WHERE id=?').run(patch.role, ctx.now(), id);
      if (patch.status === 'disabled' || patch.role) revokeAll(id, patch.role ? 'role_changed' : 'disabled');
    });
    return view(byId(id));
  }
  async function adminResetPassword(id, actor) {
    const r = byId(id); if (!r) throw E.notFound();
    if (!rbac.canManage(actor.role, r.role) || r.id === actor.id) throw E.forbidden('Sem permissão sobre este usuário.');
    const temp = tempPassword(), hash = await pw.hashPassword(pepper, temp, cfg.argon);
    D.prepare('UPDATE users SET pw_hash=?,must_change_pw=1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').run(hash, ctx.now(), id);
    revokeAll(id, 'password_reset'); return { tempPassword: temp };
  }
  function adminResetMfa(id, actor) {
    const r = byId(id); if (!r) throw E.notFound();
    if (!rbac.canManage(actor.role, r.role) || r.id === actor.id) throw E.forbidden('Sem permissão sobre este usuário.');
    tx(D, () => { D.prepare('UPDATE users SET totp_enc=NULL,totp_pending_enc=NULL,totp_enabled=0,totp_last_step=0,updated_at=? WHERE id=?').run(ctx.now(), id); D.prepare('DELETE FROM recovery_codes WHERE user_id=?').run(id); });
    revokeAll(id, 'mfa_reset');
  }

  // ───────── sessões ─────────
  const uaHash = ua => sha256(String(ua || '').slice(0, 300)).slice(0, 16);
  function createSession(user, kind, mfaOk, { ip, ua }) {
    const t = token(32), now = ctx.now(), staff = rbac.isStaff(user.role);
    const pending = kind !== 'full';
    const idle = pending ? cfg.sess.pendingTtl : (staff ? cfg.sess.staffIdle : cfg.sess.candIdle);
    const abs = pending ? cfg.sess.pendingTtl : (staff ? cfg.sess.staffAbs : cfg.sess.candAbs);
    const csrf = token(24), pub = newId('s_');
    D.prepare('INSERT INTO sessions(id_hash,public_id,user_id,kind,csrf,created_at,last_seen,idle_ms,expires_at,ip_hash,ua_hash,mfa_ok) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(sha256(t), pub, user.id, kind, csrf, now, now, idle, now + abs, ctx.ipHash(ip), uaHash(ua), mfaOk ? 1 : 0);
    return { token: t, csrf, kind, maxAgeSec: Math.floor(abs / 1000) };
  }
  function revoke(idHash, reason) { D.prepare('UPDATE sessions SET revoked_at=?,revoked_reason=? WHERE id_hash=? AND revoked_at IS NULL').run(ctx.now(), reason, idHash); }
  function revokeAll(userId, reason, exceptHash) {
    D.prepare('UPDATE sessions SET revoked_at=?,revoked_reason=? WHERE user_id=? AND revoked_at IS NULL AND id_hash IS NOT ?').run(ctx.now(), reason, userId, exceptHash || null);
  }
  // carrega e valida a sessão a partir do token do cookie
  function loadSession(tok, { ua }) {
    if (!tok || typeof tok !== 'string' || tok.length > 100) return null;
    const h = sha256(tok), s = D.prepare('SELECT * FROM sessions WHERE id_hash=?').get(h); if (!s) return null;
    const now = ctx.now();
    if (s.revoked_at || now >= s.expires_at || now - s.last_seen >= s.idle_ms) { if (!s.revoked_at) revoke(h, now >= s.expires_at ? 'expired' : 'idle'); return null; }
    if (s.ua_hash !== uaHash(ua)) { revoke(h, 'ua_mismatch'); ctx.audit.log({ actor: { id: s.user_id, role: null }, action: 'session.hijack_suspected', outcome: 'deny', detail: { reason: 'ua_mismatch' } }); return null; }
    const u = byId(s.user_id); if (!u || u.status !== 'active') { revoke(h, 'user_inactive'); return null; }
    if (now - s.last_seen > 10000) D.prepare('UPDATE sessions SET last_seen=? WHERE id_hash=?').run(now, h);
    return { session: s, user: u, hash: h };
  }
  const listSessions = userId => D.prepare('SELECT public_id,kind,created_at,last_seen,expires_at,id_hash FROM sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY last_seen DESC').all(userId, ctx.now()).map(({ id_hash, ...r }) => r);
  function revokeByPublicId(userId, pub, reason = 'user_revoked') {
    const r = D.prepare('UPDATE sessions SET revoked_at=?,revoked_reason=? WHERE user_id=? AND public_id=? AND revoked_at IS NULL').run(ctx.now(), reason, userId, pub);
    if (!Number(r.changes)) throw E.notFound();
  }

  // ───────── login / MFA ─────────
  function nextKind(u, mfaOk) {
    const staff = rbac.isStaff(u.role);
    if (staff && u.totp_enabled && !mfaOk) return 'pending_mfa';
    if (u.must_change_pw) return 'pending_pw';
    if (staff && !u.totp_enabled) return 'pending_enroll';
    return 'full';
  }
  function registerFailure(u) {
    const n = u.failed_count + 1, L = cfg.lockout; let lock = 0;
    if (n >= L.maxFails) lock = ctx.now() + Math.min(L.baseMs * 2 ** (n - L.maxFails), L.maxMs);
    D.prepare('UPDATE users SET failed_count=?,locked_until=? WHERE id=?').run(n, lock, u.id);
    return lock;
  }
  async function login({ login: l, password, ip, ua }) {
    let lg; try { lg = normLogin(l); } catch { await pw.verifyPassword(pepper, String(password), await dummy()); throw E.unauth(GENERIC); }
    const u = byLogin(lg); const hash = u ? u.pw_hash : await dummy();
    const locked = u && u.locked_until > ctx.now();
    const ok = await pw.verifyPassword(pepper, String(password ?? ''), hash);
    if (!u || locked || u.status !== 'active' || !ok) {
      if (u && !locked && u.status === 'active') {
        const lock = registerFailure(u);
        ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.login', outcome: 'fail', ip, detail: { reason: lock ? 'locked_out' : 'bad_password' } });
      } else ctx.audit.log({ actor: u ? { id: u.id, role: u.role } : null, action: 'auth.login', outcome: 'fail', ip, detail: { reason: !u ? 'unknown_user' : locked ? 'locked' : 'disabled' } });
      throw E.unauth(GENERIC);
    }
    D.prepare('UPDATE users SET failed_count=0,locked_until=0,last_login_at=? WHERE id=?').run(ctx.now(), u.id);
    if (pw.needsRehash(u.pw_hash, cfg.argon)) D.prepare('UPDATE users SET pw_hash=? WHERE id=?').run(await pw.hashPassword(pepper, password, cfg.argon), u.id);
    const kind = nextKind(u, false), s = createSession(u, kind, false, { ip, ua });
    ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.login', outcome: 'ok', ip, detail: { kind } });
    return { user: u, session: s };
  }
  function transition(cur, u, mfaOk, meta, reason) { // novo token a cada mudança de privilégio (anti fixação de sessão)
    revoke(cur.hash, reason); return createSession(u, nextKind(u, mfaOk), mfaOk, meta);
  }
  function mfaVerify(cur, { code, recoveryCode }, meta) {
    const u = cur.user;
    if (cur.session.mfa_attempts >= 5) { revoke(cur.hash, 'mfa_attempts'); registerFailure(u); throw E.unauth('Muitas tentativas. Faça login novamente.'); }
    let ok = false;
    if (code) {
      const step = totp.verifyTotp(keyring.decrypt(u.totp_enc, aad('totp', u.id)), code, ctx.now(), u.totp_last_step);
      if (step) { D.prepare('UPDATE users SET totp_last_step=? WHERE id=?').run(step, u.id); ok = true; }
    } else if (recoveryCode) {
      const h = keyring.mac('recovery', String(recoveryCode).replace(/[\s-]/g, '').toUpperCase());
      const r = D.prepare('UPDATE recovery_codes SET used_at=? WHERE user_id=? AND code_hash=? AND used_at IS NULL').run(ctx.now(), u.id, h);
      ok = Number(r.changes) === 1;
    }
    if (!ok) {
      D.prepare('UPDATE sessions SET mfa_attempts=mfa_attempts+1 WHERE id_hash=?').run(cur.hash);
      ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.mfa', outcome: 'fail', ip: meta.ip });
      throw E.unauth('Código inválido.');
    }
    ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.mfa', outcome: 'ok', ip: meta.ip, detail: { kind: recoveryCode ? 'recovery' : 'totp' } });
    return transition(cur, u, true, meta, 'mfa_done');
  }
  function enrollStart(cur) {
    const u = cur.user, secret = totp.newSecret();
    D.prepare('UPDATE users SET totp_pending_enc=? WHERE id=?').run(keyring.encrypt(secret, aad('totp', u.id)), u.id);
    return { secret: totp.base32(secret), otpauth: totp.otpauth(secret, keyring.decryptStr(u.login_enc, aad('login', u.id))) };
  }
  function enrollConfirm(cur, code, meta) {
    const u = byId(cur.user.id); if (!u.totp_pending_enc) throw E.bad('Inicie o cadastro do segundo fator primeiro.', 'no_enroll');
    const secret = keyring.decrypt(u.totp_pending_enc, aad('totp', u.id));
    const step = totp.verifyTotp(secret, code, ctx.now(), 0); if (!step) throw E.bad('Código inválido. Confira o horário do dispositivo.', 'bad_code');
    const codes = Array.from({ length: 10 }, () => totp.base32(crypto.randomBytes(7)).slice(0, 10));
    tx(D, () => {
      D.prepare('UPDATE users SET totp_enc=?,totp_pending_enc=NULL,totp_enabled=1,totp_last_step=? WHERE id=?').run(keyring.encrypt(secret, aad('totp', u.id)), step, u.id);
      D.prepare('DELETE FROM recovery_codes WHERE user_id=?').run(u.id);
      for (const c of codes) D.prepare('INSERT INTO recovery_codes(user_id,code_hash) VALUES(?,?)').run(u.id, keyring.mac('recovery', c));
    });
    ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.mfa_enroll', outcome: 'ok', ip: meta.ip });
    return { session: transition({ ...cur, user: byId(u.id) }, byId(u.id), true, meta, 'mfa_enrolled'), recoveryCodes: codes.map(c => c.slice(0, 5) + '-' + c.slice(5)) };
  }
  async function changePassword(cur, { current, next }, meta) {
    const u = byId(cur.user.id);
    if (!(await pw.verifyPassword(pepper, current, u.pw_hash))) { ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.password_change', outcome: 'fail', ip: meta.ip }); throw E.unauth('Senha atual incorreta.'); }
    const v = view(u), err = checkPassword(next, { min: minLen(u.role), login: v.login, name: v.nome }); if (err) throw E.bad(err, 'weak_password');
    if (await pw.verifyPassword(pepper, next, u.pw_hash)) throw E.bad('A nova senha deve ser diferente da atual.', 'same_password');
    D.prepare('UPDATE users SET pw_hash=?,must_change_pw=0,pw_changed_at=?,updated_at=? WHERE id=?').run(await pw.hashPassword(pepper, next, cfg.argon), ctx.now(), ctx.now(), u.id);
    revokeAll(u.id, 'password_changed', cur.hash);
    ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.password_change', outcome: 'ok', ip: meta.ip });
    const fresh = byId(u.id); return transition({ ...cur, user: fresh }, fresh, !!cur.session.mfa_ok, meta, 'pw_changed');
  }
  async function stepUp(cur, { password, code }, meta) {
    const u = byId(cur.user.id);
    if (cur.session.mfa_attempts >= 5) { revoke(cur.hash, 'stepup_attempts'); throw E.unauth('Muitas tentativas. Faça login novamente.'); }
    let ok = await pw.verifyPassword(pepper, password, u.pw_hash);
    if (ok && rbac.isStaff(u.role)) {
      const step = code ? totp.verifyTotp(keyring.decrypt(u.totp_enc, aad('totp', u.id)), code, ctx.now(), u.totp_last_step) : null;
      if (step) D.prepare('UPDATE users SET totp_last_step=? WHERE id=?').run(step, u.id); else ok = false;
    }
    if (!ok) { D.prepare('UPDATE sessions SET mfa_attempts=mfa_attempts+1 WHERE id_hash=?').run(cur.hash); ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.stepup', outcome: 'fail', ip: meta.ip }); throw E.unauth('Senha ou código incorretos (se acabou de usar um código, aguarde o próximo).'); }
    const until = ctx.now() + cfg.sess.stepUp;
    D.prepare('UPDATE sessions SET stepup_until=?,mfa_attempts=0 WHERE id_hash=?').run(until, cur.hash);
    ctx.audit.log({ actor: { id: u.id, role: u.role }, action: 'auth.stepup', outcome: 'ok', ip: meta.ip });
    return { until };
  }
  return { createUser, list, update, adminResetPassword, adminResetMfa, view, byId, byLogin, normLogin, revoke, revokeAll, loadSession, listSessions, revokeByPublicId,
    login, mfaVerify, enrollStart, enrollConfirm, changePassword, stepUp, nextKind, createSession, minLen };
}
module.exports = { create, GENERIC };

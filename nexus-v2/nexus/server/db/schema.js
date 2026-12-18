'use strict';
// Três bancos SQLite separados (menor privilégio / separação de funções):
//   bank.db     enunciados e figuras (cifrados) — o que o candidato pode receber
//   grading.db  gabarito, resoluções, fórmulas, explicações (cifrados) — só o backend de correção lê
//   app.db      usuários, sessões, tentativas, auditoria
exports.BANK = `
CREATE TABLE IF NOT EXISTS questions(
  id TEXT PRIMARY KEY, disciplina TEXT NOT NULL, nivel TEXT NOT NULL CHECK(nivel IN('intermediaria','dificil','muito_dificil')),
  active INTEGER NOT NULL DEFAULT 1, position INTEGER NOT NULL, source TEXT NOT NULL, created_at INTEGER NOT NULL, created_by TEXT,
  payload_enc TEXT NOT NULL, image_id TEXT);
CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY, mime TEXT NOT NULL, sha256 TEXT NOT NULL, data_enc TEXT NOT NULL);
`;
exports.GRADING = `
CREATE TABLE IF NOT EXISTS answer_keys(question_id TEXT PRIMARY KEY, payload_enc TEXT NOT NULL);
`;
exports.APP = `
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN('superadmin','admin','corretor','fiscal','candidato')),
  login_idx TEXT NOT NULL UNIQUE, login_enc TEXT NOT NULL, name_enc TEXT NOT NULL,
  pw_hash TEXT NOT NULL, must_change_pw INTEGER NOT NULL DEFAULT 1, pw_changed_at INTEGER,
  totp_enc TEXT, totp_pending_enc TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0, totp_last_step INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','disabled')),
  failed_count INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, created_by TEXT, updated_at INTEGER NOT NULL, last_login_at INTEGER);
CREATE TABLE IF NOT EXISTS recovery_codes(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, code_hash TEXT NOT NULL, used_at INTEGER, PRIMARY KEY(user_id, code_hash));
CREATE TABLE IF NOT EXISTS sessions(
  id_hash TEXT PRIMARY KEY, public_id TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, csrf TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
  idle_ms INTEGER NOT NULL, expires_at INTEGER NOT NULL, ip_hash TEXT, ua_hash TEXT, mfa_ok INTEGER NOT NULL DEFAULT 0,
  stepup_until INTEGER NOT NULL DEFAULT 0, revoked_at INTEGER, revoked_reason TEXT, mfa_attempts INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT);
CREATE TABLE IF NOT EXISTS attempts(
  id TEXT PRIMARY KEY, candidate_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK(status IN('em_andamento','encerrada','anulada')),
  started_at INTEGER NOT NULL, deadline_at INTEGER, closed_at INTEGER, close_reason TEXT,
  layout_enc TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, result_enc TEXT, seal TEXT,
  released INTEGER NOT NULL DEFAULT 0, released_at INTEGER, released_by TEXT,
  flags INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER, deleted_by TEXT, note TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS ux_attempt_active ON attempts(candidate_id) WHERE status='em_andamento';
CREATE INDEX IF NOT EXISTS ix_attempt_cand ON attempts(candidate_id);
CREATE TABLE IF NOT EXISTS answers(
  attempt_id TEXT NOT NULL REFERENCES attempts(id), question_id TEXT NOT NULL, answer_enc TEXT, marked INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
  PRIMARY KEY(attempt_id, question_id));
CREATE TABLE IF NOT EXISTS attempt_events(id INTEGER PRIMARY KEY AUTOINCREMENT, attempt_id TEXT NOT NULL, type TEXT NOT NULL, at INTEGER NOT NULL, source TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_events_attempt ON attempt_events(attempt_id);
CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor_id TEXT, actor_role TEXT, action TEXT NOT NULL,
  target_type TEXT, target_id TEXT, outcome TEXT NOT NULL, ip_hash TEXT, detail TEXT, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_log é append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_log é append-only'); END;
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

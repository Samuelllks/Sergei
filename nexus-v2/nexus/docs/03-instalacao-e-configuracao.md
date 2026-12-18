# 03 — Instalação e configuração

Requisitos: Node ≥ 22.13 (testado em 22.23.5). Sem `npm install` (zero dependências).

```bash
# desenvolvimento
NEXUS_ENV=development npm run dev          # KEK de desenvolvimento em .dev-secrets/ (ignorada pelo git)
npm run cli -- create-superadmin --login admin.exemplo --name "Fulano" --password-stdin
npm run seed                                # importa as 35 questões (authoring/seed)
npm test                                    # 59 testes
NODE_PATH=<playwright> npm run test:e2e     # requer Playwright/Chromium
npm run audit:deps
```
No primeiro acesso o superadmin troca a senha (≥ 14 caracteres) e cadastra o autenticador TOTP (digitar a chave manualmente; não há QR) e guarda os 10 códigos de recuperação. Candidatos são criados no painel; a prova nasce **fechada** e só abre por ação de admin.

Variáveis: ver `deploy/nexus.env.example`. CLI: `npm run cli` lista os comandos (unlock-user, reset-mfa, reset-password, rotate-keys, rotate-kek, backup, verify-backup, restore, prune-backups, audit-verify, audit-purge, restore-attempt, purge-deleted, gen-key).

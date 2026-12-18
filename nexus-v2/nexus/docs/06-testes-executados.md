# 06 — Testes efetivamente executados

Ambiente: Node 22.23.5, Chromium/Playwright, sem rede. Resultado da última execução completa: **`npm test` → 59 testes, 59 aprovados, 0 falhas; E2E → 21 verificações aprovadas.** `npm run audit:deps` → 0 dependências de terceiros.

## Os 12 cenários obrigatórios
| # | Cenário | Como foi testado | Resultado |
|---|---------|------------------|-----------|
| 1 | Candidato descobrir o gabarito | Inspeção de todas as respostas da API (chaves proibidas), arquivos públicos/rotas, código-fonte do navegador, E2E em 17 respostas; dados em disco sem texto claro | Não vazou |
| 2 | Acessar painel admin | Matriz papel × endpoint (~100 verificações), 401 sem sessão, candidato → 403 | Bloqueado |
| 3 | Alterar a própria nota | Campos extras/mass assignment ignorados; nota calculada só no servidor; selo HMAC detecta adulteração direta no banco | Bloqueado/detectado |
| 4 | Ver resultado de outros | IDOR entre candidatos → 404 + auditoria | Bloqueado |
| 5 | Manipular tempo | Relógio injetável no servidor; envio após prazo recusado; sweeper encerra expiradas | Bloqueado |
| 6 | APIs restritas | Mesma matriz RBAC, headers forjados (`X-Role` etc.) | Bloqueado |
| 7 | Alterar permissões | Escalada de privilégio, step-up exigido, último superadmin protegido | Bloqueado |
| 8 | Burlar autenticação | SQLi nos campos, erros genéricos, lockout, rate-limit, MFA (limite de tentativas, replay), fixação, UA, expiração, revogação, CSRF/Origin | Bloqueado |
| 9 | Respostas duplicadas | `seq` repetido/antigo, finalização idempotente, tentativas simultâneas | Bloqueado |
| 10 | Recuperar sigilo pelo navegador | E2E: sem localStorage/sessionStorage/cookie legível, sem gabarito após encerrar sem liberação | Não recuperável |
| 11 | Falhas de importação | 18 vetores maliciosos (path/URL, SVG com script/entidades, `__proto__`, data URL, 413) | Rejeitados |
| 12 | Arquivos internos | Path traversal, dotfiles, symlink, extensão fora da lista, Host inválido (421, via socket cru) | Bloqueado |

Adicionais: vetor RFC 9106 (Argon2id), RFC 6238 (TOTP), AES-GCM com AAD/adulteração, rotação de chaves, backup/restore/adulteração/KEK errada, trilha de auditoria append-only + detecção de adulteração, permissões 0600/0700, varredura estática (SQL interpolado revisado, sem eval/innerHTML/storage, nenhum segredo em `public/`), recusa de configuração de produção insegura, XSS armazenado (nome malicioso renderizado como texto, sem violação de CSP/Trusted Types).

## Não executado / limites do que foi testado
- `npm audit` (sem rede; mitigado por não haver dependências).
- Teste de carga/DoS real, pentest externo, fuzzing extensivo, TLS real ponta a ponta (testado só em HTTP local + cabeçalhos; HSTS/cookies Secure dependem do deploy com TLS).
- Restauração em ambiente de produção e failover.

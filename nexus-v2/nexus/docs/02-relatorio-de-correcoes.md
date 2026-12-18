# 02 — Relatório de correções e arquitetura

## Arquitetura nova
Backend Node (≥ 22.13) **sem dependências de terceiros** (rede indisponível no ambiente de construção; menos superfície de cadeia de suprimentos). Front em módulos ES sem `innerHTML`.

```
navegador ──TLS1.3──> [proxy] ──> server/ (HTTP) ──> bank.db     (questões cifradas + imagens)
                                                 ├─> grading.db  (gabarito/resolução cifrados)
                                                 └─> app.db      (usuários, sessões, tentativas, auditoria)
chaves: KEK (arquivo/variável fora do diretório de dados) → keyring.json (DEKs embrulhadas, diretório separado)
```

## Criptografia (só primitivas padrão; nada inventado)
- **AES-256-GCM** em repouso, envelope: KEK → DEKs versionadas; cada campo com IV aleatório e **AAD** (`q:<id>`, `k:<id>`, …) — troca de registros é detectada.
- **Argon2id** (RFC 9106) para senhas: m=19456 KiB, t=2, p=1 (mínimo OWASP), PHC string, *pepper* HMAC, rehash automático. Node 22 não possui `crypto.argon2`; foi implementado em JS e **validado contra o vetor de teste oficial da RFC 9106 §5.3**. Se o Node tiver `crypto.argon2` (≥ 24.7) ele é usado.
- **TOTP** RFC 6238 (vetor oficial testado), anti-replay, 10 códigos de recuperação de uso único (armazenados com hash).
- Derivação HKDF para: índice cego de login, pepper, HMAC de auditoria, selo de tentativa, chave de backup.
- **Rotação**: `rotate-keys` (nova DEK + recifragem de tudo), `rotate-kek` (re-embrulho do keyring).
- TLS 1.3: nativo (`minVersion: TLSv1.3`) ou proxy confiável.

## Controle de acesso
RBAC: superadmin, admin, corretor, fiscal, candidato. Hierarquia (`canManage`), proteção do último superadmin, MFA obrigatório para equipe, *step-up* (senha + TOTP novo, 5 min) para operações críticas (liberar resultados/gabarito, exportar, mudar papéis, importar banco, rotacionar chaves etc.).

## Prova
Servidor sorteia/embaralha questões e alternativas, controla prazo, exige `seq` crescente (anti-replay), finalização idempotente e transacional com selo HMAC, tentativa única ativa por candidato (índice parcial), liberação de resultado: `bloqueada` (padrão) / `imediata` / `apos_encerramento_geral`. Gabarito nunca é enviado antes da liberação.

## Importação
Esquema estrito (chaves desconhecidas rejeitadas, `__proto__` incluso), ≤ 8 MB, ≤ 500 questões, SVG reconstruído por lista de permissão, raster por *magic bytes*/estrutura ≤ 1 MB.

## Preservado
35 questões (MAT 6, ELE 6, ADA 4, JS 5, HTML 3, CPP 5, ROB 6; 7/18/10 por nível), 18 figuras SVG, fórmulas, códigos, cronômetro, embaralhamento, painel admin, resultados, importação/exportação, layout e identidade visual (verificado por E2E e capturas).
O gerador autoral está em `authoring/` (contém gabarito em texto claro: **nunca implantar nem publicar**).

# 01 — Relatório de vulnerabilidades (auditoria do projeto original)

Escopo: `exame-nexus.zip` original (SPA 100 % cliente: `index.html`, `js/app.js`, `css/style.css`, `data/questoes.json|js`, `src/*`).
Método: leitura integral do código + verificação do que é entregue ao navegador. Severidade: CRÍTICA / ALTA / MÉDIA / BAIXA.

| # | Sev. | Achado | Evidência | Correção (ver doc 02) |
|---|------|--------|-----------|-----------------------|
| V1 | CRÍTICA | **Gabarito, resolução, fórmulas e explicações públicos**: `data/questoes.json` e `data/questoes.js` são servidos a qualquer visitante e contêm `correta`, `resolucao`, `explicacao`, `formulas`, `referencias` das 35 questões. | Basta abrir a URL do arquivo. | Banco e gabarito em bancos distintos, cifrados (AES-256-GCM); candidato só recebe enunciado/alternativas; correção só no servidor. |
| V2 | CRÍTICA | **PIN do admin padrão `admin`** e guardado em `localStorage` (`nexus.pin.v1`); qualquer um lê/altera pelo DevTools. | Código de `app.js`. | PIN removido. Contas com Argon2id, MFA TOTP obrigatório para equipe, RBAC com 5 papéis. Não existe credencial padrão; o 1º superadmin é criado por CLI. |
| V3 | CRÍTICA | **Correção e nota no navegador**: o candidato pode alterar `localStorage`/JS e forjar nota. | Notas e tentativas em `localStorage`. | Correção, nota e selo de integridade (HMAC) no servidor. |
| V4 | CRÍTICA | **Sem autenticação/autorização real**: painel admin é só uma tela escondida; resultados de todos ficam no navegador. | — | Sessões no servidor, RBAC verificado em toda rota, IDOR → 404 + auditoria. |
| V5 | ALTA | **Cronômetro no cliente** (`Date.now()`): relógio/DevTools alteram o tempo. | — | Prazo e relógio no servidor; envio após o prazo é recusado. |
| V6 | ALTA | **Importação aceita `imagem.arquivo` arbitrário** (caminho/URL): leitura de arquivos internos/requisições externas, SVG com script. | — | Esquema estrito; `arquivo`/URLs rejeitados; SVG reconstruído por lista de permissão (fail-closed); raster validado por estrutura. |
| V7 | ALTA | **Resultados e tentativas persistidos sem cifra/sem controle** (localStorage), sem LGPD (retenção, exportação restrita). | — | Dados pessoais cifrados em repouso, resultados privados por padrão, exportação só com permissão + step-up + auditoria, CSV com proteção contra injeção de fórmula. |
| V8 | ALTA | **Sem cabeçalhos de segurança/CSP**; scripts e estilos inline; sem proteção a clickjacking. | — | CSP estrita (`script-src 'self'`, Trusted Types), HSTS, nosniff, frame-ancestors, COOP/CORP, Referrer-Policy, Permissions-Policy. |
| V9 | MÉDIA | Sem proteção a força bruta, CSRF, fixação/sequestro de sessão (não havia sessão). | — | Bloqueio progressivo, rate-limit por IP/login, CSRF + Origin + Sec-Fetch-Site, cookie `__Host-` HttpOnly/Secure/SameSite=Strict, token de sessão novo em cada elevação. |
| V10 | MÉDIA | Sem trilha de auditoria. | — | Log de auditoria append-only com cadeia HMAC, sem dados pessoais/segredos. |
| V11 | MÉDIA | Sem backup, retenção ou restauração. | — | Backups cifrados automáticos, verificação, restauração em diretório vazio, poda. |
| V12 | BAIXA | Renderização via `textContent` (já resistente a XSS) — mantida; sem `innerHTML` na nova versão (testado). | — | — |

Todas as CRÍTICAS e ALTAS foram corrigidas e cobertas por testes executados (doc 05).

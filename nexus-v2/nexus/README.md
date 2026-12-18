# EXAME NEXUS v2 — versão blindada

Sistema de avaliação com backend seguro (Node ≥ 22.13, sem dependências). 35 questões, 7 disciplinas, cronômetro, embaralhamento, painel admin, resultados e importação/exportação preservados; correção e gabarito exclusivamente no servidor.

Documentação (`docs/`): 01 vulnerabilidades · 02 correções/arquitetura · 03 instalação · 04 produção · 05 backup/recuperação · 06 testes executados · 07 riscos residuais. Deploy: `deploy/`.

Início rápido: `NEXUS_ENV=development npm run dev` → crie o superadmin com `npm run cli -- create-superadmin ...` → `npm run seed`. Testes: `npm test`.
`authoring/` contém o banco **em texto claro**: não implantar.

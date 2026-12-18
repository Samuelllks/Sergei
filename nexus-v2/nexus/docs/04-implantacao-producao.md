# 04 — Implantação em produção

1. Servidor Linux atualizado, Node ≥ 22.13 com patches de segurança em dia. Usuário dedicado `nexus` sem shell.
2. Copie o projeto **sem** `authoring/`, `test*/`, `.dev-secrets/`, `var/` para `/opt/nexus` (somente leitura para o usuário `nexus`). *Importe o banco pela CLI antes de removê-lo do servidor (ou rode o seed de outra máquina).*
3. Diretórios: `/var/lib/nexus/{data,keys}` e `/var/backups/nexus` (0700, dono `nexus`). Coloque `keys` e backups em volumes/hosts distintos de `data`.
4. KEK: `node server/cli.js gen-key --out /etc/nexus/master.key` (0400). **Guarde cópia offline em cofre separado** — sem ela, dados e backups são irrecuperáveis.
5. `/etc/nexus/nexus.env` a partir de `deploy/nexus.env.example` (0600). Em produção o servidor **recusa iniciar** sem origem https, TLS/proxy, KEK e Argon2 ≥ mínimo.
6. TLS 1.3: `deploy/nginx.conf` (ou TLS nativo via `NEXUS_TLS_CERT/KEY`). Configure `NEXUS_TRUST_PROXY=1` apenas se houver exatamente um proxy confiável que sobrescreve `X-Forwarded-For`. Exponha só 443; a porta 8443 fica em loopback.
7. `deploy/nexus.service` → `systemctl enable --now nexus`.
8. `create-superadmin`, importe o banco, crie contas, teste login/MFA, **abra a prova só no momento certo**.
9. Firewall, monitoramento de disco/CPU (Argon2id usa ~19 MiB por hash e é limitado a 2 simultâneos), alerta em `audit-verify` com falha.
10. Rotina: `audit-verify` diário; `rotate-keys` periódico (ex.: semestral ou após suspeita); teste de restauração mensal.

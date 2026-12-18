# 05 — Backup e recuperação

- **Automático**: a cada `NEXUS_BACKUP_EVERY_H` h (padrão 6), `VACUUM INTO` dos 3 bancos + `keyring.json`, cifrado com AES-256-GCM (chave HKDF(KEK, salt)), verificado (`integrity_check`) e podado (`KEEP_DAYS` 30, mínimo 7 mantidos).
- **Manual**: `npm run cli -- backup` · `verify-backup --file X` · `prune-backups`.
- **Cópia externa**: `deploy/backup-cron.example`.
- **Restauração** (nunca sobre dados vivos):
  1. `systemctl stop nexus`
  2. `set -a; . /etc/nexus/nexus.env; set +a; node --disable-warning=ExperimentalWarning server/cli.js restore --file <backup> --to /var/lib/nexus/restore` (o destino precisa estar vazio; roda `integrity_check`).
  3. Revise e mova `data/` e `keys/` restaurados para os diretórios de produção; `audit-verify`; `systemctl start nexus`.
- **KEK**: backups só abrem com a KEK que os cifrou. Após `rotate-kek` **mantenha a KEK antiga** enquanto existirem backups antigos.
- **Exclusão acidental**: tentativas apagadas são *soft delete* (`restore-attempt --id`); remoção definitiva só por `purge-deleted --yes`.
- **Teste de restauração**: executado de forma automatizada em `test/data.test.js` (restaura, adultera → falha, KEK errada → falha). Faça também ensaio real mensal.

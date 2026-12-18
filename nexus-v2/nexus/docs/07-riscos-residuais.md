# 07 — Riscos residuais (honestos)

O sistema **não é “100 % seguro”**. Riscos conhecidos:

1. **Comprometimento do host/root**: quem lê memória do processo ou a KEK obtém tudo. Sem KMS/HSM em nuvem (apenas arquivo/variável); recomenda-se KMS externo em produção de alto risco.
2. **SQLite não tem usuários de banco**: o isolamento entre `bank.db`/`grading.db`/`app.db` é por arquivo, permissões do SO e cifra de campos. Para múltiplas instâncias/segregação forte, migrar para PostgreSQL com papéis distintos.
3. **Instância única**: rate-limit e bloqueio de IP em memória (o bloqueio de conta é persistente).
4. **Argon2id em JS puro** no Node 22 (validado pelo vetor RFC, mas mais lento e sem auditoria independente); Node ≥ 24.7 usa a implementação nativa.
5. `node:sqlite` é **experimental** no Node 22.
6. Imagens raster são validadas por estrutura, não recodificadas.
7. Cadastro TOTP por chave manual (sem QR); perda do autenticador exige `reset-mfa` por CLI.
8. Eventos de monitoramento (troca de aba, colar etc.) são reportados pelo navegador: **indicativos**, não prova. O sistema não impede foto da tela, consulta externa ou combinação entre candidatos.
9. Dependência de manter Node/SO atualizados e a KEK guardada/escrowed: perdê-la = perda irrecuperável.
10. Sem pentest independente; recomenda-se um antes de uso em exame de alto impacto.
11. TLS é terminado no proxy na configuração recomendada; sua configuração é responsabilidade da implantação.

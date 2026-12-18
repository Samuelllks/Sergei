'use strict';
const { createApp } = require('./app');
(async () => {
  const app = createApp(); const { cfg, log } = app.ctx;
  const server = await app.listen();
  app.startJobs(); app.ctx.exam.sweep();
  const a = server.address();
  log.info('listening', { addr: `${a.address}:${a.port}`, tls: !!(cfg.tlsCert && cfg.tlsKey), mode: cfg.mode, origin: cfg.publicOrigin });
  if (cfg.mode !== 'production') log.warn('MODO DESENVOLVIMENTO — não use em produção (chave-mestra local, cookies sem Secure).');
  if (Number(app.ctx.db.app.prepare("SELECT COUNT(*) c FROM users WHERE role='superadmin'").get().c) === 0) log.warn('Nenhum superadministrador cadastrado. Execute: npm run cli -- create-superadmin --login <login> --name "<nome>"');
  const stop = async sig => { log.info('shutdown', { sig }); await app.close(); process.exit(0); };
  process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'));
})().catch(e => { console.error('Falha ao iniciar:', e.message); process.exit(1); });

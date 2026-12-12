import { BUNDLED_CONTENT, classicLanguages } from '@hq/content';
import { DEFAULT_TIMING } from './room';
import { startServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const server = await startServer({
  port,
  allowedOrigins,
  timing: DEFAULT_TIMING,
  content: BUNDLED_CONTENT,
  log: (event, data) => console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data })),
});

console.log(
  `Babelgram szerver fut: http://localhost:${server.port} (ws: /ws), tartalom: ${BUNDLED_CONTENT.contentVersion}, Classic nyelvek: ${classicLanguages(BUNDLED_CONTENT).join(', ')}`,
);

const shutdown = () => {
  void server.close().then(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

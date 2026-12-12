import { BUNDLED_SEED } from '@hq/content';
import { DEFAULT_TIMING } from './room.js';
import { startServer } from './server.js';

const port = Number(process.env.PORT ?? 8787);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const server = await startServer({
  port,
  allowedOrigins,
  timing: DEFAULT_TIMING,
  content: BUNDLED_SEED,
  log: (event, data) => console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data })),
});

console.log(
  `Akasztófa Bajnokság szerver fut: http://localhost:${server.port} (ws: /ws), tartalom: ${BUNDLED_SEED.contentVersion}, ${BUNDLED_SEED.puzzles.length} feladvány`,
);

const shutdown = () => {
  void server.close().then(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

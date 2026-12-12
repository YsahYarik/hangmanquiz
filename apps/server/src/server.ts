import { createServer, type IncomingMessage, type Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { parseClientMessage } from '@hq/protocol';
import { Hub, type ClientConn, type HubOptions } from './hub.js';

export interface ServerOptions extends HubOptions {
  port: number;
  /** Engedélyezett Origin fejlécek. Üres: minden origin engedélyezett (fejlesztés). */
  allowedOrigins?: string[];
  /** Másodpercenként ennyi üzenet engedélyezett kapcsolatonként. */
  rateLimitPerSec?: number;
}

export interface RunningServer {
  hub: Hub;
  http: Server;
  port: number;
  close(): Promise<void>;
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const hub = new Hub(opts);
  const http = createServer((req, res) => {
    if (req.url === '/healthz' || req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, contentVersion: opts.content.contentVersion, ...hub.stats() }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Akasztófa Bajnokság szerver. WebSocket: /ws\n');
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const allowed = new Set(opts.allowedOrigins ?? []);

  http.on('upgrade', (req: IncomingMessage, socket, head) => {
    const path = (req.url ?? '').split('?')[0];
    const origin = req.headers.origin;
    if (path !== '/ws' || (allowed.size > 0 && origin && !allowed.has(origin))) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  const alive = new WeakMap<WebSocket, boolean>();
  const limit = opts.rateLimitPerSec ?? 20;

  wss.on('connection', (ws: WebSocket) => {
    alive.set(ws, true);
    let windowStart = Date.now();
    let count = 0;
    const conn: ClientConn = {
      session: null,
      send(msg) {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
      close() {
        ws.close(4000, 'replaced');
      },
    };
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', (data, isBinary) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > limit) {
        if (count === limit + 1) conn.send({ t: 'error', code: 'rate_limited', message: 'Túl sok kérés.' });
        return;
      }
      if (isBinary) return;
      const msg = parseClientMessage(data.toString());
      if (!msg) {
        conn.send({ t: 'error', code: 'bad_message', message: 'Érvénytelen üzenet.' });
        return;
      }
      hub.handle(conn, msg);
    });
    ws.on('close', () => hub.disconnected(conn));
    ws.on('error', () => ws.terminate());
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
    hub.sweep();
  }, 25_000);

  await new Promise<void>((resolve) => http.listen(opts.port, resolve));
  const address = http.address();
  const port = typeof address === 'object' && address ? address.port : opts.port;

  return {
    hub,
    http,
    port,
    async close() {
      clearInterval(heartbeat);
      for (const room of [...hub.rooms.values()]) room.dispose();
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}

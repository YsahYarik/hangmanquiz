import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { PROTOCOL_VERSION, type ServerMessage } from '@hq/protocol';
import { startServer, type RunningServer } from '../src/server.js';
import { content } from './helpers.js';

let server: RunningServer;

beforeAll(async () => {
  server = await startServer({
    port: 0,
    content,
    timing: {
      preludeMs: 30,
      revealMs: 20,
      roundEndMs: 30,
      tickMs: () => 120,
      hostGraceMs: 200,
      abandonMs: 500,
      idleAfterEndMs: 2000,
    },
  });
});
afterAll(() => server.close());

class Client {
  ws: WebSocket;
  msgs: ServerMessage[] = [];
  private waiters: { pred: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[] = [];
  constructor() {
    this.ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    this.ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMessage;
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => (w.pred(m) ? (w.resolve(m), false) : true));
    });
  }
  async open() {
    await new Promise((r) => this.ws.once('open', r));
    return this;
  }
  send(m: object) {
    this.ws.send(JSON.stringify(m));
  }
  wait<T extends ServerMessage['t']>(t: T, pred: (m: Extract<ServerMessage, { t: T }>) => boolean = () => true, ms = 3000) {
    const existing = this.msgs.find((m) => m.t === t && pred(m as never));
    if (existing) return Promise.resolve(existing as Extract<ServerMessage, { t: T }>);
    return new Promise<Extract<ServerMessage, { t: T }>>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout: ${t}`)), ms);
      this.waiters.push({
        pred: (m) => m.t === t && pred(m as never),
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m as never);
        },
      });
    });
  }
}

describe('WebSocket szerver', () => {
  it('health végpont', async () => {
    const res = await fetch(`http://localhost:${server.port}/healthz`);
    expect(await res.json()).toMatchObject({ ok: true, contentVersion: 'test' });
  });

  it('két kliens teljes meccset játszik valós socketen', async () => {
    const a = await new Client().open();
    const b = await new Client().open();
    a.send({ t: 'hello', protocolVersion: PROTOCOL_VERSION });
    b.send({ t: 'hello', protocolVersion: PROTOCOL_VERSION });
    await a.wait('welcome');
    await b.wait('welcome');
    a.send({ t: 'create_room', name: 'Anna', avatar: 'fox', config: { puzzleCount: 5 } });
    const { code } = await a.wait('joined');
    b.send({ t: 'join_room', code, name: 'Bence', avatar: 'owl' });
    await a.wait('state', (m) => m.room.state.players.length === 2);
    a.send({ t: 'start' });

    // Mindkét kliens minden tick-ben tippel, amíg vége nincs.
    const answered = new Set<string>();
    const autoplay = (c: Client, letters: string[]) => {
      c.ws.on('message', (d) => {
        const m = JSON.parse(d.toString()) as ServerMessage;
        if (m.t !== 'state' || m.room.state.phase !== 'tick' || !m.room.state.you?.canPick) return;
        const key = `${m.room.state.you.playerId}:${m.room.state.roundIndex}:${m.room.state.tickNo}`;
        if (answered.has(key)) return;
        answered.add(key);
        const ch = letters.find((l) => !m.room.state.usedChars.includes(l)) ?? 'Z';
        c.send({ t: 'pick', char: ch, tickNo: m.room.state.tickNo, actionId: key });
      });
    };
    autoplay(a, ['A', 'B']);
    autoplay(b, ['B', 'A']);

    const end = await a.wait('state', (m) => m.room.state.phase === 'matchEnd', 8000);
    expect(end.room.state.endReason).toBe('completed');
    expect(end.room.state.standings).toHaveLength(2);
    expect(a.msgs.some((m) => m.t === 'pick_ack')).toBe(true);
    a.ws.close();
    b.ws.close();
  });

  it('érvénytelen üzenetre hibát ad, idegen útvonalat elutasít', async () => {
    const c = await new Client().open();
    c.ws.send('nem json');
    expect((await c.wait('error')).code).toBe('bad_message');
    c.ws.close();
    const bad = new WebSocket(`ws://localhost:${server.port}/mas`);
    await expect(new Promise((_, rej) => bad.once('error', rej))).rejects.toBeTruthy();
  });
});

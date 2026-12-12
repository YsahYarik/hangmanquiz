import type { ServerMessage, RoomSnapshot } from '@hq/protocol';
import { parseClientMessage } from '@hq/protocol';
import type { ScoreTable } from '@hq/engine';
import { HU_ALPHABET } from '@hq/engine';
import type { GameContent } from '@hq/content';
import { Hub, type ClientConn } from '../src/hub';
import type { Timing } from '../src/room';

export const scoreTable: ScoreTable = {
  version: 't',
  scores: Object.fromEntries(HU_ALPHABET.map((c) => [c, 1])),
};

export const content: GameContent = {
  contentVersion: 'test',
  minCategorySize: 1,
  scoreTables: { hu: scoreTable, en: scoreTable },
  classicExtra: {
    hu: [
      { id: 'p1', category: 'MOVIE', text: 'ABA' },
      { id: 'p2', category: 'MOVIE', text: 'ABA' },
      { id: 'p3', category: 'MOVIE', text: 'ABA' },
      { id: 'p4', category: 'MOVIE', text: 'ABA' },
      { id: 'p5', category: 'MOVIE', text: 'ABA' },
    ],
  },
  concepts: {
    contentVersion: 't',
    helperLabels: { director: { hu: 'Rendező', en: 'Director' }, equivalent: { hu: 'A te nyelveden', en: 'In your language' } },
    concepts: [
      { id: 'c1', category: 'PROVERB', helper: { type: 'equivalent' }, variants: { hu: { text: 'ABA' }, en: { text: 'BAB' } }, status: 'draft', verify: [] },
    ],
  },
};

export const timing: Timing = {
  preludeMs: 3000,
  revealMs: 1500,
  roundEndMs: 5000,
  tickMs: (c) => c.tickSeconds * 1000,
  hostGraceMs: 15_000,
  abandonMs: 60_000,
  idleAfterEndMs: 600_000,
};

export class FakeConn implements ClientConn {
  session: ClientConn['session'] = null;
  inbox: ServerMessage[] = [];
  closed = false;
  constructor(private hub: Hub) {}
  send(msg: ServerMessage) {
    this.inbox.push(structuredClone(msg));
  }
  close() {
    this.closed = true;
  }
  /** Üzenet küldése a hubnak a valós ellenőrzésen át. */
  emit(msg: object) {
    const parsed = parseClientMessage(JSON.stringify(msg));
    if (!parsed) throw new Error('bad test message');
    this.hub.handle(this, parsed);
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> | undefined {
    for (let i = this.inbox.length - 1; i >= 0; i--) {
      const m = this.inbox[i]!;
      if (m.t === t) return m as Extract<ServerMessage, { t: T }>;
    }
    return undefined;
  }
  get room(): RoomSnapshot {
    const s = this.last('state');
    if (!s) throw new Error('no state');
    return s.room;
  }
  get token(): string {
    return this.last('welcome')!.sessionToken;
  }
}

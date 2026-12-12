import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION } from '@hq/protocol';
import { Hub } from '../src/hub';
import { content, FakeConn, timing } from './helpers';

let hub: Hub;

beforeEach(() => {
  vi.useFakeTimers();
  hub = new Hub({ timing, content, rng: () => 0 });
});
afterEach(() => {
  for (const r of hub.rooms.values()) r.dispose();
  vi.useRealTimers();
});

function client(token?: string): FakeConn {
  const c = new FakeConn(hub);
  c.emit({ t: 'hello', protocolVersion: PROTOCOL_VERSION, ...(token ? { sessionToken: token } : {}) });
  return c;
}

function twoPlayers(config: object = { puzzleCount: 5 }) {
  const host = client();
  host.emit({ t: 'create_room', name: 'Anna', avatar: 'fox', config });
  const code = host.last('joined')!.code;
  const bob = client();
  bob.emit({ t: 'join_room', code: code.toLowerCase(), name: 'Bence', avatar: 'owl' });
  return { host, bob, code };
}

describe('szoba és lobby', () => {
  it('létrehozás, csatlakozás kisbetűs kóddal, közös állapot', () => {
    const { host, bob, code } = twoPlayers();
    expect(code).toMatch(/^[A-Z0-9]{4}$/);
    expect(host.room.state.players.map((p) => p.name)).toEqual(['Anna', 'Bence']);
    expect(bob.room.state.you?.playerId).toBe(bob.last('joined')!.playerId);
    expect(bob.room.state.hostId).toBe(host.last('joined')!.playerId);
  });

  it('trágár nevet elutasít, ismeretlen kódra hibát ad', () => {
    const c = client();
    c.emit({ t: 'create_room', name: 'K u r v a', avatar: 'fox' });
    expect(c.last('error')?.code).toBe('invalid_name');
    c.emit({ t: 'join_room', code: 'QQQQ', name: 'Ok', avatar: 'fox' });
    expect(c.last('error')?.code).toBe('room_not_found');
  });

  it('nem szervező nem indíthat, egyedül nem lehet indítani', () => {
    const host = client();
    host.emit({ t: 'create_room', name: 'Anna', avatar: 'fox' });
    host.emit({ t: 'start' });
    expect(host.last('error')?.code).toBe('not_enough_players');
    const bob = client();
    bob.emit({ t: 'join_room', code: host.last('joined')!.code, name: 'Bence', avatar: 'owl' });
    bob.emit({ t: 'start' });
    expect(bob.last('error')?.code).toBe('not_host');
  });
});

describe('időzített játékmenet', () => {
  it('prelude → tick → kiértékelés → reveal → következő ciklus, rejtett tippek', () => {
    const { host, bob } = twoPlayers();
    host.emit({ t: 'start' });
    expect(host.room.state.phase).toBe('prelude');
    expect(host.room.phaseEndsAt).not.toBeNull();
    vi.advanceTimersByTime(3000);
    expect(bob.room.state.phase).toBe('tick');
    const tickNo = bob.room.state.tickNo;

    bob.emit({ t: 'pick', char: 'b', tickNo, actionId: 'a1' });
    expect(bob.last('pick_ack')).toMatchObject({ actionId: 'a1', char: 'B' });
    // A szervező csak azt látja, hogy Bence tippelt, a betűt nem.
    const seen = host.room.state.players.find((p) => p.name === 'Bence')!;
    expect(seen.hasPicked).toBe(true);
    expect(JSON.stringify(host.room)).not.toContain('"pick":"B"');

    vi.advanceTimersByTime(10_000);
    const st = host.room.state;
    expect(st.phase).toBe('reveal');
    expect(st.usedChars).toEqual(['B']);
    expect(st.players.find((p) => p.name === 'Anna')!.lives).toBe(2); // nem tippelt
    expect(st.players.find((p) => p.name === 'Bence')!.score).toBe(1);
    vi.advanceTimersByTime(1500);
    expect(host.room.state.phase).toBe('tick');
  });

  it('akkor sem zár korán, ha mindenki tippelt: a határidőig módosítható a betű', () => {
    const { host, bob } = twoPlayers();
    host.emit({ t: 'start' });
    vi.advanceTimersByTime(3000);
    const t = host.room.state.tickNo;
    host.emit({ t: 'pick', char: 'B', tickNo: t, actionId: 'h' });
    bob.emit({ t: 'pick', char: 'Q', tickNo: t, actionId: 'b' });
    expect(host.room.state.phase).toBe('tick');
    bob.emit({ t: 'pick', char: 'X', tickNo: t, actionId: 'b2' });
    vi.advanceTimersByTime(10_000);
    expect(host.room.state.phase).toBe('reveal');
    expect(host.room.state.usedChars).toEqual(['B', 'X']);
  });

  it('feladványok között: ha mindenki megnyomta a „Jöhet” gombot, azonnal indul a következő', () => {
    const { host, bob } = twoPlayers({ puzzleCount: 5 });
    host.emit({ t: 'start' });
    vi.advanceTimersByTime(3000);
    const t = host.room.state.tickNo;
    host.emit({ t: 'pick', char: 'A', tickNo: t, actionId: 'h' });
    bob.emit({ t: 'pick', char: 'B', tickNo: t, actionId: 'b' });
    vi.advanceTimersByTime(10_000);
    expect(host.room.state.phase).toBe('roundEnd');
    host.emit({ t: 'ready_next' });
    expect(host.room.state.phase).toBe('roundEnd');
    expect(host.room.state.players.find((p) => p.name === 'Anna')!.readyNext).toBe(true);
    bob.emit({ t: 'ready_next' });
    expect(host.room.state.phase).toBe('prelude');
    expect(host.room.state.roundIndex).toBe(1);
  });

  it('feladványok között gombnyomás nélkül a várakozási idő végén továbblép', () => {
    const { host, bob } = twoPlayers({ puzzleCount: 5 });
    host.emit({ t: 'start' });
    vi.advanceTimersByTime(3000);
    const t = host.room.state.tickNo;
    host.emit({ t: 'pick', char: 'A', tickNo: t, actionId: 'h' });
    bob.emit({ t: 'pick', char: 'B', tickNo: t, actionId: 'b' });
    vi.advanceTimersByTime(10_000);
    expect(host.room.state.phase).toBe('roundEnd');
    vi.advanceTimersByTime(4999);
    expect(host.room.state.phase).toBe('roundEnd');
    vi.advanceTimersByTime(1);
    expect(host.room.state.phase).toBe('prelude');
  });

  it('elavult ciklusra küldött tippet elutasít actionId-val', () => {
    const { host, bob } = twoPlayers();
    host.emit({ t: 'start' });
    vi.advanceTimersByTime(3000);
    bob.emit({ t: 'pick', char: 'a', tickNo: 99, actionId: 'x' });
    expect(bob.last('error')).toMatchObject({ code: 'stale_tick', actionId: 'x' });
  });

  it('megfejtés után eredmény, majd a teljes meccs végén győztes és következő bajnokság', () => {
    const { host, bob } = twoPlayers({ puzzleCount: 5 });
    host.emit({ t: 'start' });
    const solveRound = () => {
      vi.advanceTimersByTime(3000);
      for (const ch of ['A', 'B']) {
        if (host.room.state.phase !== 'tick') break;
        const t = host.room.state.tickNo;
        host.emit({ t: 'pick', char: ch, tickNo: t, actionId: `h${t}` });
        bob.emit({ t: 'pick', char: ch === 'A' ? 'B' : 'A', tickNo: t, actionId: `b${t}` });
        if (host.room.state.phase === 'tick') vi.advanceTimersByTime(10_000);
        if ((host.room.state.phase as string) === 'reveal') vi.advanceTimersByTime(1500);
      }
    };
    solveRound();
    expect(host.room.state.phase).toBe('roundEnd');
    expect(host.room.state.lastRoundEnd).toBe('solved');
    // Mindkét betű a első ciklusban felfedődik, a megfejtés teljes.
    expect(host.room.state.puzzle?.mask.every((c) => c.char !== null)).toBe(true);
    vi.advanceTimersByTime(5000);
    for (let r = 1; r < 5; r++) {
      solveRound();
      if (host.room.state.phase === 'roundEnd') vi.advanceTimersByTime(5000);
    }
    const end = host.room.state;
    expect(end.phase).toBe('matchEnd');
    expect(end.endReason).toBe('completed');
    expect(end.winners.length).toBeGreaterThan(0);

    bob.emit({ t: 'stay_for_next', stays: true });
    host.emit({ t: 'start_next' });
    expect(host.room.matchNo).toBe(2);
    expect(host.room.state.phase).toBe('lobby');
    expect(bob.room.state.players.map((p) => p.name)).toEqual(['Anna', 'Bence']);
    expect(bob.room.state.players.every((p) => p.score === 0)).toBe(true);
  });
});

describe('kapcsolat és szervezés', () => {
  it('újracsatlakozás munkamenet-tokennel ugyanabba a helyre', () => {
    const { host, bob } = twoPlayers();
    host.emit({ t: 'start' });
    vi.advanceTimersByTime(3000);
    const bobId = bob.last('joined')!.playerId;
    hub.disconnected(bob);
    expect(host.room.state.players.find((p) => p.id === bobId)!.presence).toBe('disconnected');
    const again = client(bob.token);
    expect(again.last('joined')).toMatchObject({ playerId: bobId, role: 'player' });
    expect(again.room.state.players.find((p) => p.id === bobId)!.presence).toBe('connected');
  });

  it('a szervező 15 mp türelmi idő után adódik át, visszatérésnél nem', () => {
    const { host, bob } = twoPlayers();
    const hostId = host.last('joined')!.playerId;
    hub.disconnected(host);
    vi.advanceTimersByTime(10_000);
    const back = client(host.token);
    vi.advanceTimersByTime(10_000);
    expect(back.room.state.hostId).toBe(hostId);

    hub.disconnected(back);
    vi.advanceTimersByTime(15_000);
    expect(bob.room.state.hostId).toBe(bob.last('joined')!.playerId);
    expect(bob.last('notice')?.kind).toBe('you_are_host');
  });

  it('kifejezett kilépésnél azonnali szervezőátadás', () => {
    const { host, bob } = twoPlayers();
    host.emit({ t: 'leave' });
    expect(host.last('left')).toBeDefined();
    expect(bob.room.state.hostId).toBe(bob.last('joined')!.playerId);
  });

  it('eltávolított játékos nem térhet vissza ebbe a meccsbe', () => {
    const { host, bob, code } = twoPlayers();
    host.emit({ t: 'start' });
    host.emit({ t: 'remove_player', playerId: bob.last('joined')!.playerId });
    expect(bob.last('notice')?.kind).toBe('removed');
    bob.emit({ t: 'join_room', code, name: 'Bence', avatar: 'owl' });
    expect(bob.last('error')?.code).toBe('removed');
  });

  it('a kijelző nem foglal helyet és nem lát tippet', () => {
    const { host, bob, code } = twoPlayers();
    const tv = client();
    tv.emit({ t: 'watch_room', code });
    expect(tv.last('joined')).toMatchObject({ role: 'display', playerId: null });
    expect(tv.room.state.players).toHaveLength(2);
    expect(tv.room.state.you).toBeNull();
    host.emit({ t: 'start' });
    vi.advanceTimersByTime(3000);
    bob.emit({ t: 'pick', char: 'A', tickNo: tv.room.state.tickNo, actionId: 'z' });
    expect(JSON.stringify(tv.room)).not.toContain('"pick":"A"');
  });

  it('ha mindenki távozik, 60 mp után a szoba megszűnik', () => {
    const { host, bob, code } = twoPlayers();
    host.emit({ t: 'start' });
    hub.disconnected(host);
    hub.disconnected(bob);
    vi.advanceTimersByTime(59_000);
    expect(hub.rooms.has(code)).toBe(true);
    vi.advanceTimersByTime(2_000);
    expect(hub.rooms.has(code)).toBe(false);
  });

  it('inaktív játékos két kihagyott feladvány után kiesik, figyelmeztetés az első után', () => {
    const { host, bob } = twoPlayers({ puzzleCount: 5, lives: 1 });
    host.emit({ t: 'start' });
    const bobId = bob.last('joined')!.playerId;
    const playRound = () => {
      vi.advanceTimersByTime(3000);
      // Anna végig jó betűt tippel, Bence semmit.
      for (const ch of ['A', 'B']) {
        if (host.room.state.phase !== 'tick') break;
        host.emit({ t: 'pick', char: ch, tickNo: host.room.state.tickNo, actionId: ch });
        vi.advanceTimersByTime(10_000);
        if ((host.room.state.phase as string) === 'reveal') vi.advanceTimersByTime(1500);
      }
    };
    playRound();
    expect(bob.room.state.you?.afkWarning).toBe(true);
    vi.advanceTimersByTime(5000);
    playRound();
    // A kiléptetett, pont nélküli játékos lekerül a listáról; szabad helyre visszatérhet.
    expect(host.room.state.players.find((p) => p.id === bobId)).toBeUndefined();
    expect(host.room.state.afkKickedLastRound).toEqual([bobId]);
    expect(host.inbox.some((m) => m.t === 'notice' && m.kind === 'afk_kicked')).toBe(true);
  });

  it('protokollverzió-eltérésnél hibát ad', () => {
    const c = new FakeConn(hub);
    c.emit({ t: 'hello', protocolVersion: 999 });
    expect(c.last('error')?.code).toBe('protocol_mismatch');
  });
});

describe('Babelgram mód', () => {
  it('a szervező Babelgram módot állít, a feladványok a nyelvkészletből jönnek, mindenki a saját nyelvén kap segítséget', () => {
    const host = client();
    host.emit({ t: 'create_room', name: 'Anna', avatar: 'fox', lang: 'hu' });
    const code = host.last('joined')!.code;
    const bob = client();
    bob.emit({ t: 'join_room', code, name: 'Bob', avatar: 'owl', lang: 'en' });
    host.emit({ t: 'update_config', config: { mode: 'babelgram', languages: ['hu', 'en'], puzzleCount: 5 } });
    expect(host.room.state.config.mode).toBe('babelgram');
    host.emit({ t: 'start' });
    const st = host.room.state;
    expect(st.puzzleCount).toBe(1); // a teszttartalomban egy fogalom van
    const lang = st.puzzle!.lang;
    expect(['hu', 'en']).toContain(lang);
    // A saját nyelvű segítség a feladvány nyelvén nincs (szólásnál az lenne a megfejtés).
    const hostHelper = host.room.state.puzzle!.helper;
    const bobHelper = bob.room.state.puzzle!.helper;
    if (lang === 'hu') {
      expect(bobHelper!.lang).toBe('en');
      expect(hostHelper!.lang).toBe('en'); // tartalék: angol
    } else {
      expect(hostHelper!.lang).toBe('hu');
    }
  });

  it('a welcome üzenet felsorolja a Classic nyelveket', () => {
    const c = client();
    expect(c.last('welcome')!.classicLangs).toEqual(['hu']);
  });
});

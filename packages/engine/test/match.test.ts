import { describe, expect, it } from 'vitest';
import {
  advanceAfterRound,
  allPicked,
  closeByHost,
  createMatch,
  createNextMatch,
  disconnectPlayer,
  EngineError,
  joinPlayer,
  leavePlayer,
  maskText,
  normalizeChar,
  openTick,
  publicView,
  removePlayer,
  requestPause,
  resolveTick,
  resume,
  seededRng,
  selectPuzzles,
  setStaysForNext,
  standings,
  startMatch,
  submitPick,
  updateConfig,
  winners,
  type MatchState,
  type Puzzle,
  type ScoreTable,
} from '../src/index';

const SCORES: ScoreTable = {
  version: 'test',
  scores: {
    A: 1, Á: 3, B: 3, C: 5, D: 3, E: 1, É: 3, F: 4, G: 2, H: 3, I: 2, Í: 6, J: 4, K: 1, L: 1,
    M: 2, N: 2, O: 2, Ó: 5, Ö: 6, Ő: 8, P: 4, Q: 8, R: 3, S: 2, T: 4, U: 4, Ú: 7, Ü: 5, Ű: 8,
    V: 3, W: 8, X: 7, Y: 7, Z: 5,
  },
};

const ALMA: Puzzle = { id: 'p1', category: 'TEST', text: 'ALMA', helper: { label: 'Hely', value: 'OTTHON' } };
const KERT: Puzzle = { id: 'p2', category: 'TEST', text: 'KERT' };
const GYOGY: Puzzle = { id: 'p3', category: 'TEST', text: 'Gyógy-tea!' };

const rng = seededRng(42);
const P = (id: string) => ({ id, name: id.toUpperCase(), avatar: 'fox' });

function setup(puzzles: Puzzle[] = [ALMA, KERT], extra: string[] = ['b'], config = {}): MatchState {
  const s = createMatch({ host: P('a'), scoreTables: { hu: SCORES }, contentVersion: 'test', config });
  for (const id of extra) joinPlayer(s, P(id));
  startMatch(s, 'a', puzzles);
  openTick(s);
  return s;
}

function player(s: MatchState, id: string) {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new Error('no player ' + id);
  return p;
}

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof EngineError) return e.code;
    throw e;
  }
  return undefined;
}

describe('pontozás és élet', () => {
  it('azonos jó betűért mindenki teljes pontot kap', () => {
    const s = setup(undefined, ['b', 'c', 'd']);
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'a', 1);
    submitPick(s, 'c', 'L', 1);
    submitPick(s, 'd', 'Z', 1);
    const r = resolveTick(s, rng);
    expect(player(s, 'a').score).toBe(2); // A=1 × 2 előfordulás
    expect(player(s, 'b').score).toBe(2);
    expect(player(s, 'c').score).toBe(1);
    expect(player(s, 'd').score).toBe(0);
    expect(player(s, 'd').lives).toBe(2);
    expect(r.newChars.sort()).toEqual(['A', 'L', 'Z']);
    expect(maskText(ALMA.text, new Set(s.usedChars)).map((c) => c.char ?? '_').join('')).toBe('AL_A');
  });

  it('a kimaradt tipp életet vesz el', () => {
    const s = setup();
    submitPick(s, 'a', 'A', 1);
    const r = resolveTick(s, rng);
    expect(player(s, 'b').lives).toBe(2);
    expect(r.outcomes.find((o) => o.playerId === 'b')).toMatchObject({ pick: null, livesDelta: -1, points: 0 });
  });

  it('a kapcsolatszakadás miatt kimaradt tipp is életet vesz el, a hely foglalt marad', () => {
    const s = setup();
    disconnectPlayer(s, 'b');
    submitPick(s, 'a', 'A', 1);
    resolveTick(s, rng);
    expect(player(s, 'b').lives).toBe(2);
    expect(player(s, 'b').presence).toBe('disconnected');
  });

  it('helper-only találat: felfed a helperben, 0 pont, −1 élet', () => {
    const s = setup();
    submitPick(s, 'a', 'T', 1);
    submitPick(s, 'b', 'A', 1);
    const r = resolveTick(s, rng);
    expect(r.outcomes.find((o) => o.playerId === 'a')).toMatchObject({ points: 0, livesDelta: -1, helperOnly: true });
    const view = publicView(s, 'a');
    const helperChars = view.puzzle!.helper!.mask.map((c) => c.char ?? '_').join('');
    expect(helperChars).toBe('_TT___');
  });

  it('a határidőig módosítható választásból az utolsó érvényes', () => {
    const s = setup();
    submitPick(s, 'a', 'Z', 1);
    submitPick(s, 'a', 'M', 1);
    submitPick(s, 'b', 'K', 1);
    resolveTick(s, rng);
    expect(player(s, 'a').score).toBe(2);
    expect(player(s, 'a').lives).toBe(3);
  });

  it('korábbi ciklusban felhasznált karakter nem tippelhető, régi ciklusra küldött tipp elutasított', () => {
    const s = setup();
    submitPick(s, 'a', 'Z', 1);
    submitPick(s, 'b', 'A', 1);
    resolveTick(s, rng);
    openTick(s);
    expect(code(() => submitPick(s, 'a', 'Z', 2))).toBe('char_used');
    expect(code(() => submitPick(s, 'a', 'A', 2))).toBe('char_used');
    expect(code(() => submitPick(s, 'a', 'M', 1))).toBe('stale_tick');
    expect(code(() => submitPick(s, 'a', '1', 2))).toBe('invalid_char');
  });

  it('a záróciklusban minden érvényes tipp pontozódik a lezárás előtt', () => {
    const s = setup();
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'L', 1);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'a', 'M', 2);
    submitPick(s, 'b', 'M', 2);
    const r = resolveTick(s, rng);
    expect(r.roundEnded).toBe('solved');
    expect(player(s, 'a').score).toBe(1 * 2 + 2);
    expect(player(s, 'b').score).toBe(1 + 2);
    expect(s.phase).toBe('roundEnd');
  });

  it('0 életnél néző, a következő feladványt teljes élettel kezdi, pontjai maradnak', () => {
    const s = setup([ALMA, KERT], ['b'], { lives: 1 });
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'Z', 1);
    resolveTick(s, rng);
    expect(player(s, 'b').lives).toBe(0);
    openTick(s);
    expect(code(() => submitPick(s, 'b', 'L', 2))).toBe('no_lives');
    submitPick(s, 'a', 'L', 2);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'a', 'M', 3);
    resolveTick(s, rng);
    expect(s.phase).toBe('roundEnd');
    advanceAfterRound(s);
    expect(player(s, 'b').lives).toBe(1);
    expect(player(s, 'a').score).toBe(5);
  });

  it('a feladvány zárul, ha mindenki élet nélkül maradt', () => {
    const s = setup([ALMA, KERT], ['b'], { lives: 1 });
    submitPick(s, 'a', 'Z', 1);
    const r = resolveTick(s, rng);
    expect(r.roundEnded).toBe('all_out');
  });

  it('a feladvány zárul a cikluslimitnél', () => {
    const s = setup([ALMA, KERT], ['b'], { maxTicksPerPuzzle: 1 });
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'A', 1);
    const r = resolveTick(s, rng);
    expect(r.roundEnded).toBe('tick_limit');
  });
});

describe('karaktermodell', () => {
  it('a többjegyű betűk karakterenként, az írásjelek azonnal láthatók', () => {
    const mask = maskText(GYOGY.text, new Set(['G']));
    expect(mask.map((c) => (c.kind === 'fixed' ? `[${c.char}]` : c.char ?? '_')).join('')).toBe('G__G_[-]___[!]');
  });

  it('kisbetű, NFC és hullámos ékezet normalizálása', () => {
    expect(normalizeChar('ő')).toBe('Ő');
    expect(normalizeChar('õ')).toBe('Ő');
    expect(normalizeChar('ó')).toBe('Ó');
    expect(normalizeChar('w')).toBe('W');
  });

  it('a pontszám az előfordulások számával szorzódik, ékezetes betű külön karakter', () => {
    const s = setup([GYOGY, KERT]);
    submitPick(s, 'a', 'G', 1);
    submitPick(s, 'b', 'O', 1);
    resolveTick(s, rng);
    expect(player(s, 'a').score).toBe(2 * 2);
    expect(player(s, 'b').score).toBe(0); // O ≠ Ó
  });
});

describe('inaktív játékos kiléptetése', () => {
  it('két egymást követő, tipp nélküli aktív feladvány után kiléptetés, az első után figyelmeztetés', () => {
    const s = setup([ALMA, KERT, ALMA], ['b', 'c']);
    // 1. feladvány: c nem tippel
    for (let t = 1; s.phase !== 'roundEnd'; t++) {
      submitPick(s, 'a', ['A', 'L', 'M'][t - 1]!, t);
      resolveTick(s, rng);
      if (s.phase === 'reveal') openTick(s);
    }
    expect(player(s, 'c').afkStreak).toBe(1);
    expect(publicView(s, 'c').you!.afkWarning).toBe(true);
    expect(player(s, 'c').presence).toBe('connected');
    advanceAfterRound(s);
    openTick(s);
    for (let t = 1; s.phase !== 'roundEnd'; t++) {
      submitPick(s, 'a', ['K', 'E', 'R', 'T'][t - 1]!, t);
      resolveTick(s, rng);
      if (s.phase === 'reveal') openTick(s);
    }
    expect(player(s, 'c').presence).toBe('afk_kicked');
    expect(s.afkKickedLastRound).toContain('c');
    expect(player(s, 'b').presence).toBe('afk_kicked');
    // a kiléptetett játékos szabad hely esetén visszatérhet a pontjaival
    expect(joinPlayer(s, P('c'))).toBe('returned');
    expect(player(s, 'c').role).toBe('waiting');
  });

  it('egyetlen tipp elég, hogy a számláló nullázódjon', () => {
    const s = setup([ALMA, KERT, ALMA]);
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'Z', 1);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'a', 'L', 2);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'a', 'M', 3);
    resolveTick(s, rng);
    expect(player(s, 'b').afkStreak).toBe(0);
  });

  it('kiléptetett szervező helyett azonnal új szervező', () => {
    const s = setup([ALMA, KERT, ALMA], ['b'], { afkPuzzleLimit: 1 });
    submitPick(s, 'b', 'A', 1);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'b', 'L', 2);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'b', 'M', 3);
    resolveTick(s, rng);
    expect(player(s, 'a').presence).toBe('afk_kicked');
    expect(s.hostId).toBe('b');
  });
});

describe('belépés, visszatérés, helyfoglalás', () => {
  it('késői belépő a következő feladványtól játszik, nulla ponttal és teljes élettel', () => {
    const s = setup();
    joinPlayer(s, P('late'));
    expect(player(s, 'late').role).toBe('waiting');
    expect(code(() => submitPick(s, 'late', 'A', 1))).toBe('not_active');
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'L', 1);
    resolveTick(s, rng);
    expect(player(s, 'late').lives).toBe(3);
    openTick(s);
    submitPick(s, 'a', 'M', 2);
    resolveTick(s, rng);
    advanceAfterRound(s);
    expect(player(s, 'late').role).toBe('active');
    expect(player(s, 'late').score).toBe(0);
  });

  it('lecsatlakozott játékos helye foglalt, visszatérve folytatja', () => {
    const s = setup([ALMA, KERT], ['b'], { maxPlayers: 2 });
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'L', 1);
    resolveTick(s, rng);
    disconnectPlayer(s, 'b');
    expect(code(() => joinPlayer(s, P('x')))).toBe('room_full');
    expect(joinPlayer(s, P('b'))).toBe('reconnected');
    expect(player(s, 'b').score).toBe(1);
    expect(player(s, 'b').role).toBe('active');
  });

  it('kilépés felszabadítja a helyet, a szervezői szerep azonnal átadódik', () => {
    const s = setup([ALMA, KERT], ['b', 'c'], { maxPlayers: 3 });
    leavePlayer(s, 'a', seededRng(1));
    expect(s.hostId === 'b' || s.hostId === 'c').toBe(true);
    expect(joinPlayer(s, P('x'))).toBe('new');
  });

  it('eltávolított játékos nem térhet vissza', () => {
    const s = setup([ALMA, KERT], ['b']);
    removePlayer(s, 'a', 'b', rng);
    expect(code(() => joinPlayer(s, P('b')))).toBe('removed');
    expect(code(() => removePlayer(s, 'b', 'a', rng))).toBe('not_host');
  });

  it('két kapcsolódott játékos nélkül nem indul', () => {
    const s = createMatch({ host: P('a'), scoreTables: { hu: SCORES }, contentVersion: 't' });
    expect(code(() => startMatch(s, 'a', [ALMA]))).toBe('not_enough_players');
  });

  it('beállítás csak lobbyban és csak szervezőként módosítható', () => {
    const s = createMatch({ host: P('a'), scoreTables: { hu: SCORES }, contentVersion: 't' });
    joinPlayer(s, P('b'));
    expect(code(() => updateConfig(s, 'b', { lives: 5 }))).toBe('not_host');
    expect(code(() => updateConfig(s, 'a', { lives: 4 }))).toBe('invalid_config');
    updateConfig(s, 'a', { lives: 5, tickSeconds: 5 });
    expect(s.config.lives).toBe(5);
    startMatch(s, 'a', [ALMA]);
    expect(code(() => updateConfig(s, 'a', { lives: 1 }))).toBe('wrong_phase');
  });
});

describe('szünet, lezárás, eredmény', () => {
  it('a szünetkérés után a feladvány befejeződik, a következő előtt áll meg a játék', () => {
    const s = setup([ALMA, KERT]);
    requestPause(s, 'a');
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'L', 1);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'a', 'M', 2);
    resolveTick(s, rng);
    advanceAfterRound(s);
    expect(s.phase).toBe('paused');
    resume(s, 'a');
    expect(s.phase).toBe('prelude');
    expect(s.roundIndex).toBe(1);
  });

  it('közös helyezés pontazonosságnál, a közös első hely mindkettőnek győzelem', () => {
    const s = setup([ALMA], ['b', 'c']);
    submitPick(s, 'a', 'A', 1);
    submitPick(s, 'b', 'A', 1);
    submitPick(s, 'c', 'L', 1);
    resolveTick(s, rng);
    openTick(s);
    submitPick(s, 'a', 'M', 2);
    submitPick(s, 'b', 'M', 2);
    submitPick(s, 'c', 'Z', 2);
    resolveTick(s, rng);
    expect(s.phase).toBe('matchEnd');
    expect(standings(s).map((x) => x.rank)).toEqual([1, 1, 3]);
    expect(winners(s).sort()).toEqual(['a', 'b']);
  });

  it('szervező által lezárt meccsből nem keletkezik győzelem', () => {
    const s = setup();
    submitPick(s, 'a', 'A', 1);
    resolveTick(s, rng);
    closeByHost(s, 'a');
    expect(s.endReason).toBe('host_closed');
    expect(winners(s)).toEqual([]);
  });

  it('következő bajnokság: szervező és a maradók új lobbyba kerülnek az előző beállításokkal', () => {
    const s = setup([ALMA], ['b', 'c'], { tickSeconds: 15 });
    for (let t = 1; s.phase !== 'matchEnd'; t++) {
      submitPick(s, 'a', ['A', 'L', 'M'][t - 1]!, t);
      submitPick(s, 'b', ['A', 'L', 'M'][t - 1]!, t);
      resolveTick(s, rng);
      if (s.phase === 'reveal') openTick(s);
    }
    setStaysForNext(s, 'b', true);
    const next = createNextMatch(s, 'a');
    expect(next.phase).toBe('lobby');
    expect(next.players.map((p) => p.id)).toEqual(['a', 'b']);
    expect(next.config.tickSeconds).toBe(15);
    expect(next.players.every((p) => p.score === 0)).toBe(true);
    expect(next.stateVersion).toBeGreaterThan(s.stateVersion);
  });
});

describe('nyilvános nézet', () => {
  it('nem szivárogtat megoldást, rejtett helpert, jövőbeli feladványt vagy más tippjét', () => {
    const future: Puzzle = { id: 'f', category: 'MOVIE', text: 'TITKOS JÖVŐ', helper: { label: 'Rendező', value: 'REJTETT NÉV' } };
    const s = setup([ALMA, future]);
    submitPick(s, 'b', 'Z', 1);
    // A betűpont-tábla nyilvános: a szivárgásvizsgálatból kivesszük, hogy a "Z" kulcsa ne zavarjon.
    const json = JSON.stringify(publicView(s, 'a'), (k, v) => (k === 'scores' ? undefined : v));
    expect(publicView(s, 'a').puzzle?.scores.Z).toBe(5);
    expect(json).not.toContain('ALMA');
    expect(json).not.toContain('OTTHON');
    expect(json).not.toContain('TITKOS');
    expect(json).not.toContain('REJTETT');
    expect(json).not.toContain('"Z"');
    const view = publicView(s, 'a');
    expect(view.previews).toHaveLength(1);
    expect(view.previews[0]!.helper!.label).toBe('Rendező');
    expect(view.players.find((p) => p.id === 'b')!.hasPicked).toBe(true);
    expect(publicView(s, 'b').you!.pick).toBe('Z');
  });

  it('a feladvány végén a teljes megoldás látható', () => {
    const s = setup([ALMA, KERT], ['b'], { lives: 1 });
    submitPick(s, 'a', 'Z', 1);
    resolveTick(s, rng);
    const mask = publicView(s, null).puzzle!.mask.map((c) => c.char).join('');
    expect(mask).toBe('ALMA');
  });
});

describe('sorsolás', () => {
  it('kategóriánként kiegyenlít, nem ismétel, reprodukálható', () => {
    const pool: Puzzle[] = [
      ...Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, category: 'MOVIE', text: `FILM ${i}` })),
      ...Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, category: 'PROVERB', text: `MONDÁS ${i}` })),
    ];
    const a = selectPuzzles(pool, 6, [], seededRng(7));
    const b = selectPuzzles(pool, 6, [], seededRng(7));
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
    expect(new Set(a.map((p) => p.id)).size).toBe(6);
    expect(a.filter((p) => p.category === 'PROVERB')).toHaveLength(3);
    expect(selectPuzzles(pool, 50, ['PROVERB'], seededRng(1))).toHaveLength(3);
  });
});

describe('korai körzárás', () => {
  it('akkor igaz, ha minden kapcsolódott, élő aktív játékos tippelt', () => {
    const s = setup(undefined, ['b', 'c']);
    expect(allPicked(s)).toBe(false);
    submitPick(s, 'a', 'A', s.tickNo);
    submitPick(s, 'b', 'L', s.tickNo);
    expect(allPicked(s)).toBe(false);
    disconnectPlayer(s, 'c');
    expect(allPicked(s)).toBe(true);
  });
});

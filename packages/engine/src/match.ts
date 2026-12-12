import { BABELGRAM_LANGS, foldChar, type LangCode } from './languages';
import { countChar, isFullyRevealed, lettersOf } from './text';
import {
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  EngineError,
  RULES_VERSION,
  type MatchConfig,
  type MatchEndReason,
  type MatchState,
  type PlayerState,
  type Puzzle,
  type RoundEndReason,
  type Rng,
  type ScoreTable,
  type TickOutcome,
  type TickResult,
} from './types';

/*
 * Állapotgép. A függvények a kapott állapotot helyben módosítják, és minden
 * változásnál növelik a stateVersion értékét. Időzítést nem kezelnek: a szerver
 * hívja őket a megfelelő pillanatban (prelude, tippidő lejárta, eredményképernyő).
 */

export interface NewPlayer {
  id: string;
  name: string;
  avatar: string;
  lang?: LangCode;
}

/** A feladvány nyelve (alapértelmezés: magyar). */
export function puzzleLang(p: Puzzle): LangCode {
  return p.lang ?? 'hu';
}

function bump(state: MatchState): void {
  state.stateVersion++;
}

/** Foglalt helyek: a kapcsolódott és a csak lecsatlakozott résztvevők. */
export function isSeated(p: PlayerState): boolean {
  return p.presence === 'connected' || p.presence === 'disconnected';
}

export function seatedPlayers(state: MatchState): PlayerState[] {
  return state.players.filter(isSeated);
}

export function findPlayer(state: MatchState, id: string): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

function requirePlayer(state: MatchState, id: string): PlayerState {
  const p = findPlayer(state, id);
  if (!p) throw new EngineError('unknown_player');
  return p;
}

export function isRunning(state: MatchState): boolean {
  return ['prelude', 'tick', 'reveal', 'roundEnd', 'paused'].includes(state.phase);
}

export function currentPuzzle(state: MatchState): Puzzle | undefined {
  return state.puzzles[state.roundIndex];
}

/** Konfiguráció ellenőrzése és kiegészítése alapértékekkel. */
export function validateConfig(partial: Partial<MatchConfig>): MatchConfig {
  const cfg: MatchConfig = { ...DEFAULT_CONFIG, ...partial };
  const inList = (v: number, list: readonly number[]) => list.includes(v);
  if (!inList(cfg.lives, CONFIG_LIMITS.lives)) throw new EngineError('invalid_config', 'lives');
  if (!inList(cfg.tickSeconds, CONFIG_LIMITS.tickSeconds)) {
    throw new EngineError('invalid_config', 'tickSeconds');
  }
  if (!inList(cfg.puzzleCount, CONFIG_LIMITS.puzzleCount)) {
    throw new EngineError('invalid_config', 'puzzleCount');
  }
  if (
    !Number.isInteger(cfg.maxPlayers) ||
    cfg.maxPlayers < CONFIG_LIMITS.maxPlayers.min ||
    cfg.maxPlayers > CONFIG_LIMITS.maxPlayers.max
  ) {
    throw new EngineError('invalid_config', 'maxPlayers');
  }
  if (!Number.isInteger(cfg.maxTicksPerPuzzle) || cfg.maxTicksPerPuzzle < 1) {
    throw new EngineError('invalid_config', 'maxTicksPerPuzzle');
  }
  if (!Number.isInteger(cfg.afkPuzzleLimit) || cfg.afkPuzzleLimit < 1) {
    throw new EngineError('invalid_config', 'afkPuzzleLimit');
  }
  const known = new Set<string>(BABELGRAM_LANGS);
  if (cfg.mode !== 'classic' && cfg.mode !== 'babelgram') throw new EngineError('invalid_config', 'mode');
  if (!known.has(cfg.classicLang)) throw new EngineError('invalid_config', 'classicLang');
  if (cfg.helperMode !== 'own' && cfg.helperMode !== 'puzzle') throw new EngineError('invalid_config', 'helperMode');
  const langs = [...new Set(cfg.languages)];
  if (langs.length === 0 || !langs.every((l) => known.has(l))) throw new EngineError('invalid_config', 'languages');
  cfg.languages = BABELGRAM_LANGS.filter((l) => langs.includes(l));
  return cfg;
}

function makePlayer(np: NewPlayer, joinOrder: number, lives: number): PlayerState {
  return {
    id: np.id,
    name: np.name,
    avatar: np.avatar,
    lang: np.lang ?? 'hu',
    joinOrder,
    presence: 'connected',
    role: 'active',
    score: 0,
    lives,
    pick: null,
    pickedThisRound: false,
    roundScore: 0,
    afkStreak: 0,
    staysForNext: false,
    readyNext: false,
  };
}

/** Új meccs lobby állapotban, a szervezővel mint első játékossal. */
export function createMatch(opts: {
  host: NewPlayer;
  config?: Partial<MatchConfig>;
  scoreTables: Partial<Record<LangCode, ScoreTable>>;
  contentVersion: string;
}): MatchState {
  const config = validateConfig(opts.config ?? {});
  return {
    rulesVersion: RULES_VERSION,
    config,
    scoreTables: opts.scoreTables,
    contentVersion: opts.contentVersion,
    phase: 'lobby',
    puzzles: [],
    roundIndex: 0,
    tickNo: 0,
    usedChars: [],
    players: [makePlayer(opts.host, 0, config.lives)],
    hostId: opts.host.id,
    pauseRequested: false,
    lastTick: null,
    lastRoundEnd: null,
    afkKickedLastRound: [],
    endReason: null,
    stateVersion: 1,
    nextJoinOrder: 1,
  };
}

export type JoinKind = 'new' | 'reconnected' | 'returned';

/**
 * Belépés vagy visszatérés.
 * - Új játékos lobbyban azonnal aktív, futó meccsben a következő feladványtól játszik
 *   (0 meccsponttal, teljes élettel).
 * - Lecsatlakozott játékos helye foglalt: azonnal folytatja.
 * - Kilépett vagy inaktivitás miatt kiléptetett játékos szabad hely esetén visszatérhet
 *   a korábbi pontjaival, a következő feladványtól.
 * - Eltávolított játékos nem térhet vissza.
 */
export function joinPlayer(state: MatchState, np: NewPlayer): JoinKind {
  const existing = findPlayer(state, np.id);
  if (existing?.presence === 'removed') throw new EngineError('removed');
  // Lecsatlakozott játékos a meccs vége után is visszakapcsolódhat (eredmény, következő bajnokság).
  if (existing && (existing.presence === 'connected' || existing.presence === 'disconnected')) {
    if (state.phase === 'aborted') throw new EngineError('wrong_phase');
    existing.presence = 'connected';
    existing.name = np.name;
    existing.avatar = np.avatar;
    if (np.lang) existing.lang = np.lang;
    bump(state);
    return 'reconnected';
  }
  if (state.phase === 'matchEnd' || state.phase === 'aborted') {
    throw new EngineError('wrong_phase');
  }
  if (existing) {
    if (seatedPlayers(state).length >= state.config.maxPlayers) {
      throw new EngineError('room_full');
    }
    existing.presence = 'connected';
    existing.name = np.name;
    existing.avatar = np.avatar;
    existing.afkStreak = 0;
    if (isRunning(state)) {
      existing.role = 'waiting';
      existing.pick = null;
    } else {
      existing.role = 'active';
    }
    bump(state);
    return 'returned';
  }
  if (seatedPlayers(state).length >= state.config.maxPlayers) {
    throw new EngineError('room_full');
  }
  const p = makePlayer(np, state.nextJoinOrder++, state.config.lives);
  if (isRunning(state)) {
    p.role = 'waiting';
  }
  state.players.push(p);
  bump(state);
  return 'new';
}

/** Hálózati szakadás: a hely foglalt marad, a ciklusok tovább futnak. */
export function disconnectPlayer(state: MatchState, playerId: string): void {
  const p = requirePlayer(state, playerId);
  if (p.presence === 'connected') {
    p.presence = 'disconnected';
    bump(state);
  }
}

/** Véletlenszerűen kiválasztott kapcsolódó játékos lesz a szervező. */
export function transferHost(state: MatchState, rng: Rng): string | null {
  const candidates = state.players.filter(
    (p) => p.presence === 'connected' && p.id !== state.hostId,
  );
  if (candidates.length === 0) return null;
  const idx = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  const next = candidates[idx]!;
  state.hostId = next.id;
  bump(state);
  return next.id;
}

/** Kifejezett kilépés: a hely felszabadul, szervezőnél az átadás azonnali. */
export function leavePlayer(state: MatchState, playerId: string, rng: Rng): void {
  const p = requirePlayer(state, playerId);
  if (!isSeated(p)) return;
  if (state.phase === 'lobby') {
    state.players = state.players.filter((x) => x.id !== playerId);
  } else {
    p.presence = 'left';
    p.pick = null;
  }
  bump(state);
  if (state.hostId === playerId) transferHost(state, rng);
}

/** Szervezői eltávolítás: a játékos az adott meccsbe nem térhet vissza. */
export function removePlayer(state: MatchState, byId: string, targetId: string, rng: Rng): void {
  assertHost(state, byId);
  if (byId === targetId) throw new EngineError('not_host', 'A szervező nem távolíthatja el magát.');
  const p = requirePlayer(state, targetId);
  p.presence = 'removed';
  p.pick = null;
  bump(state);
  if (state.hostId === targetId) transferHost(state, rng);
}

export function assertHost(state: MatchState, playerId: string): void {
  if (state.hostId !== playerId) throw new EngineError('not_host');
}

/** Beállítások módosítása, csak lobbyban. */
export function updateConfig(state: MatchState, byId: string, partial: Partial<MatchConfig>): void {
  assertHost(state, byId);
  if (state.phase !== 'lobby') throw new EngineError('wrong_phase');
  const cfg = validateConfig({ ...state.config, ...partial });
  if (seatedPlayers(state).length > cfg.maxPlayers) {
    throw new EngineError('invalid_config', 'maxPlayers');
  }
  state.config = cfg;
  for (const p of state.players) p.lives = cfg.lives;
  bump(state);
}

/** Meccs indítása legalább két kapcsolódott játékossal. A beállítások itt rögzülnek. */
export function startMatch(state: MatchState, byId: string, puzzles: Puzzle[]): void {
  assertHost(state, byId);
  if (state.phase !== 'lobby') throw new EngineError('wrong_phase');
  const connected = state.players.filter((p) => p.presence === 'connected');
  if (connected.length < 2) throw new EngineError('not_enough_players');
  if (puzzles.length === 0) throw new EngineError('invalid_config', 'puzzles');
  state.puzzles = puzzles.slice(0, state.config.puzzleCount);
  state.roundIndex = 0;
  beginRound(state);
}

/** Új feladvány előkészítése: friss betűkészlet, teljes élet. */
function beginRound(state: MatchState): void {
  state.phase = 'prelude';
  state.tickNo = 0;
  state.usedChars = [];
  state.lastTick = null;
  state.lastRoundEnd = null;
  for (const p of state.players) {
    if (!isSeated(p)) continue;
    p.role = 'active';
    p.lives = state.config.lives;
    p.pick = null;
    p.pickedThisRound = false;
    p.roundScore = 0;
  }
  bump(state);
}

/** Új tippciklus nyitása. */
export function openTick(state: MatchState): void {
  if (state.phase !== 'prelude' && state.phase !== 'reveal') throw new EngineError('wrong_phase');
  state.phase = 'tick';
  state.tickNo++;
  for (const p of state.players) p.pick = null;
  bump(state);
}

/** Tippelhet-e a játékos az aktuális ciklusban. */
export function canPick(p: PlayerState): boolean {
  return p.role === 'active' && isSeated(p) && p.lives > 0;
}

/**
 * Minden kapcsolódott, tippelni jogosult játékos leadta-e már a tippjét.
 * Ha igen, a ciklus a határidő előtt lezárható. A lecsatlakozott játékosra nem várunk:
 * nála a kör kihagyott tippnek számít.
 */
export function allPicked(state: MatchState): boolean {
  if (state.phase !== 'tick') return false;
  const pickers = state.players.filter((p) => canPick(p) && p.presence === 'connected');
  return pickers.length > 0 && pickers.every((p) => p.pick !== null);
}

/**
 * Betűválasztás. A határidőig módosítható: az utolsó elfogadott választás érvényes.
 * Visszaadja az elfogadott, normalizált karaktert.
 */
export function submitPick(
  state: MatchState,
  playerId: string,
  rawChar: string,
  tickNo: number,
): string {
  if (state.phase !== 'tick') throw new EngineError('wrong_phase');
  if (tickNo !== state.tickNo) throw new EngineError('stale_tick');
  const p = requirePlayer(state, playerId);
  if (p.presence === 'removed') throw new EngineError('removed');
  if (p.role !== 'active' || !isSeated(p)) throw new EngineError('not_active');
  if (p.lives <= 0) throw new EngineError('no_lives');
  const puzzle = currentPuzzle(state);
  if (!puzzle) throw new EngineError('wrong_phase');
  const ch = [...rawChar].length === 1 ? foldChar(puzzleLang(puzzle), rawChar) : null;
  if (!ch) throw new EngineError('invalid_char');
  if (state.usedChars.includes(ch)) throw new EngineError('char_used');
  if (p.pick !== ch) {
    p.pick = ch;
    bump(state);
  }
  return ch;
}

/**
 * A ciklus kiértékelése azonos kiinduló állapotból.
 * - Találat: betűérték × főfeladványbeli előfordulás. Azonos jó betűért mindenki teljes pontot kap.
 * - Hiba (helper-only találat is): 0 pont, −1 élet.
 * - Kimaradt tipp (kapcsolatszakadás miatt is): 0 pont, −1 élet.
 * A záróciklusban minden érvényes tipp pontozódik a lezárás előtt.
 */
export function resolveTick(state: MatchState, rng: Rng): TickResult {
  if (state.phase !== 'tick') throw new EngineError('wrong_phase');
  const puzzle = currentPuzzle(state);
  if (!puzzle) throw new EngineError('wrong_phase');
  const lang = puzzleLang(puzzle);
  const before = new Set(state.usedChars);
  const outcomes: TickOutcome[] = [];
  const newChars: string[] = [];

  for (const p of state.players) {
    if (!canPick(p)) continue;
    const pick = p.pick;
    if (pick === null) {
      p.lives -= 1;
      outcomes.push({ playerId: p.id, pick: null, points: 0, livesDelta: -1, hit: false, helperOnly: false });
      continue;
    }
    p.pickedThisRound = true;
    const occurrences = countChar(puzzle.text, pick, lang);
    if (occurrences > 0) {
      const value = state.scoreTables[lang]?.scores[pick] ?? 0;
      const points = value * occurrences;
      p.score += points;
      p.roundScore += points;
      outcomes.push({ playerId: p.id, pick, points, livesDelta: 0, hit: true, helperOnly: false });
    } else {
      p.lives -= 1;
      const helperOnly = puzzle.helper ? countChar(puzzle.helper.value, pick, lang) > 0 : false;
      outcomes.push({ playerId: p.id, pick, points: 0, livesDelta: -1, hit: false, helperOnly });
    }
    if (!before.has(pick) && !newChars.includes(pick)) newChars.push(pick);
  }

  state.usedChars.push(...newChars);
  const revealed = new Set(state.usedChars);

  let roundEnded: RoundEndReason | null = null;
  if (isFullyRevealed(puzzle.text, revealed, lang)) roundEnded = 'solved';
  else if (!state.players.some(canPick)) roundEnded = 'all_out';
  else if (state.tickNo >= state.config.maxTicksPerPuzzle) roundEnded = 'tick_limit';

  const result: TickResult = { tickNo: state.tickNo, newChars, outcomes, roundEnded };
  state.lastTick = result;
  for (const p of state.players) p.pick = null;

  if (roundEnded) endRound(state, roundEnded, rng);
  else state.phase = 'reveal';
  bump(state);
  return result;
}

/**
 * Feladvány lezárása: automatikus teljes felfedés (0 pont), inaktivitás-számlálás.
 * Aki két egymást követő aktív feladványban egyetlen tippet sem küldött, kiléptetődik.
 */
function endRound(state: MatchState, reason: RoundEndReason, rng: Rng): void {
  state.lastRoundEnd = reason;
  const afkKicked: string[] = [];
  for (const p of state.players) {
    if (!isSeated(p) || p.role !== 'active') continue;
    if (p.pickedThisRound) {
      p.afkStreak = 0;
    } else {
      p.afkStreak++;
      if (p.afkStreak >= state.config.afkPuzzleLimit) {
        p.presence = 'afk_kicked';
        afkKicked.push(p.id);
      }
    }
  }
  state.afkKickedLastRound = afkKicked;
  if (afkKicked.includes(state.hostId)) transferHost(state, rng);
  state.phase = state.roundIndex >= state.puzzles.length - 1 ? 'matchEnd' : 'roundEnd';
  if (state.phase === 'matchEnd') state.endReason = 'completed';
  for (const p of state.players) p.readyNext = false;
}

/** Feladványok között: a játékos jelzi, hogy jöhet a következő feladvány. */
export function markReadyNext(state: MatchState, playerId: string): void {
  if (state.phase !== 'roundEnd') throw new EngineError('wrong_phase');
  const p = findPlayer(state, playerId);
  if (!p || !isSeated(p)) throw new EngineError('unknown_player');
  if (p.readyNext) return;
  p.readyNext = true;
  bump(state);
}

/** Igaz, ha minden jelen lévő játékos jelezte, hogy jöhet a következő feladvány. */
export function allReadyNext(state: MatchState): boolean {
  if (state.phase !== 'roundEnd') return false;
  const present = state.players.filter((p) => isSeated(p) && p.presence === 'connected');
  return present.length > 0 && present.every((p) => p.readyNext);
}

/** Az eredményképernyő után: szünet, ha kérték, egyébként következő feladvány. */
export function advanceAfterRound(state: MatchState): void {
  if (state.phase !== 'roundEnd') throw new EngineError('wrong_phase');
  if (state.pauseRequested) {
    state.phase = 'paused';
    bump(state);
    return;
  }
  state.roundIndex++;
  beginRound(state);
}

/** Szünetkérés: az aktív feladvány befejeződik, a következő előtt áll meg a játék. */
export function requestPause(state: MatchState, byId: string): void {
  assertHost(state, byId);
  if (!isRunning(state)) throw new EngineError('wrong_phase');
  state.pauseRequested = true;
  bump(state);
}

export function cancelPause(state: MatchState, byId: string): void {
  assertHost(state, byId);
  state.pauseRequested = false;
  bump(state);
}

/** Folytatás szünetből: a következő feladvány indul. */
export function resume(state: MatchState, byId: string): void {
  assertHost(state, byId);
  if (state.phase !== 'paused') throw new EngineError('wrong_phase');
  state.pauseRequested = false;
  state.roundIndex++;
  beginRound(state);
}

/** Meccs lezárása (szervező) vagy megszakítása (mindenki távozott, szerverhiba). */
export function endMatch(state: MatchState, reason: Exclude<MatchEndReason, 'completed'>): void {
  state.phase = reason === 'host_closed' ? 'matchEnd' : 'aborted';
  state.endReason = reason;
  bump(state);
}

export function closeByHost(state: MatchState, byId: string): void {
  assertHost(state, byId);
  if (state.phase === 'matchEnd' || state.phase === 'aborted') throw new EngineError('wrong_phase');
  endMatch(state, 'host_closed');
}

/** A meccs végén a játékos jelzi, hogy marad a következő bajnokságra. */
export function setStaysForNext(state: MatchState, playerId: string, stays: boolean): void {
  if (state.phase !== 'matchEnd') throw new EngineError('wrong_phase');
  const p = requirePlayer(state, playerId);
  p.staysForNext = stays;
  bump(state);
}

/**
 * Következő bajnokság ugyanazzal a társasággal: új lobby az előző beállításokkal.
 * A szervező és a maradást jelző, kapcsolódott játékosok kerülnek át.
 */
export function createNextMatch(prev: MatchState, byId: string): MatchState {
  assertHost(prev, byId);
  if (prev.phase !== 'matchEnd') throw new EngineError('wrong_phase');
  const host = requirePlayer(prev, byId);
  const next = createMatch({
    host: { id: host.id, name: host.name, avatar: host.avatar, lang: host.lang },
    config: prev.config,
    scoreTables: prev.scoreTables,
    contentVersion: prev.contentVersion,
  });
  const stayers = prev.players
    .filter((p) => p.id !== host.id && p.staysForNext && p.presence === 'connected')
    .sort((a, b) => a.joinOrder - b.joinOrder);
  for (const p of stayers) joinPlayer(next, { id: p.id, name: p.name, avatar: p.avatar, lang: p.lang });
  next.stateVersion = prev.stateVersion + 1;
  return next;
}

export interface Standing {
  playerId: string;
  name: string;
  avatar: string;
  score: number;
  rank: number;
}

/** Rangsor közös helyezéssel (1., 1., 3.). Azonos pontnál a csatlakozási sorrend dönt a megjelenítésről. */
export function standings(state: MatchState): Standing[] {
  const list = state.players
    .filter((p) => p.presence !== 'removed')
    .slice()
    .sort((a, b) => b.score - a.score || a.joinOrder - b.joinOrder);
  const out: Standing[] = [];
  list.forEach((p, i) => {
    const prev = out[i - 1];
    const rank = prev && prev.score === p.score ? prev.rank : i + 1;
    out.push({ playerId: p.id, name: p.name, avatar: p.avatar, score: p.score, rank });
  });
  return out;
}

/** Győztesek: csak teljesen lejátszott meccsnél, a közös első hely mindenkinek győzelem. */
export function winners(state: MatchState): string[] {
  if (state.endReason !== 'completed') return [];
  return standings(state)
    .filter((s) => s.rank === 1)
    .map((s) => s.playerId);
}

/** A főfeladvány betűi (teszteléshez és ellenőrzéshez). */
export function puzzleLetters(p: Puzzle): Set<string> {
  return lettersOf(p.text, puzzleLang(p));
}

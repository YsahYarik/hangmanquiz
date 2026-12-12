/** A játékmotor típusai. A motor nem használ hálózatot, adatbázist vagy valós órát. */

import { BABELGRAM_LANGS, type LangCode } from './languages';

export const RULES_VERSION = 'friends-1.2';

export interface Helper {
  /** Megjelenített címke, pl. „Rendező”. */
  label: string;
  /** Rejtetten induló segítő szöveg, pl. a rendező neve. */
  value: string;
}

export interface Puzzle {
  id: string;
  category: string;
  /** A feladvány nyelve: ábécé, billentyűzet és pontozás ehhez igazodik. Alap: magyar. */
  lang?: LangCode;
  text: string;
  /** A feladvány nyelvén lévő segítség; a tippelt betűk fedik fel (Classic). */
  helper?: Helper;
  /**
   * Babelgram: a játékos saját nyelvű segítsége. Nem tippelhető; a feladvány felfedett
   * hányadával arányosan nyílik.
   */
  localHelpers?: Partial<Record<LangCode, Helper>>;
}

export type GameMode = 'classic' | 'babelgram';
export type HelperMode = 'own' | 'puzzle';

export interface ScoreTable {
  version: string;
  scores: Record<string, number>;
}

export interface MatchConfig {
  /** Kezdő életszám feladványonként. */
  lives: number;
  /** Tippidő másodpercben. */
  tickSeconds: number;
  /** Feladványok száma a meccsben. */
  puzzleCount: number;
  /** Véges cikluslimit feladványonként. */
  maxTicksPerPuzzle: number;
  /** Választott kategóriák. Üres lista: minden elérhető kategória. */
  categories: string[];
  /** Maximális játékoslétszám. */
  maxPlayers: number;
  /** Ennyi egymást követő, tipp nélküli aktív feladvány után kiléptetés. */
  afkPuzzleLimit: number;
  /** Játékmód. */
  mode: GameMode;
  /** Classic mód nyelve. */
  classicLang: LangCode;
  /** Babelgram mód nyelvkészlete. */
  languages: LangCode[];
  /** Babelgram: a segítség a játékos nyelvén (own) vagy a feladvány nyelvén (puzzle). */
  helperMode: HelperMode;
}

export const DEFAULT_CONFIG: MatchConfig = {
  lives: 3,
  tickSeconds: 10,
  puzzleCount: 10,
  maxTicksPerPuzzle: 30,
  categories: [],
  maxPlayers: 10,
  afkPuzzleLimit: 2,
  mode: 'classic',
  classicLang: 'hu',
  languages: [...BABELGRAM_LANGS],
  helperMode: 'own',
};

export const CONFIG_LIMITS = {
  lives: [1, 2, 3, 5],
  tickSeconds: [5, 8, 10, 15, 20, 30],
  puzzleCount: [5, 10, 15, 20, 30, 50],
  maxPlayers: { min: 2, max: 10 },
} as const;

export type Phase =
  | 'lobby'
  | 'prelude'
  | 'tick'
  | 'reveal'
  | 'roundEnd'
  | 'paused'
  | 'matchEnd'
  | 'aborted';

/**
 * Kapcsolati és részvételi állapot.
 * - connected / disconnected: a meccs résztvevője, helye foglalt.
 * - left: kifejezetten kilépett, helye felszabadult.
 * - afk_kicked: inaktivitás miatt kiléptetve, helye felszabadult, visszatérhet.
 * - removed: a szervező eltávolította, nem térhet vissza.
 */
export type PresenceStatus = 'connected' | 'disconnected' | 'left' | 'afk_kicked' | 'removed';

/**
 * Szerep a feladványban.
 * - active: részt vesz az aktuális feladványban.
 * - waiting: késői belépő vagy visszatérő, a következő feladványtól játszik.
 */
export type RoundRole = 'active' | 'waiting';

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  /** A játékos felületi nyelve (Babelgramban ezen kapja a segítséget). */
  lang: LangCode;
  joinOrder: number;
  presence: PresenceStatus;
  role: RoundRole;
  score: number;
  lives: number;
  /** Az aktuális ciklus elfogadott választása. */
  pick: string | null;
  /** Küldött-e érvényes tippet az aktuális feladványban. */
  pickedThisRound: boolean;
  /** Pontok az aktuális feladványban. */
  roundScore: number;
  /** Egymást követő tipp nélküli aktív feladványok száma. */
  afkStreak: number;
  /** A meccs végén jelezte, hogy marad a következő bajnokságra. */
  staysForNext: boolean;
  /** Feladványok között jelezte, hogy jöhet a következő feladvány. */
  readyNext: boolean;
}

export type RoundEndReason = 'solved' | 'all_out' | 'tick_limit';
export type MatchEndReason = 'completed' | 'host_closed' | 'abandoned' | 'server_error';

export interface TickOutcome {
  playerId: string;
  pick: string | null;
  /** Kapott pont ebben a ciklusban. */
  points: number;
  /** Életváltozás (0 vagy −1). */
  livesDelta: number;
  /** Találat a főfeladványban. */
  hit: boolean;
  /** A tipp csak a helperben szerepelt (hibának számít). */
  helperOnly: boolean;
}

export interface TickResult {
  tickNo: number;
  /** Az ebben a ciklusban felfedett (felhasznált) új karakterek. */
  newChars: string[];
  outcomes: TickOutcome[];
  roundEnded: RoundEndReason | null;
}

export interface MatchState {
  rulesVersion: string;
  config: MatchConfig;
  /** Betűpontok nyelvenként. */
  scoreTables: Partial<Record<LangCode, ScoreTable>>;
  contentVersion: string;
  phase: Phase;
  /** A meccs feladványsora. Szerveroldali, a kliens csak maszkot kap. */
  puzzles: Puzzle[];
  roundIndex: number;
  tickNo: number;
  /** Az aktuális feladványban felhasznált karakterek sorrendben. */
  usedChars: string[];
  players: PlayerState[];
  hostId: string;
  pauseRequested: boolean;
  lastTick: TickResult | null;
  lastRoundEnd: RoundEndReason | null;
  /** Az utolsó feladványzáráskor inaktivitás miatt kiléptetett játékosok. */
  afkKickedLastRound: string[];
  endReason: MatchEndReason | null;
  /** Növekvő számláló: minden állapotváltozás után nő. */
  stateVersion: number;
  nextJoinOrder: number;
}

export type EngineErrorCode =
  | 'wrong_phase'
  | 'stale_tick'
  | 'not_active'
  | 'no_lives'
  | 'invalid_char'
  | 'char_used'
  | 'not_host'
  | 'room_full'
  | 'not_enough_players'
  | 'unknown_player'
  | 'removed'
  | 'invalid_config';

export class EngineError extends Error {
  constructor(public readonly code: EngineErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'EngineError';
  }
}

/** Determinisztikus véletlenforrás: [0, 1) közötti számot ad. */
export type Rng = () => number;

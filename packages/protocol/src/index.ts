/**
 * Kliens–szerver üzenetek (JSON WebSocketen).
 * A szerver mindig teljes nyilvános állapotot küld (snapshot) növekvő stateVersionnel;
 * a kliens a régebbi verziót eldobja. A kliens csak szándékot küld, döntést nem.
 */
import { BABELGRAM_LANGS, type LangCode, type MatchConfig, type PublicState } from '@hq/engine';

export const PROTOCOL_VERSION = 3;

/** Szobakód-ábécé: nincs benne 0/O, 1/I/L, 5/S, 2/Z, 8/B. */
export const ROOM_CODE_ALPHABET = 'ACDEFGHJKMNPQRTUVWXY34679';
export const ROOM_CODE_LENGTH = 4;

export const NAME_MAX_LENGTH = 16;

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(code: string): boolean {
  return code.length === ROOM_CODE_LENGTH && [...code].every((c) => ROOM_CODE_ALPHABET.includes(c));
}

// ---------- Kliens → szerver ----------

export type ClientMessage =
  | { t: 'hello'; protocolVersion: number; sessionToken?: string }
  | { t: 'create_room'; name: string; avatar: string; lang?: LangCode; config?: Partial<MatchConfig> }
  | { t: 'join_room'; code: string; name: string; avatar: string; lang?: LangCode }
  | { t: 'watch_room'; code: string }
  | { t: 'pick'; char: string; tickNo: number; actionId: string }
  | { t: 'update_config'; config: Partial<MatchConfig> }
  | { t: 'start' }
  | { t: 'pause' }
  | { t: 'cancel_pause' }
  | { t: 'resume' }
  | { t: 'remove_player'; playerId: string }
  | { t: 'close_room' }
  | { t: 'stay_for_next'; stays: boolean }
  | { t: 'start_next' }
  | { t: 'ready_next' }
  | { t: 'leave' }
  | { t: 'ping'; at: number };

export type ClientMessageType = ClientMessage['t'];

// ---------- Szerver → kliens ----------

export interface RoomSnapshot {
  code: string;
  /** Hányadik bajnokság ebben a szobában (1-től). */
  matchNo: number;
  state: PublicState;
  /** A jelenlegi fázis vége szerveridőben (ms), ha időzített. */
  phaseEndsAt: number | null;
  /** Szerver órája a küldéskor (ms) – a kliens ebből számol eltolást. */
  serverNow: number;
}

export type NoticeKind =
  | 'host_changed'
  | 'you_are_host'
  | 'afk_warning'
  | 'afk_kicked'
  | 'removed'
  | 'room_closed'
  | 'room_abandoned';

export type ErrorCode =
  | 'bad_message'
  | 'protocol_mismatch'
  | 'room_not_found'
  | 'already_in_room'
  | 'not_in_room'
  | 'invalid_name'
  | 'rate_limited'
  | 'server_error'
  // A motor hibakódjai átmennek változatlanul:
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

export type ServerMessage =
  | {
      t: 'welcome';
      protocolVersion: number;
      sessionToken: string;
      serverNow: number;
      /** Classic módban választható nyelvek (amelyeken van elég tartalom). */
      classicLangs: LangCode[];
      /** Játszható kategóriák: Classic nyelvenként, illetve Babelgramban. */
      categories: { classic: Partial<Record<LangCode, string[]>>; babel: string[] };
    }
  | { t: 'joined'; code: string; playerId: string | null; role: 'player' | 'display' }
  | { t: 'state'; room: RoomSnapshot }
  | { t: 'pick_ack'; actionId: string; char: string; tickNo: number }
  | { t: 'error'; code: ErrorCode; message: string; actionId?: string }
  | { t: 'notice'; kind: NoticeKind; playerId?: string; message: string }
  | { t: 'left' }
  | { t: 'pong'; at: number; serverNow: number };

// ---------- Bejövő üzenet ellenőrzése (a szerver semmit nem hisz el) ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

function parseConfig(v: unknown): Partial<MatchConfig> | null {
  if (v === undefined) return {};
  if (!isObj(v)) return null;
  const out: Partial<MatchConfig> = {};
  for (const k of ['lives', 'tickSeconds', 'puzzleCount', 'maxPlayers'] as const) {
    if (v[k] !== undefined) {
      if (!isInt(v[k])) return null;
      out[k] = v[k];
    }
  }
  const langSet = new Set<string>(BABELGRAM_LANGS);
  if (v.mode !== undefined) {
    if (v.mode !== 'classic' && v.mode !== 'babelgram') return null;
    out.mode = v.mode;
  }
  if (v.helperMode !== undefined) {
    if (v.helperMode !== 'own' && v.helperMode !== 'puzzle') return null;
    out.helperMode = v.helperMode;
  }
  if (v.classicLang !== undefined) {
    if (!isStr(v.classicLang, 8) || !langSet.has(v.classicLang)) return null;
    out.classicLang = v.classicLang as LangCode;
  }
  if (v.languages !== undefined) {
    if (!Array.isArray(v.languages) || v.languages.length > 20 || !v.languages.every((l) => isStr(l, 8) && langSet.has(l))) {
      return null;
    }
    out.languages = v.languages as LangCode[];
  }
  if (v.categories !== undefined) {
    if (!Array.isArray(v.categories) || v.categories.length > 20 || !v.categories.every((c) => isStr(c, 32))) {
      return null;
    }
    out.categories = v.categories as string[];
  }
  return out;
}

/** Opcionális nyelvkód: undefined, ha nincs megadva; null, ha érvénytelen. */
function parseLang(v: unknown): LangCode | undefined | null {
  if (v === undefined) return undefined;
  return isStr(v, 8) && (BABELGRAM_LANGS as readonly string[]).includes(v) ? (v as LangCode) : null;
}

/** JSON szövegből érvényes kliensüzenet, vagy null. */
export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > 4096) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(v) || typeof v.t !== 'string') return null;
  switch (v.t) {
    case 'hello':
      if (!isInt(v.protocolVersion)) return null;
      if (v.sessionToken !== undefined && !isStr(v.sessionToken, 128)) return null;
      return { t: 'hello', protocolVersion: v.protocolVersion, ...(v.sessionToken ? { sessionToken: v.sessionToken as string } : {}) };
    case 'create_room': {
      if (!isStr(v.name, 64) || !isStr(v.avatar, 32)) return null;
      const config = parseConfig(v.config);
      const lang = parseLang(v.lang);
      if (!config || lang === null) return null;
      return { t: 'create_room', name: v.name, avatar: v.avatar, config, ...(lang ? { lang } : {}) };
    }
    case 'join_room': {
      if (!isStr(v.code, 16) || !isStr(v.name, 64) || !isStr(v.avatar, 32)) return null;
      const lang = parseLang(v.lang);
      if (lang === null) return null;
      return { t: 'join_room', code: v.code, name: v.name, avatar: v.avatar, ...(lang ? { lang } : {}) };
    }
    case 'watch_room':
      if (!isStr(v.code, 16)) return null;
      return { t: 'watch_room', code: v.code };
    case 'pick':
      if (!isStr(v.char, 8) || !isInt(v.tickNo) || !isStr(v.actionId, 64)) return null;
      return { t: 'pick', char: v.char, tickNo: v.tickNo, actionId: v.actionId };
    case 'update_config': {
      const config = parseConfig(v.config);
      if (!config) return null;
      return { t: 'update_config', config };
    }
    case 'remove_player':
      if (!isStr(v.playerId, 64)) return null;
      return { t: 'remove_player', playerId: v.playerId };
    case 'stay_for_next':
      if (typeof v.stays !== 'boolean') return null;
      return { t: 'stay_for_next', stays: v.stays };
    case 'ping':
      if (typeof v.at !== 'number') return null;
      return { t: 'ping', at: v.at };
    case 'start':
    case 'pause':
    case 'cancel_pause':
    case 'resume':
    case 'close_room':
    case 'start_next':
    case 'ready_next':
    case 'leave':
      return { t: v.t };
    default:
      return null;
  }
}

// ---------- Avatárok (helyőrző emoji-állatok) ----------

export const AVATARS = {
  fox: '🦊', cat: '🐱', dog: '🐶', owl: '🦉', frog: '🐸', bear: '🐻', panda: '🐼', koala: '🐨',
  tiger: '🐯', lion: '🦁', rabbit: '🐰', monkey: '🐵', penguin: '🐧', unicorn: '🦄', octopus: '🐙', turtle: '🐢',
} as const;

export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];

export function avatarEmoji(id: string): string {
  return (AVATARS as Record<string, string>)[id] ?? '🦊';
}

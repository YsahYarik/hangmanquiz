import { lettersOf, maskText, type MaskCell } from './text';
import { canPick, currentPuzzle, isSeated, puzzleLang, standings, winners, type Standing } from './match';
import type { LangCode } from './languages';
import { seededRng, shuffle } from './rng';
import type {
  MatchConfig,
  MatchEndReason,
  Phase,
  PresenceStatus,
  Puzzle,
  RoundEndReason,
  RoundRole,
  TickResult,
} from './types';

/**
 * A kliensnek küldhető nyilvános állapot. Nem tartalmaz megfejtést, rejtett helpert,
 * jövőbeli feladványszöveget és mások még titkos tippjét.
 */
export interface PublicHelperView {
  /** A segítség nyelve. */
  lang: LangCode;
  label: string;
  mask: MaskCell[];
  /** Arányosan nyíló (saját nyelvű) segítség-e. */
  proportional: boolean;
}

export interface PublicPuzzleView {
  category: string;
  lang: LangCode;
  mask: MaskCell[];
  /** A nézőnek szóló segítség (saját nyelvén, ha van). */
  helper: PublicHelperView | null;
  /** Kijelzőnek: a jelen lévő játékosok nyelvein (váltakozva mutatható). */
  helpers: PublicHelperView[];
  /** A feladvány nyelvének betűpontjai (nyilvános adat, a billentyűzethez). */
  scores: Record<string, number>;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  presence: PresenceStatus;
  role: RoundRole;
  score: number;
  roundScore: number;
  lives: number;
  /** Elfogadott tippje van-e az aktuális ciklusban. A karakter rejtett. */
  hasPicked: boolean;
  isHost: boolean;
  staysForNext: boolean;
  readyNext: boolean;
}

export interface PublicState {
  rulesVersion: string;
  contentVersion: string;
  stateVersion: number;
  phase: Phase;
  config: MatchConfig;
  roundIndex: number;
  puzzleCount: number;
  tickNo: number;
  usedChars: string[];
  puzzle: PublicPuzzleView | null;
  previews: PublicPuzzleView[];
  players: PublicPlayer[];
  hostId: string;
  pauseRequested: boolean;
  lastTick: TickResult | null;
  lastRoundEnd: RoundEndReason | null;
  afkKickedLastRound: string[];
  endReason: MatchEndReason | null;
  standings: Standing[];
  winners: string[];
  /** Csak a nézőnek szóló rész (játékosnál). */
  you: {
    playerId: string;
    presence: PresenceStatus;
    pick: string | null;
    canPick: boolean;
    /** Figyelmeztetés: egy teljes feladványt kihagyott, a következőben tippelnie kell. */
    afkWarning: boolean;
    lang: LangCode;
  } | null;
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Arányos felfedés: a segítség betűhelyeiből annyi nyílik, amekkora hányada a főfeladványnak
 * felfedett. A sorrend véletlen, de feladványonként és nyelvenként rögzített.
 */
function proportionalMask(value: string, lang: LangCode, fraction: number, seed: string): MaskCell[] {
  const full = maskText(value, lettersOf(value, lang), lang);
  const letterIdx = full.flatMap((c, i) => (c.kind === 'letter' ? [i] : []));
  const k = fraction >= 1 ? letterIdx.length : Math.floor(fraction * letterIdx.length);
  const open = new Set(shuffle(letterIdx, seededRng(hashSeed(seed))).slice(0, k));
  return full.map((c, i) => (c.kind === 'letter' && !open.has(i) ? { kind: 'letter', char: null } : c));
}

function fractionRevealed(mask: MaskCell[]): number {
  let total = 0;
  let shown = 0;
  for (const c of mask) {
    if (c.kind !== 'letter') continue;
    total++;
    if (c.char !== null) shown++;
  }
  return total === 0 ? 1 : shown / total;
}

function localHelper(p: Puzzle, lang: LangCode, fraction: number): PublicHelperView | null {
  const h = p.localHelpers?.[lang];
  if (!h) return null;
  return { lang, label: h.label, mask: proportionalMask(h.value, lang, fraction, `${p.id}:${lang}`), proportional: true };
}

function viewPuzzle(
  p: Puzzle,
  revealed: ReadonlySet<string>,
  viewerLangs: readonly LangCode[],
  roundOver: boolean,
  scores: Record<string, number>,
): PublicPuzzleView {
  const lang = puzzleLang(p);
  const mask = maskText(p.text, revealed, lang);
  if (p.helper) {
    const h: PublicHelperView = { lang, label: p.helper.label, mask: maskText(p.helper.value, revealed, lang), proportional: false };
    return { category: p.category, lang, mask, helper: h, helpers: [h], scores };
  }
  if (p.localHelpers) {
    const fraction = roundOver ? 1 : fractionRevealed(mask);
    const helpers = viewerLangs.map((l) => localHelper(p, l, fraction)).filter((h): h is PublicHelperView => h !== null);
    // Ha a néző nyelvén nincs segítség: angol, majd a feladvány nyelve.
    const fallback = helpers[0] ?? localHelper(p, 'en', fraction) ?? localHelper(p, lang, fraction);
    return { category: p.category, lang, mask, helper: fallback, helpers: helpers.length ? helpers : fallback ? [fallback] : [], scores };
  }
  return { category: p.category, lang, mask, helper: null, helpers: [], scores };
}

function hiddenPreview(p: Puzzle): PublicPuzzleView {
  const lang = puzzleLang(p);
  const none = new Set<string>();
  const helper: PublicHelperView | null = p.helper
    ? { lang, label: p.helper.label, mask: maskText(p.helper.value, none, lang), proportional: false }
    : null;
  return { category: p.category, lang, mask: maskText(p.text, none, lang), helper, helpers: helper ? [helper] : [], scores: {} };
}

export function publicView(
  state: import('./types').MatchState,
  viewerId: string | null,
): PublicState {
  const puzzle = currentPuzzle(state);
  const roundOver = state.phase === 'roundEnd' || state.phase === 'paused' ||
    (state.phase === 'matchEnd' && state.lastRoundEnd !== null);
  const inGame = state.phase !== 'lobby' && state.phase !== 'aborted' && puzzle !== undefined;

  let revealed: Set<string> = new Set(state.usedChars);
  if (roundOver && puzzle) {
    const lang = puzzleLang(puzzle);
    revealed = new Set([...lettersOf(puzzle.text, lang), ...(puzzle.helper ? lettersOf(puzzle.helper.value, lang) : [])]);
  }

  const previews = inGame
    ? state.puzzles.slice(state.roundIndex + 1, state.roundIndex + 3).map(hiddenPreview)
    : [];

  const viewer = viewerId ? state.players.find((p) => p.id === viewerId) : undefined;
  // Kijelzőnél (nincs néző) a jelen lévő játékosok nyelvei, csatlakozási sorrendben.
  const viewerLangs: LangCode[] = viewer
    ? [viewer.lang]
    : [...new Set(state.players.filter((p) => p.presence === 'connected').map((p) => p.lang))];

  return {
    rulesVersion: state.rulesVersion,
    contentVersion: state.contentVersion,
    stateVersion: state.stateVersion,
    phase: state.phase,
    config: state.config,
    roundIndex: state.roundIndex,
    puzzleCount: state.phase === 'lobby' ? state.config.puzzleCount : state.puzzles.length,
    tickNo: state.tickNo,
    usedChars: state.usedChars.slice(),
    puzzle: inGame && puzzle ? viewPuzzle(puzzle, revealed, viewerLangs, roundOver, state.scoreTables[puzzleLang(puzzle)]?.scores ?? {}) : null,
    previews,
    players: state.players
      .filter((p) => isSeated(p) || p.score > 0)
      .filter((p) => p.presence !== 'removed')
      .map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        presence: p.presence,
        role: p.role,
        score: p.score,
        roundScore: p.roundScore,
        lives: p.lives,
        hasPicked: p.pick !== null,
        isHost: p.id === state.hostId,
        staysForNext: p.staysForNext,
        readyNext: p.readyNext,
      })),
    hostId: state.hostId,
    pauseRequested: state.pauseRequested,
    lastTick: state.lastTick,
    lastRoundEnd: state.lastRoundEnd,
    afkKickedLastRound: state.afkKickedLastRound.slice(),
    endReason: state.endReason,
    standings: standings(state),
    winners: winners(state),
    you: viewer
      ? {
          playerId: viewer.id,
          presence: viewer.presence,
          pick: viewer.pick,
          canPick: state.phase === 'tick' && canPick(viewer),
          afkWarning: viewer.afkStreak >= 1 && isSeated(viewer),
          lang: viewer.lang,
        }
      : null,
  };
}

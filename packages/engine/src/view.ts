import { lettersOf, maskText, type MaskCell } from './text.js';
import { canPick, currentPuzzle, isSeated, standings, winners, type Standing } from './match.js';
import type {
  MatchConfig,
  MatchEndReason,
  Phase,
  PresenceStatus,
  Puzzle,
  RoundEndReason,
  RoundRole,
  TickResult,
} from './types.js';

/**
 * A kliensnek küldhető nyilvános állapot. Nem tartalmaz megfejtést, rejtett helpert,
 * jövőbeli feladványszöveget és mások még titkos tippjét.
 */
export interface PublicPuzzleView {
  category: string;
  mask: MaskCell[];
  helper: { label: string; mask: MaskCell[] } | null;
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
  } | null;
}

function viewPuzzle(p: Puzzle, revealed: ReadonlySet<string>): PublicPuzzleView {
  return {
    category: p.category,
    mask: maskText(p.text, revealed),
    helper: p.helper ? { label: p.helper.label, mask: maskText(p.helper.value, revealed) } : null,
  };
}

export function publicView(
  state: import('./types.js').MatchState,
  viewerId: string | null,
): PublicState {
  const puzzle = currentPuzzle(state);
  const roundOver = state.phase === 'roundEnd' || state.phase === 'paused' ||
    (state.phase === 'matchEnd' && state.lastRoundEnd !== null);
  const inGame = state.phase !== 'lobby' && state.phase !== 'aborted' && puzzle !== undefined;

  let revealed: Set<string> = new Set(state.usedChars);
  if (roundOver && puzzle) {
    revealed = new Set([...lettersOf(puzzle.text), ...(puzzle.helper ? lettersOf(puzzle.helper.value) : [])]);
  }

  const empty = new Set<string>();
  const previews = inGame
    ? state.puzzles.slice(state.roundIndex + 1, state.roundIndex + 3).map((p) => viewPuzzle(p, empty))
    : [];

  const viewer = viewerId ? state.players.find((p) => p.id === viewerId) : undefined;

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
    puzzle: inGame && puzzle ? viewPuzzle(puzzle, revealed) : null,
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
        }
      : null,
  };
}

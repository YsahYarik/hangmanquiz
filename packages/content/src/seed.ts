import type { Puzzle, ScoreTable } from '@hq/engine';
import { validatePuzzles, type Issue, type ValidationOptions, DEFAULT_VALIDATION } from './validate';

export interface ContentSeed {
  contentVersion: string;
  /** Igaz, ha tesztállomány: nem végleges, nem ellenőrzött tartalom. */
  test: boolean;
  scoreTable: ScoreTable;
  puzzles: Puzzle[];
}

/** Ezek a figyelmeztetések kizárják a feladványt a seedből, amíg ember jóvá nem hagyja. */
const EXCLUDING_WARNINGS: ReadonlySet<Issue['code']> = new Set(['duplicate_text', 'sensitive', 'alternatives']);

/** Kézi jóváhagyások: feladványazonosító → jóváhagyott figyelmeztetéskódok. */
export type Approvals = Record<string, readonly string[]>;

export interface BuildResult {
  seed: ContentSeed;
  issues: Issue[];
  excluded: { id: string; reasons: string[] }[];
}

export function buildSeed(
  puzzles: readonly Puzzle[],
  scoreTable: ScoreTable,
  contentVersion: string,
  options: ValidationOptions = DEFAULT_VALIDATION,
  approvals: Approvals = {},
): BuildResult {
  const issues = validatePuzzles(puzzles, options);
  const reasons = new Map<string, string[]>();
  for (const i of issues) {
    if (!i.puzzleId) continue;
    const approved = i.severity === 'warning' && (approvals[i.puzzleId] ?? []).includes(i.code);
    if (i.severity === 'error' || (EXCLUDING_WARNINGS.has(i.code) && !approved)) {
      reasons.set(i.puzzleId, [...(reasons.get(i.puzzleId) ?? []), i.code]);
    }
  }
  return {
    seed: {
      contentVersion,
      test: true,
      scoreTable,
      puzzles: puzzles.filter((p) => !reasons.has(p.id)),
    },
    issues,
    excluded: [...reasons].map(([id, r]) => ({ id, reasons: r })),
  };
}

export * from './categories';
export * from './csv';
export * from './normalize';
export * from './seed';
export * from './validate';

export * from './babel';
export * from './build';
export * from './sheet';

import type { LangCode, ScoreTable } from '@hq/engine';
import seedJson from '../data/seed/content_hu.json' with { type: 'json' };
import conceptsJson from '../data/babel/concepts.json' with { type: 'json' };
import scoresJson from '../data/scores/letter_scores.json' with { type: 'json' };
import type { ConceptBundle } from './babel';
import type { GameContent } from './build';
import type { ContentSeed } from './seed';

/** A beépített magyar tesztállomány. */
export const BUNDLED_SEED = seedJson as ContentSeed;

/** A beépített teljes tartalom (Classic + Babelgram). Élesben a szerver a Supabase-ből tölti. */
export const BUNDLED_CONTENT: GameContent = {
  contentVersion: `${BUNDLED_SEED.contentVersion}+${(conceptsJson as { contentVersion: string }).contentVersion}`,
  scoreTables: Object.fromEntries(
    Object.entries(scoresJson as Record<string, { version: string; scores: Record<string, number> }>).map(
      ([lang, t]) => [lang, { version: t.version, scores: t.scores } satisfies ScoreTable],
    ),
  ) as Partial<Record<LangCode, ScoreTable>>,
  classicExtra: { hu: BUNDLED_SEED.puzzles },
  concepts: conceptsJson as unknown as ConceptBundle,
};

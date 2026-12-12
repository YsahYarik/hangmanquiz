export * from './categories';
export * from './csv';
export * from './normalize';
export * from './seed';
export * from './validate';

import seedJson from '../data/seed/content_hu.json' with { type: 'json' };
import type { ContentSeed } from './seed';

/** A beépített (teszt) tartalom. Élesben a szerver a Supabase-ből tölti. */
export const BUNDLED_SEED = seedJson as ContentSeed;
export * from './babel';

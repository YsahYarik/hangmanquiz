export * from './categories.js';
export * from './csv.js';
export * from './normalize.js';
export * from './seed.js';
export * from './validate.js';

import seedJson from '../data/seed/content_hu.json' with { type: 'json' };
import type { ContentSeed } from './seed.js';

/** A beépített (teszt) tartalom. Élesben a szerver a Supabase-ből tölti. */
export const BUNDLED_SEED = seedJson as ContentSeed;

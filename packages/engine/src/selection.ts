import { shuffle } from './rng.js';
import type { Puzzle, Rng } from './types.js';

/**
 * Feladványsorsolás: kategóriánként közel egyenletes elosztás, kategórián belül véletlen.
 * Meccsen belül nincs ismétlés. Ha kevés a feladvány, a lehető legtöbbet adja vissza.
 */
export function selectPuzzles(
  pool: readonly Puzzle[],
  count: number,
  categories: readonly string[],
  rng: Rng,
): Puzzle[] {
  const allowed = categories.length > 0 ? new Set(categories) : null;
  const byCat = new Map<string, Puzzle[]>();
  for (const p of pool) {
    if (allowed && !allowed.has(p.category)) continue;
    const list = byCat.get(p.category) ?? [];
    list.push(p);
    byCat.set(p.category, list);
  }
  const queues = shuffle([...byCat.keys()].sort(), rng).map((cat) => shuffle(byCat.get(cat)!, rng));
  const out: Puzzle[] = [];
  while (out.length < count && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next) out.push(next);
      if (out.length >= count) break;
    }
  }
  // A kategóriák körbeforgása helyett a sorrendet is keverjük, hogy ne legyen kiszámítható.
  return shuffle(out, rng);
}

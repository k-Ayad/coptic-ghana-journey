import { MATTHEW } from './matthew.config';

/** order[slot] = the coin sitting in that slot. Coin i is correct in slot i. */
export type Order = number[];

export const solved = (o: Order): boolean => o.every((c, s) => c === s);
export const isLocked = (o: Order, slot: number): boolean => o[slot] === slot;

/**
 * Seeded shuffle where NO coin starts in its correct slot (so slot 1 is wrong
 * too). Rejection sampling over Fisher–Yates; Sattolo's algorithm (always one
 * cycle, so always a derangement) is the guaranteed fallback.
 */
export function shuffle(n: number, rand: () => number): Order {
  for (let attempt = 0; attempt < 200; attempt++) {
    const o = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    if (o.every((c, s) => c !== s)) return o;
  }
  const o = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * i);
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}

/** Swap two slots. Locked coins never move, so a swap touching one is refused (returns the same array). */
export function swap(o: Order, a: number, b: number): Order {
  if (a === b || isLocked(o, a) || isLocked(o, b)) return o;
  const next = o.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/** Assist: the lowest slot holding a wrong coin, and the slot that coin belongs in. */
export function hintFor(o: Order): { slot: number; target: number } | null {
  const slot = o.findIndex((c, s) => c !== s);
  return slot < 0 ? null : { slot, target: o[slot] };
}

export function starsFor(moves: number): 1 | 2 | 3 {
  return moves <= MATTHEW.threeStarMoves ? 3 : moves <= MATTHEW.twoStarMoves ? 2 : 1;
}

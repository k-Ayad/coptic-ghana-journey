/** Antony's Basket (spec §7.9). Every number lives here. */
export const BASKET = {
  spokes: 8,
  rows: 4,
  bpm: [84, 92, 100, 108] as readonly number[],
  perfectMs: 90,
  goodMs: 160,
  /** Auto-offset: average Δ of the first N hits, applied if |avg| > threshold. */
  calibHits: 4,
  calibThresholdMs: 40,
  /** Count-in before beat 0. */
  leadMs: 2000,
  /** Click scheduled this far ahead when on the audio clock. */
  lookaheadMs: 100,
  streakColours: 8,
  bolga: ['#c0392b', '#e1b12c', '#2e8b57', '#2a1f17'] as readonly string[],
  straw: '#a9742f',
  strawFaded: '#f3ead2',
  diameter: { portrait: 300, landscape: 260 },
  finaleMs: 3200,
  gifts: ['Book', 'Pencils', 'Ball', 'Bread'] as readonly string[],
  stars: { three: 0.9, two: 0.7 },
  hapticMs: 10,
} as const;

export const BEATS = BASKET.spokes * BASKET.rows;

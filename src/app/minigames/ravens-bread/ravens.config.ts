/** Every number for The Raven's Bread (spec §7.6) lives here. */
export const RAVEN = {
  plots: 9,
  cols: 3,
  energyMax: 10,
  breadEnergy: 5,
  /** Plot timings. */
  wateredMs: 300,
  growMs: 4000,
  /** At 0 energy an action still works but takes this long. */
  tiredMs: 600,
  /** Raven: a flight every 7 s, ±1.5 s seeded jitter. */
  ravenEveryMs: 7000,
  ravenJitterMs: 1500,
  ravenFlightMs: 3600,
  ravenAssistEveryMs: 3000,
  ravenAssistFlightMs: 2400,
  breadFallPxPerS: 40,
  /** A loaf that lands on the grid is collected after this long. */
  breadLandedMs: 2000,
  harvestsToWin: 12,
  /** Monastery stages at these harvest counts. */
  stages: [3, 6, 9, 12],
  stageNames: ['Main gates', 'Church', 'Retreat & conference house', 'School'],
  celebrationMs: 1500,
  /** Stars on active play time: ≤ 75 s → 3, ≤ 110 s → 2, else 1. */
  threeStarMs: 75_000,
  twoStarMs: 110_000,
  /** Assist: after this long growth is instant and the raven drops every 3 s. */
  assistAfterMs: 120_000,
  crops: ['Maize', 'Cassava', 'Plantain', 'Pepper'],
  scorePerHarvest: 100,
  hapticMs: 12,
} as const;

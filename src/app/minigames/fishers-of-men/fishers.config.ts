/** Every number for Fishers of Men (spec §7.3) lives here. */
export const FISH = {
  verse: ['Follow', 'me', 'and', 'I', 'will', 'make', 'you', 'fishers', 'of', 'men'],
  fullVerse: 'Follow me, and I will make you fishers of men.',
  reference: 'Matthew 4:19',
  /** Sky/sand band at the top, as a share of the play-area height. */
  skyShare: 0.18,
  lanes: { portrait: 3, landscape: 4 },
  speedMin: 60,
  speedMax: 120,
  /** Downward drift, logical px/s. */
  driftSpeed: 25,
  maxFish: 5,
  /** Catch zone: canoe width × this many px, at the canoe's top. */
  catchBandPx: 24,
  canoe: {
    portrait: { w: 96, h: 44, bottom: 40 },
    landscape: { w: 84, h: 38, bottom: 26 },
  },
  /** Canoe follows the pointer with x += (target − x)(1 − e^(−k·dt)). */
  followRate: 9,
  keySpeed: 340,
  fishH: 34,
  fadeMs: 300,
  fadeInMs: 280,
  flipMs: 650,
  caughtMs: 260,
  splashMs: 520,
  /** Decoy spawn gap range, seconds. */
  spawnMin: 0.9,
  spawnMax: 1.6,
  verseMs: 2000,
  /** Assist: after this long decoys stop and the needed fish steers to the canoe. */
  assistAfterMs: 60_000,
  assistSteer: 1.6,
  /** Stars: ≤ 1 wrong → 3, ≤ 4 → 2, else 1. */
  threeStarMaxWrong: 1,
  twoStarMaxWrong: 4,
  scorePerWord: 50,
  scorePerWrong: 15,
  hapticMs: 12,
  /** Max backing-store pixels per CSS pixel (spec: DPR ≤ 2). */
  maxDpr: 2,
} as const;

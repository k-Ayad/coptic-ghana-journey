/** Every number for Matthew's Table (spec §7.7) lives here. */
export const MATTHEW = {
  /** KJV, Matthew 5:9. Coin i belongs in slot i. */
  coins: ['Blessed', 'are the', 'peacemakers:', 'for they', 'shall be', 'called', 'the children', 'of God.'],
  reference: 'Matthew 5:9',
  cols: 4,
  swapMs: 240,
  /** Without speech, the words light up one at a time. */
  wordMs: 350,
  /** Speech: rate, and the longest we wait for it before moving on. */
  speechRate: 0.9,
  speechMaxMs: 12_000,
  holdAfterMs: 900,
  /** Stars: ≤ 8 moves → 3, ≤ 12 → 2, else 1. */
  threeStarMoves: 8,
  twoStarMoves: 12,
  /** Assist: after this many moves one wrong coin glows each turn. */
  assistAfterMoves: 20,
  scorePerCoin: 100,
  scorePerExtraMove: 10,
  hapticMs: 12,
} as const;

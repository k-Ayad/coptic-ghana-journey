/** Every number for Echo the Choir (spec §7.1) lives here. */
export const ECHO = {
  rounds: 5,
  /** Round r plays r + 1 notes: 2, 3, 4, 5, 6. */
  startLength: 2,
  /** Time per note in ms, by round. */
  noteMs: [600, 600, 500, 500, 450],
  /** A pad stays lit for this share of the note time, at most litMaxMs. */
  litFraction: 0.7,
  litMaxMs: 400,
  tapLitMs: 180,
  shakeMs: 420,
  leadInMs: 700,
  wrongReplayMs: 650,
  betweenRoundsMs: 850,
  /** Assist: after this many mistakes in one round the playback slows and the next pad glows. */
  assistMistakes: 3,
  assistSlow: 1.3,
  finaleNoteMs: 330,
  finaleEndMs: 900,
  /** Triangle pitch steps for the finale melody (semitones above 2.1 kHz). */
  finaleSemitones: [0, 2, 4, 7, 9, 12],
  /** Stars: 0 mistakes → 3, up to this many → 2, else 1. */
  twoStarMaxMistakes: 2,
  scorePerRound: 100,
  scorePerMistake: 25,
  hapticMs: 12,
  keys: { a: 0, s: 1, d: 2, '1': 0, '2': 1, '3': 2 } as Record<string, number>,
} as const;

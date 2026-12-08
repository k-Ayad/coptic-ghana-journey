/** Every number for Across the Volta (spec §7.5) lives here. */
export const VOLTA = {
  courseSeconds: 55,
  /** Scroll speed at normal pace, logical px/s. */
  scroll: 140,
  /** Steering speed (eased), logical px/s. */
  lateral: 160,
  lateralEase: 8,
  logs: 8,
  crates: 10,
  logSlow: 0.5,
  logSlowMs: 1500,
  bankSlow: 0.7,
  /** Gentle push back toward the river's centre while touching a bank, px/s. */
  bankPush: 70,
  wobbleMs: 600,
  landingMs: 2500,
  /** Canoe sits at this share of the play-area height. */
  canoeY: 0.75,
  river: { portrait: 0.7, landscape: 0.45 },
  /** Course layout: objects start/stop this far from the ends, spaced evenly with jitter. */
  startPad: 520,
  endPad: 460,
  jitter: 58,
  /** Min distance between any two objects; with 160 px/s steering it lets the canoe cross the widest river. */
  minGap: 272,
  /** Canoe hit box half-size and object boxes. */
  canoe: { hw: 13, hh: 24 },
  log: { hw: 32, hh: 11 },
  crate: { hw: 14, hh: 14 },
  /** Stars: crates ≥ 8 and hits ≤ 2 → 3; crates ≥ 5 → 2; else 1. */
  threeStarCrates: 8,
  threeStarMaxHits: 2,
  twoStarCrates: 5,
  scorePerCrate: 100,
  scorePerHit: 20,
  hapticMs: 12,
  keys: { arrowleft: -1, a: -1, arrowright: 1, d: 1 } as Record<string, number>,
} as const;

export const COURSE_LENGTH = VOLTA.courseSeconds * VOLTA.scroll;

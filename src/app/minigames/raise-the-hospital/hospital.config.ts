/** Raise the Hospital (spec §7.8). Every number lives here. */
export const HOSPITAL = {
  floors: ['Foundation', 'Entrance', 'Medical centre', 'Laboratory', 'Wards', 'Specialty clinics', 'Offices', 'Roof & cross'] as readonly string[],
  /** Block width at the start (logical px). */
  startWidth: { portrait: 200, landscape: 240 },
  blockH: 36,
  periodStartS: 2.4,
  periodStepS: 0.15,
  periodMinS: 1.4,
  dropMs: 300,
  /** |centre offset| ≤ this is a perfect drop. */
  perfectPx: 6,
  perfectGrowPx: 8,
  /** Overlap below this is a miss. */
  missOverlapPx: 24,
  /** Assist: after this many misses on one floor… */
  assistMisses: 3,
  /** …the swing is this much slower (speed × 0.6). */
  assistSlow: 0.4,
  /** Camera keeps the tower top at this fraction of the height. */
  towerTopAt: 0.55,
  cameraStiffness: 5,
  /** Gap between the tower top and the swinging block. */
  swingGap: 78,
  crossMs: 1100,
  cardDelayMs: 600,
  stars: { perfect3: 5, perfect2: 2 },
  endText: 'The real St. Mary hospital is being built in Abeka.',
  hapticMs: 12,
} as const;

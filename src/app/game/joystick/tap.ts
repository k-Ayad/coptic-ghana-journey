/** A press is a TAP (not the start of a walk) when it is short and barely moves (spec §9.3). */
export const TAP_MAX_MS = 220;
export const TAP_MAX_MOVE_PX = 10;

export const isTap = (durationMs: number, maxMovePx: number): boolean =>
  durationMs < TAP_MAX_MS && maxMovePx < TAP_MAX_MOVE_PX;

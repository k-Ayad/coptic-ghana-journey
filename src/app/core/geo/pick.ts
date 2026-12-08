/** Which place did a tap hit? Pure, so it is easy to test (spec §9.3). */
export interface PickablePlace {
  name: string;
  /** World px. */
  x: number;
  y: number;
  /** Hidden in the zoomed-out view (minor cities). */
  minor?: boolean;
}

export interface PickView {
  /** Camera centre in world px, zoom in screen px per world px. */
  x: number;
  y: number;
  zoom: number;
  viewW: number;
  viewH: number;
}

export const PLACE_HIT_PX = 28;

/** Tap position (px inside the view) → world px. */
export const screenToWorld = (v: PickView, sx: number, sy: number) => ({
  x: (sx - v.viewW / 2) / v.zoom + v.x,
  y: (sy - v.viewH / 2) / v.zoom + v.y,
});

/** Nearest place within `hitPx` SCREEN px of the tap; minor cities don't count when `far`. */
export function pickPlace<T extends PickablePlace>(places: readonly T[], v: PickView, sx: number, sy: number, far: boolean, hitPx = PLACE_HIT_PX): T | null {
  let best: T | null = null;
  let bestD = hitPx;
  for (const p of places) {
    if (far && p.minor) continue;
    const d = Math.hypot((p.x - v.x) * v.zoom + v.viewW / 2 - sx, (p.y - v.y) * v.zoom + v.viewH / 2 - sy);
    if (d <= bestD) { best = p; bestD = d; }
  }
  return best;
}

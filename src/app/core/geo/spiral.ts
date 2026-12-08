import { Point } from './projection';
import { isWalkable } from './walkable';

/**
 * Nearest walkable point: the point itself, else a spiral of rings 10 px apart
 * up to `maxR` (spec §9.5). Returns null when nothing is walkable in range.
 */
export function findWalkable(x: number, y: number, step = 10, maxR = 200, ok: (x: number, y: number) => boolean = isWalkable): Point | null {
  if (ok(x, y)) return { x, y };
  for (let r = step; r <= maxR; r += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (ok(px, py)) return { x: px, y: py };
    }
  }
  return null;
}

import { GHANA_RINGS, LAKE_VOLTA_RINGS } from './ghana-geo.generated';

/** Even–odd point-in-polygon on a flat [x0,y0,x1,y1,…] ring. */
function inRing(ring: number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1];
    const xj = ring[j], yj = ring[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function inRings(rings: number[][], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    if (inRing(ring, x, y)) inside = !inside; // handles holes
  }
  return inside;
}

/** True if a point is on Ghana's land (inside the border, not in Lake Volta). */
export function isWalkable(x: number, y: number): boolean {
  return inRings(GHANA_RINGS, x, y) && !inRings(LAKE_VOLTA_RINGS, x, y);
}

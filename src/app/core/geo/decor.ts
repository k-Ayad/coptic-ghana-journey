import { CHURCHES } from '../data/churches.data';
import { churchAnchor } from './church-anchor';
import { CITIES } from '../data/cities.data';
import { WORLD_HEIGHT, WORLD_WIDTH } from './ghana-geo.generated';
import { project } from './projection';
import { isWalkable } from './walkable';

export type DecorKind = 'palm' | 'tree' | 'baobab' | 'shrub' | 'tuft';

export interface Decor {
  kind: DecorKind;
  x: number;
  y: number;
  /** Mirror for variety. */
  flip: boolean;
  scale: number;
}

/** Small deterministic PRNG so the scenery is identical on every load. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Scatter vegetation that follows Ghana's real zones: coastal palms and
 * forest in the south, savanna trees and baobabs in the north.
 * Keeps clear of churches and cities so they stay readable.
 */
export function generateDecor(cell = 190, seed = 288): Decor[] {
  const rand = mulberry32(seed);
  const keepClear = [...CHURCHES.map((c) => churchAnchor(c)), ...CITIES.map((c) => project(c.position))];
  const clear2 = 110 ** 2;
  const items: Decor[] = [];

  for (let gy = 0; gy < WORLD_HEIGHT; gy += cell) {
    for (let gx = 0; gx < WORLD_WIDTH; gx += cell) {
      const x = gx + rand() * cell;
      const y = gy + rand() * cell;
      const r = rand();
      if (!isWalkable(x, y)) continue;
      if (keepClear.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < clear2)) continue;

      const north = 1 - y / WORLD_HEIGHT; // 0 = south coast, 1 = far north
      let kind: DecorKind;
      if (north < 0.22) kind = r < 0.45 ? 'palm' : r < 0.85 ? 'tree' : 'tuft';
      else if (north < 0.5) kind = r < 0.7 ? 'tree' : r < 0.85 ? 'palm' : 'tuft';
      else kind = r < 0.22 ? 'baobab' : r < 0.55 ? 'shrub' : r < 0.75 ? 'tree' : 'tuft';

      items.push({ kind, x: Math.round(x), y: Math.round(y), flip: rand() < 0.5, scale: 0.85 + rand() * 0.35 });
    }
  }
  // Draw back-to-front so lower items overlap higher ones.
  return items.sort((a, b) => a.y - b.y);
}

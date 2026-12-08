// Generates src/app/core/data/cocoa-pods.data.ts (spec §9.4). Run ONCE: node tools/run-ts.mjs tools/gen-pods.ts
// The output is committed as literals; the game never runs this.
import { writeFileSync } from 'node:fs';
import { CHURCHES } from '../src/app/core/data/churches.data';
import { CITIES } from '../src/app/core/data/cities.data';
import { churchAnchor } from '../src/app/core/geo/church-anchor';
import { project } from '../src/app/core/geo/projection';
import { GAME_CONFIG } from '../src/app/core/config/game.config';
import { isWalkable } from '../src/app/core/geo/walkable';

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const avoid = [...CHURCHES.map((c) => churchAnchor(c)), project(GAME_CONFIG.start.position)];
const MIN_AVOID = 120;
const GOLDEN = 2.399963229728653;
const pods: { id: string; city: string; x: number; y: number }[] = [];

CITIES.forEach((city, i) => {
  const rnd = mulberry32(1957 + i * 101); // 1957 = independence year
  const c = project(city.position);
  let angle = rnd() * Math.PI * 2;
  for (let attempt = 0; attempt < 400; attempt++) {
    const r = 90 + rnd() * 60; // 90–150 px from the city
    const x = Math.round(c.x + Math.cos(angle) * r);
    const y = Math.round(c.y + Math.sin(angle) * r);
    const d = Math.hypot(x - c.x, y - c.y);
    const clear = avoid.every((p) => Math.hypot(p.x - x, p.y - y) >= MIN_AVOID);
    const apart = pods.every((p) => Math.hypot(p.x - x, p.y - y) >= 60);
    if (d >= 90 && d <= 150 && isWalkable(x, y) && clear && apart) {
      pods.push({ id: `pod-${i + 1}`, city: city.name, x, y });
      return;
    }
    angle += GOLDEN;
  }
  throw new Error(`no pod position for ${city.name}`);
});

const body = pods.map((p) => `  { id: '${p.id}', city: '${p.city}', x: ${p.x}, y: ${p.y} },`).join('\n');
writeFileSync(
  'src/app/core/data/cocoa-pods.data.ts',
  `/**
 * 12 cocoa pods, one per city (docs/GAME_DESIGN_SPEC.md §9.4). World px, 90–150 px from the city,
 * walkable, ≥ 120 px from every church and the start point.
 * GENERATED once by tools/gen-pods.ts and committed as literals — edit by re-running the script.
 * Pod N reveals "Did you know?" fact N (ghana-facts.data.ts).
 */
export interface CocoaPod {
  id: string;
  city: string;
  x: number;
  y: number;
}

export const COCOA_PODS: readonly CocoaPod[] = [
${body}
];
`
);
console.log(pods.map((p) => `${p.id} ${p.city} ${p.x},${p.y}`).join('\n'));

// Pure checks for the church layout (spec §3.2/§3.3). Run: npm run check:churches
import { CHURCHES } from '../src/app/core/data/churches.data';
import { GAME_CONFIG } from '../src/app/core/config/game.config';
import { churchAnchor } from '../src/app/core/geo/church-anchor';
import { PX_PER_DEGREE, project } from '../src/app/core/geo/projection';
import { YOUTUBE_ID_RE, videoOf, formatDuration } from '../src/app/core/models/church-video';
import { isWalkable } from '../src/app/core/geo/walkable';

const MIN_GAP = 100;
const MIN_SPAWN = 120;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

const spawn = project(GAME_CONFIG.start.position);
const real = CHURCHES.map((c) => project(c.position));
const anchors = CHURCHES.map((c) => churchAnchor(c));
let failures = 0;
const fail = (m: string) => { failures++; console.log('FAIL', m); };

console.log('\n== Land check (real positions) ==');
CHURCHES.forEach((c, i) => {
  const ok = isWalkable(real[i].x, real[i].y);
  console.log(`${ok ? 'ok  ' : 'SEA '} ${c.id.padEnd(26)} ${c.position.lat}, ${c.position.lon}`);
  if (!ok) fail(`${c.id} real position is not walkable`);
});

console.log('\n== Land check (nudged anchors) ==');
CHURCHES.forEach((c, i) => {
  const ok = isWalkable(anchors[i].x, anchors[i].y);
  const n = c.mapNudge ? `nudge ${c.mapNudge.dx},${c.mapNudge.dy}` : 'no nudge';
  console.log(`${ok ? 'ok  ' : 'SEA '} ${c.id.padEnd(26)} ${n}`);
  if (!ok) fail(`${c.id} anchor is not walkable`);
});

console.log('\n== Pairwise distances, world px: real -> rendered ==');
for (let i = 0; i < CHURCHES.length; i++) {
  for (let j = i + 1; j < CHURCHES.length; j++) {
    const r = dist(real[i], real[j]);
    const a = dist(anchors[i], anchors[j]);
    const flag = a < MIN_GAP ? '  <-- UNDER 100' : '';
    if (a < MIN_GAP) fail(`${CHURCHES[i].id} / ${CHURCHES[j].id} rendered ${a.toFixed(1)} px`);
    if (r < 250 || a < 250) console.log(`${CHURCHES[i].shortName.padEnd(15)} ${CHURCHES[j].shortName.padEnd(15)} ${r.toFixed(1).padStart(7)} -> ${a.toFixed(1).padStart(7)}${flag}`);
  }
}

console.log('\n== Spawn clearance (Kotoka) ==');
CHURCHES.forEach((c, i) => {
  const d = dist(spawn, anchors[i]);
  if (d < 400) console.log(`${c.shortName.padEnd(15)} ${d.toFixed(1)} px${d < MIN_SPAWN ? '  <-- UNDER 120' : ''}`);
  if (d < MIN_SPAWN) fail(`${c.id} is ${d.toFixed(1)} px from spawn`);
});

console.log('\n== Videos ==');
CHURCHES.forEach((c) => {
  if (!c.video) return;
  const ok = YOUTUBE_ID_RE.test(c.video.youtubeId) && videoOf(c) !== null;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${c.id.padEnd(26)} ${c.video.youtubeId}`);
  if (!ok) fail(`${c.id} video.youtubeId "${c.video.youtubeId}" is not 11 chars of [A-Za-z0-9_-]`);
});
if (videoOf({ id: 'x', video: { youtubeId: 'bad', title: 't' } }) !== null) fail('videoOf accepted an invalid id');
if (formatDuration(53) !== '0:53' || formatDuration(125) !== '2:05' || formatDuration(undefined) !== '') fail('formatDuration wrong');

// Suggest minimal nudges (only when run with --suggest).
if (process.argv.includes('--suggest')) {
  const p = real.map((r) => ({ ...r }));
  const gap = MIN_GAP + 1, sgap = MIN_SPAWN + 1;
  for (let it = 0; it < 500; it++) {
    let moved = false;
    for (let i = 0; i < p.length; i++) {
      const d = dist(spawn, p[i]);
      if (d < sgap) { const k = (sgap - d) / (d || 1); p[i].x += (p[i].x - spawn.x) * k; p[i].y += (p[i].y - spawn.y) * k; moved = true; }
      for (let j = i + 1; j < p.length; j++) {
        const dd = dist(p[i], p[j]);
        if (dd < gap) {
          const k = (gap - dd) / 2 / (dd || 1);
          const dx = (p[i].x - p[j].x) * k, dy = (p[i].y - p[j].y) * k;
          p[i].x += dx; p[i].y += dy; p[j].x -= dx; p[j].y -= dy; moved = true;
        }
      }
    }
    if (!moved) break;
  }
  console.log('\n== Suggested nudges ==');
  CHURCHES.forEach((c, i) => {
    const dx = Math.round(p[i].x - real[i].x), dy = Math.round(p[i].y - real[i].y);
    if (dx || dy) console.log(`${c.id}: mapNudge: { dx: ${dx}, dy: ${dy} }  (walkable: ${isWalkable(real[i].x + dx, real[i].y + dy)})`);
  });
}
void PX_PER_DEGREE;
console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll church layout checks passed.');
process.exit(failures ? 1 : 0);

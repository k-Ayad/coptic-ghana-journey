// Pure-function checks for Phase 5 games (spec §7.5–7.7). Run: npm run check:engines
import { COURSE_LENGTH, VOLTA } from '../src/app/minigames/across-the-volta/volta.config';
import { itemX, makeCourse, minSpacing, newSail, riverCentre, stepSail, starsFor as voltaStars } from '../src/app/minigames/across-the-volta/volta.engine';
import { MATTHEW } from '../src/app/minigames/matthews-table/matthew.config';
import { hintFor, isLocked, shuffle, solved, starsFor as matthewStars, swap } from '../src/app/minigames/matthews-table/matthew.engine';
import { RAVEN } from '../src/app/minigames/ravens-bread/ravens.config';
import { Plot, actionFor, addBread, advancePlot, applyAction, cropFor, emptyPlot, spend, stageFor, starsFor as ravenStars } from '../src/app/minigames/ravens-bread/ravens.engine';
import { mulberry32 } from '../src/app/minigames/shared/rng';

let failed = 0;
const eq = (name: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n  got      ${JSON.stringify(actual)}\n  expected ${JSON.stringify(expected)}`}`);
};

// ---- Across the Volta -------------------------------------------------------
eq('V1 course length is 55 s × 140 px/s', COURSE_LENGTH, 7700);
const c1 = makeCourse(12345);
eq('V2 8 logs and 10 crates', [c1.filter((i) => i.kind === 'log').length, c1.filter((i) => i.kind === 'crate').length], [8, 10]);
eq('V3 same seed → same course', makeCourse(12345), c1);
eq('V4 different seed → different course', JSON.stringify(makeCourse(999)) !== JSON.stringify(c1), true);
let okGap = true, okRange = true, okU = true;
for (let s = 1; s <= 2000; s++) {
  const c = makeCourse(s * 7919);
  if (minSpacing(c) < VOLTA.minGap) okGap = false;
  if (c.some((i) => i.d < VOLTA.startPad - VOLTA.jitter || i.d > COURSE_LENGTH - VOLTA.endPad + VOLTA.jitter)) okRange = false;
  if (c.some((i) => Math.abs(i.u) > 0.75)) okU = false;
}
eq('V5 2000 seeds: objects ≥ 272 px apart (steering crosses the widest river between any two)', okGap, true);
eq('V6 2000 seeds: all objects inside the course, clear of start and landing', okRange, true);
eq('V7 2000 seeds: all objects inside the river (|u| ≤ 0.75)', okU, true);
// reachability: max lateral travel between neighbours vs widest river (landscape 288 px) 
eq('V8 reach between neighbours ≥ river width', (VOLTA.minGap / VOLTA.scroll) * VOLTA.lateral >= 0.45 * 640 - 0, true);
eq('V9 stars: 8 crates/2 hits → 3; 8/3 → 2; 5/9 → 2; 4/0 → 1; 10/0 → 3', [voltaStars(8, 2), voltaStars(8, 3), voltaStars(5, 9), voltaStars(4, 0), voltaStars(10, 0)], [3, 2, 2, 1, 3]);

// A rollout pilot (tries -1/0/+1 held for 0.7 s, looks at the true physics) plays 200 seeded courses
// on both river widths. If it can take every crate without a hit, the course is passable.
function pilot(seed: number, W: number, riverW: number) {
  const course = makeCourse(seed);
  const st = newSail();
  let crates = 0, hits = 0, steps = 0;
  const dt = 1 / 30;
  const clone = () => course.map((i) => ({ ...i }));
  while (st.dist < COURSE_LENGTH && steps++ < 30 * 200) {
    let best = 0, bestScore = -Infinity;
    for (const dir of [-1, 0, 1]) {
      const r = { ...st }, items = clone();
      let c = 0, l = 0;
      for (let k = 0; k < 21; k++) { const e = stepSail(r, items, dir, dt, W, riverW); c += e.crates.length; l += e.logs.length; if (e.logs.length) r.slowT = VOLTA.logSlowMs; }
      const next = items.filter((i) => !i.done && i.kind === 'crate' && i.d > r.dist - 20).sort((a, b) => a.d - b.d)[0];
      const cx = riverCentre(r.dist, W, riverW) + r.off;
      const err = next ? Math.abs(cx - itemX(next, W, riverW)) * Math.min(1, 300 / Math.max(60, next.d - r.dist)) : 0;
      const score = c * 1000 - l * 3000 - err - (r.touching ? 40 : 0);
      if (score > bestScore) { bestScore = score; best = dir; }
    }
    const e = stepSail(st, course, best, dt, W, riverW);
    crates += e.crates.length; hits += e.logs.length;
    if (e.logs.length) st.slowT = VOLTA.logSlowMs;
  }
  return { crates, hits, reached: st.dist >= COURSE_LENGTH };
}
for (const [label, W, riverW] of [['portrait (river 252 px)', 360, 252], ['landscape (river 288 px)', 640, 288]] as const) {
  let perfect = 0, minCrates = 99, maxHits = 0, notReached = 0;
  for (let k = 1; k <= 200; k++) { const r = pilot(k * 104729, W, riverW); if (r.crates === 10 && r.hits === 0) perfect++; minCrates = Math.min(minCrates, r.crates); maxHits = Math.max(maxHits, r.hits); if (!r.reached) notReached++; }
  console.log(`INFO  V10 pilot on 200 seeds, ${label}: ${perfect} perfect (10 crates, 0 hits); worst case ${minCrates} crates, ${maxHits} hits`);
  eq(`V10 ${label}: every course is finished and the pilot never gets fewer than 10 crates`, [notReached, minCrates], [0, 10]);
}

// ---- The Raven's Bread ------------------------------------------------------
let p: Plot = emptyPlot();
eq('R1 empty: tap plants', actionFor(p), 'plant');
p = applyAction(p, 'plant', 2);
eq('R2 planted (crop kept)', [p.state, p.crop], ['planted', 2]);
eq('R3 planted: tap waters', actionFor(p), 'water');
p = applyAction(p, 'water', 0);
eq('R4 watered; taps ignored while watered/growing', [p.state, actionFor(p), applyAction(p, 'water', 0) === p, applyAction(p, 'harvest', 0) === p], ['watered', null, true, true]);
p = advancePlot(p, 299);
eq('R5 still watered at 299 ms', p.state, 'watered');
p = advancePlot(p, 2);
eq('R6 growing after 300 ms', p.state, 'growing');
p = advancePlot(p, 3998);
eq('R7 still growing just before 4 s', p.state, 'growing');
p = advancePlot(p, 10);
eq('R8 ripe after 4 s', [p.state, actionFor(p)], ['ripe', 'harvest']);
eq('R9 harvest → empty', applyAction(p, 'harvest', 0), emptyPlot());
eq('R10 a wrong action for the state changes nothing', applyAction(emptyPlot(), 'harvest', 0), emptyPlot());
eq('R11 assist: growth is instant', advancePlot(applyAction(applyAction(emptyPlot(), 'plant', 1), 'water', 0), 1, true).state, 'ripe');
eq('R12 energy: 10 → 9, no delay', spend(10), { energy: 9, delayMs: 0 });
eq('R13 energy never blocks: at 0 the action still goes, 600 ms late, energy stays 0', spend(0), { energy: 0, delayMs: 600 });
eq('R14 bread +5, capped at 10', [addBread(0), addBread(7), addBread(10)], [5, 10, 10]);
eq('R15 crops cycle maize → cassava → plantain → pepper → maize', [0, 1, 2, 3, 4, 5].map((n) => RAVEN.crops[cropFor(n)]), ['Maize', 'Cassava', 'Plantain', 'Pepper', 'Maize', 'Cassava']);
eq('R16 stages at 3 / 6 / 9 / 12 harvests', [0, 2, 3, 5, 6, 8, 9, 11, 12].map(stageFor), [0, 0, 1, 1, 2, 2, 3, 3, 4]);
eq('R17 stars: 75 s → 3, 75.001 → 2, 110 s → 2, 110.001 → 1', [ravenStars(75000), ravenStars(75001), ravenStars(110000), ravenStars(110001)], [3, 2, 2, 1]);
// full cycle of nine plots to 12 harvests needs only the state machine
let harvests = 0, t = 0; const plots = Array.from({ length: 9 }, emptyPlot); let k = 0;
while (harvests < 12 && t < 600000) {
  for (let i = 0; i < plots.length; i++) {
    const a = actionFor(plots[i]);
    if (a) { plots[i] = applyAction(plots[i], a, cropFor(k++)); if (a === 'harvest') harvests++; }
    plots[i] = advancePlot(plots[i], 100);
  }
  t += 100;
}
eq('R18 simulated tapping (9 plots) reaches ≥ 12 harvests', harvests >= 12, true);

// ---- Matthew's Table ----------------------------------------------------------
let derange = true, slot1 = true, perm = true;
for (let s = 0; s < 20000; s++) {
  const o = shuffle(8, mulberry32(s));
  if (o.some((c, i) => c === i)) derange = false;
  if (o[0] === 0) slot1 = false;
  if ([...o].sort().join() !== '0,1,2,3,4,5,6,7') perm = false;
}
eq('M1 20000 seeds: no coin starts in its correct slot', derange, true);
eq('M2 20000 seeds: slot 1 never correct', slot1, true);
eq('M3 20000 seeds: always a permutation of the 8 coins', perm, true);
eq('M4 same seed → same shuffle', shuffle(8, mulberry32(42)), shuffle(8, mulberry32(42)));
eq('M5 fallback (a rand stuck at 0) still returns a derangement', shuffle(8, () => 0).every((c, i) => c !== i), true);
eq('M6 swap exchanges two slots', swap([1, 0, 3, 2], 0, 1) , [1, 0, 3, 2].map((c, i, a) => (i === 0 ? a[1] : i === 1 ? a[0] : c)));
eq('M7 locked coin (coin 2 in slot 2) refuses a swap', swap([1, 0, 2, 3, 5, 4, 7, 6], 2, 0), [1, 0, 2, 3, 5, 4, 7, 6]);
eq('M8 locked flags', [isLocked([1, 0, 2], 2), isLocked([1, 0, 2], 0)], [true, false]);
eq('M9 solved only when every coin is home', [solved([0, 1, 2]), solved([1, 0, 2])], [true, false]);
eq('M10 assist hint: first wrong coin and the slot it belongs in', hintFor([0, 2, 1, 3]), { slot: 1, target: 2 });
eq('M11 no hint when solved', hintFor([0, 1, 2, 3]), null);
eq('M12 stars: 8 moves → 3, 9 → 2, 12 → 2, 13 → 1', [matthewStars(8), matthewStars(9), matthewStars(12), matthewStars(13)], [3, 2, 2, 1]);
eq('M13 8 coins make the KJV verse', MATTHEW.coins.join(' ').replace(/ /g, ' '), 'Blessed are the peacemakers: for they shall be called the children of God.');
// a greedy solver always finishes, using only legal swaps (locked coins untouched)
let moves = 0, stuck = false, maxMoves = 0;
for (let s = 0; s < 2000; s++) {
  let o = shuffle(8, mulberry32(s)); moves = 0;
  while (!solved(o) && moves < 20) {
    const h = hintFor(o)!;
    const next = swap(o, h.slot, h.target);
    if (next === o) { stuck = true; break; }
    o = next; moves++;
  }
  maxMoves = Math.max(maxMoves, moves);
}
eq('M14 2000 shuffles: hint-following swaps always solve, never touch a locked coin', stuck, false);
eq('M15 …in at most 7 moves', maxMoves <= 7, true);

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);

// Pure-function checks for Phase 5 games (spec §7.5–7.7). Run: npm run check:engines
import { COURSE_LENGTH, VOLTA } from '../src/app/minigames/across-the-volta/volta.config';
import { itemX, makeCourse, minSpacing, newSail, riverCentre, stepSail, starsFor as voltaStars } from '../src/app/minigames/across-the-volta/volta.engine';
import { MATTHEW } from '../src/app/minigames/matthews-table/matthew.config';
import { hintFor, isLocked, shuffle, solved, starsFor as matthewStars, swap } from '../src/app/minigames/matthews-table/matthew.engine';
import { RAVEN } from '../src/app/minigames/ravens-bread/ravens.config';
import { Plot, actionFor, addBread, advancePlot, applyAction, cropFor, emptyPlot, spend, stageFor, starsFor as ravenStars } from '../src/app/minigames/ravens-bread/ravens.engine';
import { HOSPITAL } from '../src/app/minigames/raise-the-hospital/hospital.config';
import { cameraTarget, periodFor, resolveDrop, starsFor as hospStars, swingX } from '../src/app/minigames/raise-the-hospital/hospital.engine';
import { BASKET } from '../src/app/minigames/antonys-basket/basket.config';
import { BeatClock, Rhythm, autoOffset, beatTimes, judge, starsFor as basketStars } from '../src/app/minigames/antonys-basket/basket.engine';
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

// ---- Raise the Hospital ---------------------------------------------------------
const base = { cx: 180, w: 200 };
const d1 = resolveDrop(base, { cx: 186, w: 200 }, 200);
eq('H1 offset 6 is perfect: snaps aligned, width stays at the start width cap', [d1.kind, d1.block], ['perfect', { cx: 180, w: 200 }]);
const d1b = resolveDrop({ cx: 180, w: 150 }, { cx: 180, w: 150 }, 200);
eq('H2 perfect grows +8 (150 → 158)', d1b.block, { cx: 180, w: 158 });
eq('H3 perfect never exceeds the start width', resolveDrop({ cx: 180, w: 196 }, { cx: 180, w: 196 }, 200).block?.w, 200);
const d2 = resolveDrop(base, { cx: 207, w: 200 }, 200);
eq('H4 offset 7 is an overlap: width = overlap (173), the overhang falls', [d2.kind, d2.block, d2.fallen], ['overlap', { cx: 193.5, w: 173 }, [{ cx: 293.5, w: 27 }]]);
const d3 = resolveDrop(base, { cx: 100, w: 200 }, 200);
eq('H5 left overhang: overlap = 120, kept centre 140', [d3.kind, d3.block], ['overlap', { cx: 140, w: 120 }]);
eq('H6 overlap 23 is a miss; the whole block falls', [resolveDrop(base, { cx: 180 + 200 - 23, w: 200 }, 200).kind, resolveDrop(base, { cx: 180 + 200 - 23, w: 200 }, 200).fallen.length], ['miss', 1]);
eq('H7 overlap exactly 24 is kept', resolveDrop(base, { cx: 180 + 200 - 24, w: 200 }, 200).kind, 'overlap');
eq('H8 a miss keeps nothing (same floor retries with the previous width)', resolveDrop(base, { cx: 600, w: 200 }, 200).block, undefined);
eq('H9 period 2.4 s, −0.15 s per floor, min 1.4 s', [periodFor(0), periodFor(1), periodFor(6), periodFor(20)].map((x) => +x.toFixed(2)), [2.4, 2.25, 1.5, 1.4]);
eq('H10 assist: speed × 0.6 → period ÷ 0.6', +periodFor(0, true).toFixed(3), 4);
eq('H11 swing starts at the left edge and crosses the centre at a quarter period', [swingX(0, 2, 200, 360), swingX(0.5, 2, 200, 360)], [100, 180]);
eq('H12 stars: 5 perfect/0 miss → 3; 5 perfect/1 miss → 2; 2 → 2; 1 → 1', [hospStars(5, 0), hospStars(5, 1), hospStars(2, 3), hospStars(1, 0)], [3, 2, 2, 1]);
eq('H13 camera: still while the top is below 55%, then keeps it at 55% of the height', [cameraTarget(500, 640), cameraTarget(300, 640)], [0, 52]);
// Stack with a steady-handed player: widths never grow past the cap and every floor completes.
{
  let b = { cx: 180, w: 200 }, w = 200, floors = 0;
  for (let i = 0; i < 7; i++) { const r = resolveDrop(b, { cx: b.cx + (i % 2 ? 9 : -9), w }, 200); if (r.block) { b = r.block; w = b.w; floors++; } }
  eq('H14 7 slightly-off drops all land and the tower narrows by the offsets', [floors, b.w], [7, 200 - 9 * 7 + 0]);
}
eq('H15 8 floors, labels from the spec', [HOSPITAL.floors.length, HOSPITAL.floors[2], HOSPITAL.floors[7]], [8, 'Medical centre', 'Roof & cross']);

// ---- Antony's Basket ----------------------------------------------------------------
const bt = beatTimes();
eq('A1 32 beats; row 1 spacing 60000/84', [bt.length, Math.round(bt[1] - bt[0])], [32, 714]);
eq('A2 row spacings follow 84/92/100/108 BPM', [1, 9, 17, 25].map((k) => Math.round(bt[k + 1] - bt[k])), [714, 652, 600, 556].map((x, i) => (i === 0 ? 714 : x)));
eq('A3 windows: 90 perfect, 91 good, 160 good, 161 miss, sign-free', [judge(90), judge(-91), judge(160), judge(-161)], ['perfect', 'good', 'good', 'miss']);
eq('A4 auto-offset: avg of first 4 hits, only beyond ±40 ms', [autoOffset([50, 50, 50, 50]), autoOffset([-60, -40, -50, -50]), autoOffset([30, 40, 35, 38]), autoOffset([60, 60, 60])], [50, -50, 0, 0]);
eq('A5 stars: 29/32 → 3, 23 → 2, 22 → 1', [basketStars(29), basketStars(23), basketStars(22)], [3, 2, 1]);
{
  const r = new Rhythm(0);
  const t0 = bt[0];
  eq('A6 a tap between beats (200 ms early) is ignored and costs nothing', [r.tap(t0 - 200), r.next, r.log.length], [undefined, 0, 0]);
  eq('A7 a tap at +80 ms is Perfect', r.tap(t0 + 80)?.verdict, 'perfect');
  eq('A8 a second tap for the same beat (extra tap) is ignored', [r.tap(t0 + 120), r.next], [undefined, 1]);
  const m = r.tap(bt[2] + 20);
  eq('A9 beat 1 never tapped: its window closes → Miss; beat 2 on time is still Perfect', [r.log[1]?.verdict, m?.beat, m?.verdict], ['miss', 2, 'perfect']);
}
{
  // A device that registers every tap 80 ms late: after 4 hits the offset corrects it.
  const r = new Rhythm(0);
  for (let k = 0; k < 4; k++) r.tap(bt[k] + 80);
  eq('A10 4 late hits (+80) set the auto-offset to +80', r.autoMs, 80);
  const j = r.tap(bt[4] + 80);
  eq('A11 afterwards the same +80 tap is a 0 ms Perfect', [j?.verdict, j?.delta], ['perfect', 0]);
  const r2 = new Rhythm(0);
  for (let k = 0; k < 4; k++) r2.tap(bt[k] + 30);
  eq('A12 hits within ±40 ms leave the offset at 0', r2.autoMs, 0);
  const r3 = new Rhythm(-50);
  eq('A13 the global GAME_CONFIG offset shifts every beat', r3.effective(0), bt[0] - 50);
  for (let k = 0; k < 32; k++) r.tap(bt[k] + 80);
  eq('A14 32 beats judged → done; later taps ignored', [r.done, r.tap(bt[31] + 1000)], [true, undefined]);
}
{
  const bad = new Rhythm(0);
  bad.expire(bt[31] + 1000);
  eq('A15 doing nothing for the whole song = 32 misses, one star, run still completes', [bad.log.length, bad.done, basketStars(bad.hits)], [32, true, 1]);
}
{
  // Clock: audio when running, else performance.now; continuous on a switch; frozen on pause.
  let ms = 1000, audio = true;
  const clk = new BeatClock(() => ({ ms, audio }));
  ms = 1500;
  eq('A16 clock starts at 0 and follows the source', [clk.now(), clk.usingAudio], [500, true]);
  clk.pause(); ms = 4000;
  eq('A17 paused: time stands still', clk.now(), 500);
  clk.resume(); ms = 4200;
  eq('A18 resumed: continues from where it froze', clk.now(), 700);
  audio = false; ms = 90000;
  eq('A19 switching to performance.now keeps the timeline continuous', [clk.now(), clk.usingAudio], [700, false]);
  ms = 90250;
  eq('A20 …and then advances normally', clk.now(), 950);
  eq('A21 sourceTime maps a game instant back to the source timeline (for scheduling clicks)', clk.sourceTime(1000), 90300);
}
eq('A22 a 100 ms-late tap on every beat becomes 0 ms after calibration', (() => { const r = new Rhythm(0); const out = bt.map((t) => r.tap(t + 100)?.verdict); return out.slice(4).every((v) => v === 'perfect') && r.hits === 32; })(), true);

process.exit(failed ? 1 : 0);

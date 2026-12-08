// Pure checks for the map features (spec §9.3–9.6). Run: npm run check:world
import { GAME_CONFIG } from '../src/app/core/config/game.config';
import { CHURCHES } from '../src/app/core/data/churches.data';
import { CITIES } from '../src/app/core/data/cities.data';
import { COCOA_PODS } from '../src/app/core/data/cocoa-pods.data';
import { CITY_FACTS } from '../src/app/core/data/city-facts.data';
import { GHANA_FACTS } from '../src/app/core/data/ghana-facts.data';
import { churchAnchor } from '../src/app/core/geo/church-anchor';
import { PickView, pickPlace, screenToWorld } from '../src/app/core/geo/pick';
import { project } from '../src/app/core/geo/projection';
import { findWalkable } from '../src/app/core/geo/spiral';
import { isWalkable } from '../src/app/core/geo/walkable';
import { isTap } from '../src/app/game/joystick/tap';
import { Trail, TrailSample } from '../src/app/game/world/trail';

let failed = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond && !extra ? '' : `  ${extra}`}`);
};

// --- tap vs drag (§9.3): < 220 ms AND < 10 px -------------------------------------------------
ok('T1 100 ms, 3 px = tap', isTap(100, 3));
ok('T2 219 ms, 9.9 px = tap', isTap(219, 9.9));
ok('T3 220 ms = not a tap', !isTap(220, 0));
ok('T4 10 px = not a tap', !isTap(50, 10));
ok('T5 fast flick (80 ms, 40 px) = not a tap', !isTap(80, 40));

// --- cocoa pods (§9.4) ------------------------------------------------------------------------
const avoid = [...CHURCHES.map((c) => churchAnchor(c)), project(GAME_CONFIG.start.position)];
ok('P1 12 pods, ids pod-1…pod-12 in order', COCOA_PODS.length === 12 && COCOA_PODS.every((p, i) => p.id === `pod-${i + 1}`));
ok('P2 one pod per city, in city order', COCOA_PODS.every((p, i) => p.city === CITIES[i].name));
ok('P3 every pod is walkable', COCOA_PODS.every((p) => isWalkable(p.x, p.y)));
ok('P4 every pod is 90–150 px from its city', COCOA_PODS.every((p, i) => { const c = project(CITIES[i].position); const d = Math.hypot(p.x - c.x, p.y - c.y); return d >= 90 && d <= 150; }));
const minAvoid = Math.min(...COCOA_PODS.flatMap((p) => avoid.map((a) => Math.hypot(a.x - p.x, a.y - p.y))));
ok('P5 every pod ≥ 120 px from every church and the start', minAvoid >= 120, `min ${minAvoid.toFixed(1)}`);
ok('P6 pods are distinct (≥ 60 px apart)', COCOA_PODS.every((a, i) => COCOA_PODS.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) >= 60)));
ok('P7 pod N ↔ fact N exists for all 12', GHANA_FACTS.length >= 12);

// --- city / lake taps (§9.3) --------------------------------------------------------------------
const lakePt = project({ lat: 7.55, lon: -0.2 });
const places = [...CITIES.map((c) => ({ name: c.name, ...project(c.position), minor: !['Accra', 'Kumasi', 'Tamale', 'Sekondi-Takoradi'].includes(c.name) })), { name: 'Lake Volta', ...lakePt }];
const kum = project(CITIES.find((c) => c.name === 'Kumasi')!.position);
const view: PickView = { x: kum.x, y: kum.y, zoom: 1, viewW: 400, viewH: 700 };
ok('C1 tap at the Kumasi dot centre hits Kumasi', pickPlace(places, view, 200, 350, false)?.name === 'Kumasi');
ok('C2 27 px away still hits', pickPlace(places, view, 200 + 27, 350, false)?.name === 'Kumasi');
ok('C3 29 px away misses', pickPlace(places, view, 200 + 29, 350, false) === null);
ok('C4 minor city is not tappable when zoomed out', pickPlace(places, { ...view, x: project(CITIES[10].position).x, y: project(CITIES[10].position).y }, 200, 350, true) === null);
ok('C5 screenToWorld inverts the view', (() => { const w = screenToWorld(view, 230, 400); return Math.abs(w.x - (kum.x + 30)) < 1e-9 && Math.abs(w.y - (kum.y + 50)) < 1e-9; })());
ok('C6 Lake Volta point is tappable', pickPlace(places, { x: lakePt.x, y: lakePt.y, zoom: 0.5, viewW: 400, viewH: 700 }, 200, 350, true)?.name === 'Lake Volta');
ok('C7 every place has a CITY_FACTS entry with a region', places.every((p) => CITY_FACTS.some((f) => f.name === p.name && f.region)));
ok('C8 facts: Accra capital, Tema prime meridian, Tamale/Cape Coast ★, Kumasi §4.1, Lake §4.1',
  CITY_FACTS.find((f) => f.name === 'Accra')!.fact!.includes('capital') && CITY_FACTS.find((f) => f.name === 'Tema')!.fact!.includes('prime meridian') &&
  CITY_FACTS.find((f) => f.name === 'Tamale')!.fact === 'The biggest city in the north.' && CITY_FACTS.find((f) => f.name === 'Cape Coast')!.fact === 'A historic coastal town with a famous castle.' &&
  CITY_FACTS.find((f) => f.name === 'Kumasi')!.fact === GHANA_FACTS.find((f) => f.id === 'kumasi')!.note && CITY_FACTS.find((f) => f.name === 'Lake Volta')!.fact === GHANA_FACTS.find((f) => f.id === 'lake-volta')!.note);
const regions: Record<string, string> = { Accra: 'Greater Accra', Tema: 'Greater Accra', Kumasi: 'Ashanti', Tamale: 'Northern', 'Sekondi-Takoradi': 'Western', 'Cape Coast': 'Central', Koforidua: 'Eastern', Ho: 'Volta', Sunyani: 'Bono', Techiman: 'Bono East', Bolgatanga: 'Upper East', Wa: 'Upper West' };
ok('C9 regions match the spec', Object.entries(regions).every(([n, r]) => CITY_FACTS.find((f) => f.name === n)?.region === r));

// --- fast travel landing (§9.5): spiral in 10 px steps up to 200 px -----------------------------
ok('F1 walkable target is used as is', (() => { const p = findWalkable(10, 10, 10, 200, () => true); return p?.x === 10 && p?.y === 10; })());
ok('F2 spiral finds the nearest ring (blocked radius < 45)', (() => { const p = findWalkable(0, 0, 10, 200, (x, y) => Math.hypot(x, y) >= 45); return !!p && Math.hypot(p.x, p.y) >= 45 && Math.hypot(p.x, p.y) <= 50; })());
ok('F3 nothing within 200 px → null', findWalkable(0, 0, 10, 200, (x, y) => Math.hypot(x, y) > 205) === null);
ok('F4 every church anchor +80 has a walkable landing', CHURCHES.every((c) => { const a = churchAnchor(c); const p = findWalkable(a.x, a.y + 80); return !!p && isWalkable(p.x, p.y); }));
ok('F5 landing is within 200 px of the +80 target', CHURCHES.every((c) => { const a = churchAnchor(c); const p = findWalkable(a.x, a.y + 80)!; return Math.hypot(p.x - a.x, p.y - a.y - 80) <= 200; }));

// --- companion trail (§9.6): one sample / 40 ms, uses the sample from 600 ms ago ---------------
{
  const t = new Trail(40, 32);
  const s: TrailSample = { x: 0, y: 0, left: false, walking: false };
  t.fill(0, 0, false, false);
  for (let i = 1; i <= 50; i++) t.tick(40, i * 10, 0, i > 25, true); // 2 s of walking right at 250 px/s
  t.ago(600, s);
  ok('R1 600 ms ago = 15 samples back (x = 500 − 150)', s.x === 350, `x=${s.x}`);
  ok('R2 copies facing and walking of that sample', s.left === true && s.walking === true);
  t.ago(0, s);
  ok('R3 0 ms ago = newest sample', s.x === 500);
  ok('R4 older than the buffer clamps to the oldest', t.ago(99999, s).x > 0);
  t.fill(100, 50, true, false);
  t.ago(600, s);
  ok('R5 fill() puts the whole buffer on one pose', s.x === 100 && s.y === 50 && s.left && !s.walking);
  const u = new Trail(40, 32);
  u.fill(0, 0, false, false);
  u.tick(39, 5, 0, false, true); u.ago(0, s);
  ok('R6 under one interval records nothing yet', s.x === 0);
  u.tick(2, 5, 0, false, true); u.ago(0, s);
  ok('R7 the 40 ms boundary records a sample', s.x === 5);
  const v = new Trail(40, 32);
  v.fill(0, 0, false, false);
  v.tick(200, 9, 0, false, true); v.ago(0, s);
  ok('R8 a long frame records several samples', s.x === 9);
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);

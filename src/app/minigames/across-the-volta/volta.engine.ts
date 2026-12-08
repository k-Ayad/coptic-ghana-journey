import { mulberry32 } from '../shared/rng';
import { COURSE_LENGTH, VOLTA } from './volta.config';

/** An object on the river. d = distance from the start (px), u = lateral position, -1 (left bank) … 1 (right bank). */
export interface CourseItem {
  kind: 'log' | 'crate';
  d: number;
  u: number;
  /** Set during play. */
  done?: boolean;
}

/**
 * The seeded course: 8 logs and 10 crates, 18 slots spread evenly along the
 * river with a little jitter. Slot spacing minus jitter is never below
 * VOLTA.minGap, so the canoe can always steer across the whole river between
 * two objects: every crate is reachable. The course uses river-relative `u`, so
 * it is the same in portrait and landscape.
 */
export function makeCourse(seed: number): CourseItem[] {
  const rand = mulberry32(seed);
  const n = VOLTA.logs + VOLTA.crates;
  const span = COURSE_LENGTH - VOLTA.startPad - VOLTA.endPad;
  const step = span / (n - 1);
  const kinds: CourseItem['kind'][] = [...Array(VOLTA.logs).fill('log'), ...Array(VOLTA.crates).fill('crate')];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  return kinds.map((kind, i) => ({
    kind,
    d: Math.round(VOLTA.startPad + i * step + (rand() * 2 - 1) * VOLTA.jitter),
    u: Math.round((rand() * 2 - 1) * (kind === 'crate' ? 0.7 : 0.75) * 1000) / 1000,
  }));
}

/** Smallest distance between neighbouring objects. */
export function minSpacing(course: readonly CourseItem[]): number {
  const ds = course.map((c) => c.d).sort((a, b) => a - b);
  let m = Infinity;
  for (let i = 1; i < ds.length; i++) m = Math.min(m, ds[i] - ds[i - 1]);
  return m;
}

/** Stars (spec §7.5). */
export function starsFor(crates: number, hits: number): 1 | 2 | 3 {
  if (crates >= VOLTA.threeStarCrates && hits <= VOLTA.threeStarMaxHits) return 3;
  return crates >= VOLTA.twoStarCrates ? 2 : 1;
}

/** River centre line at distance d: a gentle sine. */
export const riverCentre = (d: number, W: number, riverW: number): number =>
  W / 2 + ((W - riverW) / 2) * 0.55 * Math.sin(d / 380);

// ---- Sailing physics (shared by the component and the headless checks) -----------

export interface SailState {
  /** Distance travelled, px. */
  dist: number;
  /** Canoe offset from the river centre, px. */
  off: number;
  /** Lateral velocity, px/s (eased toward dir × 160). */
  vx: number;
  /** Time left in the log slow-down, ms. */
  slowT: number;
  /** Touching a bank this step. */
  touching: boolean;
}

export const newSail = (): SailState => ({ dist: 0, off: 0, vx: 0, slowT: 0, touching: false });

export interface SailEvents {
  logs: CourseItem[];
  crates: CourseItem[];
}

/**
 * One physics step. `dir` is -1 / 0 / +1 (both or none = 0). Eased steering at
 * 160 px/s; a bank touch gives ×0.7 and a gentle push toward the centre; a log
 * hit gives ×0.5 for 1.5 s (the caller starts that timer by setting slowT).
 * Items that were hit or picked up are flagged `done` and returned.
 */
export function stepSail(s: SailState, course: CourseItem[], dir: number, dt: number, W: number, riverW: number): SailEvents {
  const half = riverW / 2;
  s.vx += (dir * VOLTA.lateral - s.vx) * (1 - Math.exp(-VOLTA.lateralEase * dt));
  s.off += s.vx * dt;
  s.touching = Math.abs(s.off) > half - VOLTA.canoe.hw;
  if (s.touching) {
    s.off -= Math.sign(s.off) * VOLTA.bankPush * dt;
    s.off = Math.max(-half + 2, Math.min(half - 2, s.off));
  }
  let speed = VOLTA.scroll;
  if (s.slowT > 0) {
    s.slowT -= dt * 1000;
    speed *= VOLTA.logSlow;
  }
  if (s.touching) speed *= VOLTA.bankSlow;
  s.dist = Math.min(COURSE_LENGTH, s.dist + speed * dt);

  const out: SailEvents = { logs: [], crates: [] };
  const cx = riverCentre(s.dist, W, riverW) + s.off;
  for (const it of course) {
    if (it.done) continue;
    const dy = it.d - s.dist;
    if (dy > 80 || dy < -80) continue;
    const ix = riverCentre(it.d, W, riverW) + it.u * (half - 30);
    const b = it.kind === 'log' ? VOLTA.log : VOLTA.crate;
    if (Math.abs(cx - ix) < b.hw + VOLTA.canoe.hw && Math.abs(dy) < b.hh + VOLTA.canoe.hh) {
      it.done = true;
      (it.kind === 'log' ? out.logs : out.crates).push(it);
    }
  }
  return out;
}

/** Screen x of an item on the river. */
export const itemX = (it: CourseItem, W: number, riverW: number): number =>
  riverCentre(it.d, W, riverW) + it.u * (riverW / 2 - 30);

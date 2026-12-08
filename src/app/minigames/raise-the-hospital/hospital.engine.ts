import { HOSPITAL } from './hospital.config';

export interface Block {
  /** Centre x. */
  cx: number;
  w: number;
}

export type DropKind = 'perfect' | 'overlap' | 'miss';

export interface DropResult {
  kind: DropKind;
  /** The block that stays (undefined on a miss). */
  block?: Block;
  /** Pieces that fall away: trimmed overhangs, or the whole block on a miss. */
  fallen: Block[];
}

/** Swing period for the n-th swinging floor (0 = the first block after the foundation). */
export function periodFor(swingIndex: number, assist = false): number {
  const p = Math.max(HOSPITAL.periodMinS, HOSPITAL.periodStartS - HOSPITAL.periodStepS * swingIndex);
  return assist ? p / (1 - HOSPITAL.assistSlow) : p;
}

/** Centre x of the swinging block at time t: starts at the left edge, moves right. */
export function swingX(t: number, period: number, w: number, W: number): number {
  const amp = Math.max(0, (W - w) / 2);
  return W / 2 - amp * Math.cos((2 * Math.PI * t) / period);
}

/** Spec §7.8 mechanics: compare the dropped block with the one below. */
export function resolveDrop(below: Block, cur: Block, startW: number): DropResult {
  const offset = Math.abs(cur.cx - below.cx);
  if (offset <= HOSPITAL.perfectPx) {
    return { kind: 'perfect', block: { cx: below.cx, w: Math.min(startW, cur.w + HOSPITAL.perfectGrowPx) }, fallen: [] };
  }
  const l = Math.max(cur.cx - cur.w / 2, below.cx - below.w / 2);
  const r = Math.min(cur.cx + cur.w / 2, below.cx + below.w / 2);
  const overlap = r - l;
  if (overlap < HOSPITAL.missOverlapPx) return { kind: 'miss', fallen: [{ ...cur }] };
  const fallen: Block[] = [];
  const cl = cur.cx - cur.w / 2;
  const cr = cur.cx + cur.w / 2;
  if (l - cl > 0) fallen.push({ cx: (cl + l) / 2, w: l - cl });
  if (cr - r > 0) fallen.push({ cx: (r + cr) / 2, w: cr - r });
  return { kind: 'overlap', block: { cx: (l + r) / 2, w: overlap }, fallen };
}

export function starsFor(perfect: number, misses: number): 1 | 2 | 3 {
  if (perfect >= HOSPITAL.stars.perfect3 && misses === 0) return 3;
  if (perfect >= HOSPITAL.stars.perfect2) return 2;
  return 1;
}

/** Camera shift (px, downward) that keeps the tower top at 55% of the height once it climbs above. */
export function cameraTarget(topY: number, H: number): number {
  return Math.max(0, H * HOSPITAL.towerTopAt - topY);
}

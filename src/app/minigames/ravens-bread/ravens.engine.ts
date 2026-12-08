import { RAVEN } from './ravens.config';

/** empty → planted (tap) → watered (tap) → growing (4 s, automatic) → ripe → harvest (tap) → empty. */
export type PlotState = 'empty' | 'planted' | 'watered' | 'growing' | 'ripe';
export type PlotAction = 'plant' | 'water' | 'harvest';

export interface Plot {
  state: PlotState;
  /** Index into RAVEN.crops, fixed when planted. */
  crop: number;
  /** Milliseconds spent in the current timed state (watered, growing). */
  t: number;
}

export const emptyPlot = (): Plot => ({ state: 'empty', crop: 0, t: 0 });

/** What a tap does to a plot right now, or null while it is busy growing. */
export function actionFor(p: Plot): PlotAction | null {
  switch (p.state) {
    case 'empty': return 'plant';
    case 'planted': return 'water';
    case 'ripe': return 'harvest';
    default: return null;
  }
}

/** Apply an action. `crop` is only used by 'plant'. Anything not allowed in this state returns the plot unchanged. */
export function applyAction(p: Plot, action: PlotAction, crop: number): Plot {
  if (action !== actionFor(p)) return p;
  switch (action) {
    case 'plant': return { state: 'planted', crop, t: 0 };
    case 'water': return { ...p, state: 'watered', t: 0 };
    case 'harvest': return emptyPlot();
  }
}

/** Advance the automatic part: watered → growing → ripe. `instant` is the assist (after 120 s). */
export function advancePlot(p: Plot, dtMs: number, instant = false): Plot {
  if (p.state !== 'watered' && p.state !== 'growing') return p;
  if (instant) return { ...p, state: 'ripe', t: 0 };
  const t = p.t + dtMs;
  if (p.state === 'watered') return t >= RAVEN.wateredMs ? { ...p, state: 'growing', t: t - RAVEN.wateredMs } : { ...p, t };
  return t >= RAVEN.growMs ? { ...p, state: 'ripe', t: 0 } : { ...p, t };
}

/** 0 → 1 across the growing state, for the sprout → plant drawing. */
export const growth = (p: Plot): number =>
  p.state === 'growing' ? Math.min(1, p.t / RAVEN.growMs) : p.state === 'ripe' ? 1 : 0;

/** Energy never blocks: at 0 the action still happens, after a tired delay. */
export function spend(energy: number): { energy: number; delayMs: number } {
  return energy > 0 ? { energy: energy - 1, delayMs: 0 } : { energy: 0, delayMs: RAVEN.tiredMs };
}

export const addBread = (energy: number): number => Math.min(RAVEN.energyMax, energy + RAVEN.breadEnergy);

/** Crop for the nth planting: maize → cassava → plantain → pepper → … */
export const cropFor = (plantings: number): number => plantings % RAVEN.crops.length;

/** Monastery stage 0–4 for a harvest count. */
export function stageFor(harvests: number): number {
  return RAVEN.stages.filter((n) => harvests >= n).length;
}

export function starsFor(activeMs: number): 1 | 2 | 3 {
  return activeMs <= RAVEN.threeStarMs ? 3 : activeMs <= RAVEN.twoStarMs ? 2 : 1;
}

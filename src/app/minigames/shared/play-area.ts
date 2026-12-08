/** Logical play areas (spec §6.3). Games lay out in these units, whatever the screen is. */
export const PLAY_SIZE = {
  portrait: { w: 360, h: 640 },
  landscape: { w: 640, h: 360 },
} as const;

export type Orientation = keyof typeof PLAY_SIZE;

export const orientationOf = (innerW: number, innerH: number): Orientation =>
  innerW > innerH ? 'landscape' : 'portrait';

/** Uniform scale that fits the logical area inside the available box. */
export function fitScale(availW: number, availH: number, o: Orientation): number {
  const { w, h } = PLAY_SIZE[o];
  return Math.max(0.01, Math.min(availW / w, availH / h));
}

/** Pointer position → logical play-area coordinates (for canvas games). */
export function toLogical(clientX: number, clientY: number, rect: DOMRect, scale: number): { x: number; y: number } {
  return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
}

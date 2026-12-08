/**
 * Keeps a canvas's backing store at (on-screen size × min(DPR, maxDpr)) and maps
 * logical play-area units onto it. The stage is CSS-scaled, so the on-screen
 * size is read from the element's bounding box.
 */
export class CanvasFit {
  ctx: CanvasRenderingContext2D | null = null;
  private dpr = 0;

  constructor(private readonly cv: HTMLCanvasElement, private readonly maxDpr = 2) {}

  /** True when the pixel ratio changed since the last fit (window moved to another screen). */
  dprChanged(): boolean {
    if (window.devicePixelRatio === this.dpr) return false;
    this.dpr = window.devicePixelRatio;
    return true;
  }

  /** Resize the backing store for a logical w × h area. False if the canvas is not on screen yet. */
  fit(w: number, h: number): boolean {
    const rect = this.cv.getBoundingClientRect();
    if (rect.width < 2) return false;
    this.dpr = window.devicePixelRatio;
    const ratio = Math.min(this.dpr || 1, this.maxDpr);
    const bw = Math.round(rect.width * ratio);
    const bh = Math.round(rect.height * ratio);
    if (this.cv.width !== bw || this.cv.height !== bh) {
      this.cv.width = bw;
      this.cv.height = bh;
    }
    this.ctx = this.cv.getContext('2d');
    this.ctx?.setTransform(bw / w, 0, 0, bh / h, 0, 0);
    return true;
  }
}

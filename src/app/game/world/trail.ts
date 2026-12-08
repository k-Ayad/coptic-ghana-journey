/**
 * The companion's path: a ring buffer of player samples, one every `intervalMs`
 * (spec §9.6). `ago(ms)` returns the sample from about `ms` ago.
 */
export interface TrailSample {
  x: number;
  y: number;
  left: boolean;
  walking: boolean;
}

export class Trail {
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;
  private readonly flags: Uint8Array; // bit0 = facing left, bit1 = walking
  private head = 0; // index of the newest sample
  private acc = 0;

  constructor(readonly intervalMs = 40, readonly size = 32) {
    this.xs = new Float32Array(size);
    this.ys = new Float32Array(size);
    this.flags = new Uint8Array(size);
  }

  /** Fill the whole buffer with one pose (after a teleport, or when the companion appears). */
  fill(x: number, y: number, left: boolean, walking: boolean): void {
    this.xs.fill(x);
    this.ys.fill(y);
    this.flags.fill((left ? 1 : 0) | (walking ? 2 : 0));
    this.acc = 0;
  }

  /** Advance time; records a sample for every full interval that passed. */
  tick(dtMs: number, x: number, y: number, left: boolean, walking: boolean): void {
    this.acc += dtMs;
    while (this.acc >= this.intervalMs) {
      this.acc -= this.intervalMs;
      this.head = (this.head + 1) % this.size;
      this.xs[this.head] = x;
      this.ys[this.head] = y;
      this.flags[this.head] = (left ? 1 : 0) | (walking ? 2 : 0);
    }
  }

  ago(ms: number, out: TrailSample): TrailSample {
    const back = Math.min(this.size - 1, Math.round(ms / this.intervalMs));
    const i = (this.head - back + this.size) % this.size;
    out.x = this.xs[i];
    out.y = this.ys[i];
    out.left = (this.flags[i] & 1) !== 0;
    out.walking = (this.flags[i] & 2) !== 0;
    return out;
  }
}

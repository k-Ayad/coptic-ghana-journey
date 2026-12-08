import { BASKET, BEATS } from './basket.config';

export type Verdict = 'perfect' | 'good' | 'miss';

/** Beat k's time (ms from the start of the run): lead-in, then each row at its own tempo. */
export function beatTimes(): number[] {
  const out: number[] = [];
  let t = BASKET.leadMs;
  for (let k = 0; k < BEATS; k++) {
    out.push(t);
    const nextRow = Math.floor((k + 1) / BASKET.spokes);
    t += 60000 / BASKET.bpm[Math.min(BASKET.rows - 1, nextRow)];
  }
  return out;
}

/** Spec: |Δ| ≤ 90 perfect, ≤ 160 good, otherwise a miss. */
export function judge(deltaMs: number): Verdict {
  const d = Math.abs(deltaMs);
  return d <= BASKET.perfectMs ? 'perfect' : d <= BASKET.goodMs ? 'good' : 'miss';
}

/** Average Δ of the first 4 hits, used only if it is beyond ±40 ms; else 0. */
export function autoOffset(hitDeltas: readonly number[]): number {
  if (hitDeltas.length < BASKET.calibHits) return 0;
  const first = hitDeltas.slice(0, BASKET.calibHits);
  const avg = first.reduce((a, b) => a + b, 0) / first.length;
  return Math.abs(avg) > BASKET.calibThresholdMs ? avg : 0;
}

export function starsFor(hits: number): 1 | 2 | 3 {
  const f = hits / BEATS;
  return f >= BASKET.stars.three ? 3 : f >= BASKET.stars.two ? 2 : 1;
}

export interface ClockReading {
  ms: number;
  /** true = AudioContext.currentTime, false = performance.now(). */
  audio: boolean;
}

/**
 * Game time in ms since the run started. Reads AudioContext.currentTime when it is
 * running (else performance.now()), is continuous if the source changes mid-run, and
 * stands still while paused.
 */
export class BeatClock {
  private base: number;
  private src: boolean;
  private last = 0;
  private frozen: number | null = null;

  constructor(private readonly read: () => ClockReading) {
    const r = read();
    this.base = r.ms;
    this.src = r.audio;
  }

  get usingAudio(): boolean {
    return this.src;
  }

  now(): number {
    if (this.frozen !== null) return this.frozen;
    const r = this.read();
    if (r.audio !== this.src) {
      this.src = r.audio;
      this.base = r.ms - this.last;
    }
    this.last = r.ms - this.base;
    return this.last;
  }

  pause(): void {
    if (this.frozen === null) this.frozen = this.now();
  }

  resume(): void {
    if (this.frozen === null) return;
    const r = this.read();
    this.src = r.audio;
    this.base = r.ms - this.frozen;
    this.last = this.frozen;
    this.frozen = null;
  }

  /** Where a game-time instant sits on the current source's timeline (ms). */
  sourceTime(gameMs: number): number {
    return this.base + gameMs;
  }
}

export interface Judgement {
  beat: number;
  verdict: Verdict;
  delta: number;
}

/** Judging state for one run, independent of rendering and of the clock source. */
export class Rhythm {
  readonly times = beatTimes();
  next = 0;
  hits = 0;
  streak = 0;
  autoMs = 0;
  readonly hitDeltas: number[] = [];
  readonly log: Judgement[] = [];

  constructor(private readonly globalOffsetMs = 0) {}

  get done(): boolean {
    return this.next >= BEATS;
  }

  /** The beat's effective time (global + auto offsets applied). */
  effective(k: number): number {
    return this.times[k] + this.globalOffsetMs + this.autoMs;
  }

  /** Beats whose window has closed without a tap are misses. */
  expire(nowMs: number): Judgement[] {
    const out: Judgement[] = [];
    while (!this.done && nowMs > this.effective(this.next) + BASKET.goodMs) out.push(this.record('miss', nowMs - this.effective(this.next)));
    return out;
  }

  /** A tap. Expired beats are logged as misses first; returns undefined when the tap falls between beats (ignored, no penalty). */
  tap(nowMs: number): Judgement | undefined {
    this.expire(nowMs);
    if (this.done) return undefined;
    const delta = nowMs - this.effective(this.next);
    if (Math.abs(delta) > BASKET.goodMs) return undefined;
    const j = this.record(judge(delta), delta);
    return j;
  }

  private record(verdict: Verdict, delta: number): Judgement {
    const j: Judgement = { beat: this.next, verdict, delta };
    if (verdict === 'miss') this.streak = 0;
    else {
      this.hits++;
      this.streak++;
      if (this.hitDeltas.length < BASKET.calibHits) {
        // Calibration measures against the beat without the auto offset.
        this.hitDeltas.push(delta + this.autoMs);
        if (this.hitDeltas.length === BASKET.calibHits) this.autoMs = autoOffset(this.hitDeltas);
      }
    }
    this.log.push(j);
    this.next++;
    return j;
  }
}

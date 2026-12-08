import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { GAME_CONFIG } from '../../core/config/game.config';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { CanvasFit } from '../shared/canvas-fit';
import { GameLoop } from '../shared/game-loop';
import { vibrate } from '../shared/haptics';
import { PLAY_SIZE, Orientation, orientationOf } from '../shared/play-area';
import { BASKET, BEATS } from './basket.config';
import { BeatClock, Judgement, Rhythm, Verdict, starsFor } from './basket.engine';

type Phase = 'play' | 'finale' | 'done';
interface Seg {
  v: Verdict;
  bolga: boolean;
}
interface Ping {
  x: number;
  y: number;
  t: number;
  colour: string;
}

const RAD = Math.PI / 180;
const angleOf = (spoke: number) => (-90 + spoke * (360 / BASKET.spokes)) * RAD;
const VERDICT_TEXT: Record<Verdict, string> = { perfect: 'Perfect!', good: 'Good', miss: 'Miss' };

/**
 * Antony's Basket: Canvas 2D. The beat schedule is read from AudioContext.currentTime
 * when the context is running (else performance.now()), so the strand, the click and
 * the judgement share one clock. Signals change only on a judgement.
 */
@Component({
  selector: 'app-antonys-basket',
  templateUrl: './antonys-basket.component.html',
  styleUrl: './antonys-basket.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-phase]': 'phase()',
    '[attr.data-judged]': 'judged()',
    '[attr.data-hits]': 'hits()',
    '[attr.data-streak]': 'streak()',
    '[attr.data-clock]': 'clockKind()',
    '[attr.data-auto]': 'autoMs()',
    '(pointerdown)': 'onDown($event)',
  },
})
export class AntonysBasketComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');

  protected readonly beats = BEATS;
  protected readonly phase = signal<Phase>('play');
  protected readonly judged = signal(0);
  protected readonly hits = signal(0);
  protected readonly streak = signal(0);
  protected readonly verdict = signal<Verdict | null>(null);
  protected readonly clockKind = signal<'audio' | 'perf'>('perf');
  protected readonly autoMs = signal(0);
  protected readonly row = computed(() => Math.min(BASKET.rows - 1, Math.floor(this.judged() / BASKET.spokes)));
  protected readonly accuracy = computed(() => (this.judged() ? this.hits() / this.judged() : 1));
  protected readonly pct = computed(() => Math.round(this.accuracy() * 100));
  protected readonly ringDash = computed(() => `${(this.accuracy() * 94.25).toFixed(1)} 94.25`);
  protected readonly verdictText = computed(() => (this.verdict() ? VERDICT_TEXT[this.verdict()!] : ''));

  private readonly rhythm = new Rhythm(GAME_CONFIG.rhythmOffsetMs);
  private readonly clock = new BeatClock(() => this.audio.clockReading());
  private readonly segs: Seg[] = [];
  private pings: Ping[] = [];
  private clickTimes: number[] = [];
  private nextClick = 0;
  private localStreak = 0;
  private finaleT = 0;
  private elapsed = 0;
  private W: number = PLAY_SIZE.portrait.w;
  private H: number = PLAY_SIZE.portrait.h;
  private orient: Orientation = 'portrait';
  private fit!: CanvasFit;
  private layoutTimers: number[] = [];
  private emitted = false;
  private readonly reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly loop = new GameLoop((dt) => this.tick(dt));

  constructor() {
    effect(() => {
      if (this.paused()) this.clock.pause();
      else this.clock.resume();
    });
    effect(() => this.loop.setPaused(this.paused()));
    const t = this.rhythm.times;
    const iv = t[1] - t[0];
    this.clickTimes = [t[0] - 2 * iv, t[0] - iv, ...t];
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      this.tap();
    };
    const onResize = () => this.scheduleLayout();
    addEventListener('keydown', onKey);
    addEventListener('resize', onResize);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      this.layoutTimers.forEach(clearTimeout);
      this.loop.stop();
    });
  }

  ngOnInit(): void {
    this.orient = orientationOf(innerWidth, innerHeight);
    this.W = PLAY_SIZE[this.orient].w;
    this.H = PLAY_SIZE[this.orient].h;
    this.fit = new CanvasFit(this.canvas().nativeElement, 2);
    this.scheduleLayout();
    this.loop.start();
  }

  private scheduleLayout(): void {
    this.layoutTimers.forEach(clearTimeout);
    this.layoutTimers = [0, 60, 250].map((ms) => window.setTimeout(() => this.layout(), ms));
  }

  private layout(): void {
    const o = orientationOf(innerWidth, innerHeight);
    if (o !== this.orient) {
      this.orient = o;
      this.W = PLAY_SIZE[o].w;
      this.H = PLAY_SIZE[o].h;
      this.pings.length = 0;
    }
    if (this.fit.fit(this.W, this.H)) this.draw(this.clock.now());
  }

  // ---- Input ---------------------------------------------------------------------

  protected onDown(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('button')) return;
    this.tap();
  }

  /** The tap is timed on the clock at the moment of the event, not at the next frame. */
  private tap(): void {
    if (this.paused() || this.phase() !== 'play') return;
    const before = this.rhythm.log.length;
    this.rhythm.tap(this.clock.now());
    this.consume(before);
  }

  // ---- Loop ----------------------------------------------------------------------

  private tick(dt: number): void {
    if (this.fit.dprChanged()) this.scheduleLayout();
    const now = this.clock.now();
    if (this.clockKind() !== (this.clock.usingAudio ? 'audio' : 'perf')) this.clockKind.set(this.clock.usingAudio ? 'audio' : 'perf');
    this.pings = this.pings.filter((p) => (p.t -= dt) > 0);

    if (this.phase() === 'play') {
      this.elapsed += dt * 1000;
      this.scheduleClicks(now);
      const before = this.rhythm.log.length;
      this.rhythm.expire(now);
      this.consume(before);
      if (this.rhythm.done && this.phase() === 'play') this.startFinale();
    } else if (this.phase() === 'finale') {
      this.finaleT += dt * 1000;
      if (this.finaleT >= BASKET.finaleMs) this.finish();
    }
    this.draw(now);
  }

  /** Woodblock clicks: on the audio timeline when it is the clock, so they are sample-accurate. */
  private scheduleClicks(now: number): void {
    while (this.nextClick < this.clickTimes.length && this.clickTimes[this.nextClick] - now < BASKET.lookaheadMs) {
      const at = this.clickTimes[this.nextClick];
      const accent = this.nextClick >= 2 && (this.nextClick - 2) % BASKET.spokes === 0;
      if (this.clock.usingAudio) this.audio.woodblock(this.clock.sourceTime(at), accent);
      else if (at >= now - 40) this.audio.woodblock(undefined, accent);
      this.nextClick++;
    }
  }

  private consume(from: number): void {
    const log = this.rhythm.log;
    for (let i = from; i < log.length; i++) this.show(log[i]);
    if (log.length > from) {
      this.judged.set(log.length);
      this.hits.set(this.rhythm.hits);
      this.streak.set(this.rhythm.streak);
      this.autoMs.set(Math.round(this.rhythm.autoMs));
    }
  }

  private show(j: Judgement): void {
    const bolga = j.verdict !== 'miss' && this.localStreak >= BASKET.streakColours;
    this.localStreak = j.verdict === 'miss' ? 0 : this.localStreak + 1;
    this.segs[j.beat] = { v: j.verdict, bolga };
    this.verdict.set(j.verdict);
    const g = this.geom();
    const r = this.ringR(Math.floor(j.beat / BASKET.spokes));
    const a = angleOf(j.beat % BASKET.spokes);
    this.pings.push({ x: g.cx + Math.cos(a) * r, y: g.cy + Math.sin(a) * r, t: 0.45, colour: j.verdict === 'perfect' ? '#ffd84a' : j.verdict === 'good' ? '#8fd19e' : '#b9a98a' });
    if (j.verdict === 'perfect') vibrate(BASKET.hapticMs);
    if (j.verdict === 'miss') this.audio.play('buzz', -6);
  }

  private startFinale(): void {
    this.phase.set('finale');
    this.finaleT = 0;
    this.audio.play('chime', 12);
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    const h = this.rhythm.hits;
    this.finished.emit({
      completed: true,
      stars: starsFor(h),
      score: h * 100 + this.rhythm.log.filter((j) => j.verdict === 'perfect').length * 50,
      durationMs: Math.round(this.elapsed),
      detail: `${h} of ${BEATS} beats woven`,
    });
  }

  // ---- Geometry ------------------------------------------------------------------

  private geom(): { cx: number; cy: number; R: number } {
    if (this.orient === 'portrait') return { cx: this.W / 2, cy: this.H * 0.54, R: BASKET.diameter.portrait / 2 };
    return { cx: 170, cy: this.H / 2 + 12, R: BASKET.diameter.landscape / 2 };
  }

  private ringR(row: number): number {
    return this.geom().R * (0.34 + row * 0.2);
  }

  // ---- Drawing -------------------------------------------------------------------

  private draw(now: number): void {
    const c = this.fit.ctx;
    if (!c) return;
    const { W, H } = this;
    c.fillStyle = '#f1e2bf';
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(138,90,43,0.08)';
    for (let y = 0; y < H; y += 14) c.fillRect(0, y, W, 5);
    const ph = this.phase();
    if (ph === 'play') this.drawBasket(c, now, 1);
    else this.drawFinale(c);
  }

  private drawBasket(c: CanvasRenderingContext2D, now: number, alpha: number, squash = 1, lift = 0): void {
    const { cx, cy, R } = this.geom();
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy - lift);
    c.scale(1, squash);
    // Disc and rim.
    c.fillStyle = '#dcc08a';
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#8a5a2b';
    c.lineWidth = 8;
    c.stroke();
    // Row tracks.
    c.lineWidth = 20;
    c.strokeStyle = 'rgba(138,90,43,0.16)';
    for (let r = 0; r < BASKET.rows; r++) {
      c.beginPath();
      c.arc(0, 0, this.ringR(r) - 0, 0, Math.PI * 2);
      c.stroke();
    }
    // Woven segments.
    c.lineCap = 'butt';
    for (let k = 0; k < this.segs.length; k++) {
      const s = this.segs[k];
      if (!s) continue;
      const row = Math.floor(k / BASKET.spokes);
      const i = k % BASKET.spokes;
      const rr = this.ringR(row);
      c.lineWidth = 20;
      c.globalAlpha = alpha * (s.v === 'miss' ? 0.8 : 1);
      c.strokeStyle = s.v === 'miss' ? BASKET.strawFaded : s.bolga ? BASKET.bolga[row] : BASKET.straw;
      c.beginPath();
      c.arc(0, 0, rr, angleOf(i - 1), angleOf(i));
      c.stroke();
      c.strokeStyle = 'rgba(74,47,28,0.35)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(0, 0, rr - 10, angleOf(i - 1), angleOf(i));
      c.arc(0, 0, rr + 10, angleOf(i), angleOf(i - 1), true);
      c.closePath();
      c.stroke();
    }
    c.globalAlpha = alpha;
    // Spokes: drawn over the weave at "under" crossings, beneath it otherwise (a short overlay does the trick).
    c.strokeStyle = '#5b3a1b';
    c.lineCap = 'round';
    c.lineWidth = 7;
    for (let s = 0; s < BASKET.spokes; s++) {
      const a = angleOf(s);
      c.beginPath();
      c.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      c.lineTo(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6));
      c.stroke();
    }
    // "Under" crossings: the spoke shows on top of the strand.
    c.lineWidth = 7;
    for (let k = 0; k < this.segs.length; k++) {
      if (!this.segs[k] || k % 2 === 0) continue;
      const a = angleOf(k % BASKET.spokes);
      const rr = this.ringR(Math.floor(k / BASKET.spokes));
      c.beginPath();
      c.moveTo(Math.cos(a) * (rr - 13), Math.sin(a) * (rr - 13));
      c.lineTo(Math.cos(a) * (rr + 13), Math.sin(a) * (rr + 13));
      c.stroke();
    }
    // Hub.
    c.fillStyle = '#5b3a1b';
    c.beginPath();
    c.arc(0, 0, 14, 0, Math.PI * 2);
    c.fill();
    if (this.phase() === 'play') this.drawStrand(c, now);
    for (const p of this.pings) {
      c.globalAlpha = Math.min(1, p.t / 0.3);
      c.strokeStyle = p.colour;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(p.x - cx, p.y - (cy - lift), 12 + (0.45 - p.t) * 50, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  private drawStrand(c: CanvasRenderingContext2D, now: number): void {
    const t = this.rhythm.times;
    // The strand is on beat k−1 → k; clamp to the song.
    let k = this.rhythm.next;
    while (k < BEATS - 1 && now > t[k]) k++;
    const iv = t[1] - t[0];
    const prevT = k === 0 ? t[0] - iv : t[k - 1];
    const f = Math.max(0, Math.min(1, (now - prevT) / (t[k] - prevT)));
    const ua = (kk: number) => (-90 + kk * (360 / BASKET.spokes)) * RAD;
    const a = ua(k - 1) + (ua(k) - ua(k - 1)) * f;
    const r0 = this.ringR(Math.floor(Math.max(0, k - 1) / BASKET.spokes));
    const r1 = this.ringR(Math.floor(k / BASKET.spokes));
    const r = r0 + (r1 - r0) * f;
    // Pulse on the target spoke, strongest at the beat.
    const near = Math.abs(now - t[k]) / 160;
    const pulse = this.reduceMotion ? (near < 1 ? 1 : 0) : Math.max(0, 1 - near);
    const ta = ua(k);
    c.strokeStyle = '#6b1d2a';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(Math.cos(ta) * r1, Math.sin(ta) * r1, 15 + pulse * 7, 0, Math.PI * 2);
    c.globalAlpha = 0.45 + pulse * 0.55;
    c.stroke();
    c.globalAlpha = 1;
    // The strand head.
    c.save();
    c.shadowColor = '#ffd84a';
    c.shadowBlur = 14;
    c.fillStyle = '#ffe27a';
    c.beginPath();
    c.arc(Math.cos(a) * r, Math.sin(a) * r, 10, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#6b1d2a';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }

  /** The basket lifts into a side view and the gifts drop in. */
  private drawFinale(c: CanvasRenderingContext2D): void {
    const f = Math.min(1, this.finaleT / BASKET.finaleMs);
    const flip = Math.min(1, f / 0.22);
    const g = this.geom();
    if (flip < 1) {
      if (this.reduceMotion) this.drawBasket(c, 0, 1 - flip);
      else this.drawBasket(c, 0, 1, 1 - flip * 0.75, flip * 30);
    }
    if (flip <= 0.5 && !this.reduceMotion) return;
    const t = Math.max(0, (f - 0.18) / 0.82);
    const cx = g.cx;
    const baseY = g.cy + 40;
    const w = Math.min(g.R * 1.5, 230);
    const h = 112;
    // Gifts first (behind the front of the basket).
    const gifts = [
      { dx: -w * 0.27, kind: 'book', top: baseY - 62 },
      { dx: -w * 0.05, kind: 'pencils', top: baseY - 78 },
      { dx: w * 0.14, kind: 'ball', top: baseY - 52 },
      { dx: w * 0.31, kind: 'bread', top: baseY - 40 },
    ] as const;
    gifts.forEach((gf, i) => {
      const k = Math.max(0, Math.min(1, (t - i * 0.18) / 0.4));
      if (k <= 0) return;
      const y = this.reduceMotion ? gf.top : gf.top - (1 - k * k) * 260;
      c.save();
      c.globalAlpha = this.reduceMotion ? k : 1;
      this.gift(c, gf.kind, cx + gf.dx, y);
      c.restore();
    });
    this.sideBasket(c, cx, baseY, w, h);
  }

  private rowColour(row: number): string {
    const ks = this.segs.slice(row * BASKET.spokes, (row + 1) * BASKET.spokes);
    return ks.some((s) => s?.bolga) ? BASKET.bolga[row] : BASKET.straw;
  }

  private sideBasket(c: CanvasRenderingContext2D, cx: number, y: number, w: number, h: number): void {
    c.save();
    c.beginPath();
    c.moveTo(cx - w / 2, y - h * 0.3);
    c.lineTo(cx + w / 2, y - h * 0.3);
    c.lineTo(cx + w * 0.36, y + h * 0.7);
    c.lineTo(cx - w * 0.36, y + h * 0.7);
    c.closePath();
    c.fillStyle = BASKET.straw;
    c.fill();
    c.clip();
    const bandH = (h) / BASKET.rows;
    for (let r = 0; r < BASKET.rows; r++) {
      c.fillStyle = this.rowColour(r);
      c.fillRect(cx - w, y - h * 0.3 + r * bandH, w * 2, bandH - 3);
      c.fillStyle = 'rgba(74,47,28,0.25)';
      for (let x = cx - w / 2; x < cx + w / 2; x += 22) c.fillRect(x + (r % 2) * 11, y - h * 0.3 + r * bandH, 3, bandH - 3);
    }
    c.restore();
    c.strokeStyle = '#8a5a2b';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(cx - w / 2, y - h * 0.3);
    c.lineTo(cx - w * 0.36, y + h * 0.7);
    c.lineTo(cx + w * 0.36, y + h * 0.7);
    c.lineTo(cx + w / 2, y - h * 0.3);
    c.stroke();
    c.fillStyle = '#8a5a2b';
    c.fillRect(cx - w / 2 - 3, y - h * 0.3 - 5, w + 6, 8);
  }

  private gift(c: CanvasRenderingContext2D, kind: 'book' | 'pencils' | 'ball' | 'bread', x: number, y: number): void {
    c.lineWidth = 2;
    c.strokeStyle = '#2a1f17';
    if (kind === 'book') {
      c.fillStyle = '#2f6fb0';
      c.fillRect(x - 22, y - 10, 44, 32);
      c.fillStyle = '#f4ead2';
      c.fillRect(x - 19, y - 7, 38, 26);
      c.fillStyle = '#2f6fb0';
      c.fillRect(x - 22, y - 10, 6, 32);
      c.strokeRect(x - 22, y - 10, 44, 32);
    } else if (kind === 'pencils') {
      ['#e04a3a', '#f2c230', '#2f8f4e'].forEach((col, i) => {
        c.save();
        c.translate(x + (i - 1) * 12, y + 8);
        c.rotate((i - 1) * 0.22);
        c.fillStyle = col;
        c.fillRect(-4, -38, 8, 52);
        c.strokeRect(-4, -38, 8, 52);
        c.fillStyle = '#e8c9a0';
        c.beginPath();
        c.moveTo(-4, -38);
        c.lineTo(0, -48);
        c.lineTo(4, -38);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      });
    } else if (kind === 'ball') {
      c.fillStyle = '#ce1126';
      c.beginPath();
      c.arc(x, y + 8, 20, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = '#fcd116';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y + 8, 12, 0.3, Math.PI - 0.3);
      c.stroke();
    } else {
      c.fillStyle = '#d99a4a';
      c.beginPath();
      c.ellipse(x, y + 12, 26, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = '#a8662a';
      c.beginPath();
      c.moveTo(x - 10, y + 5);
      c.lineTo(x - 4, y + 16);
      c.moveTo(x + 2, y + 3);
      c.lineTo(x + 8, y + 15);
      c.stroke();
    }
  }
}

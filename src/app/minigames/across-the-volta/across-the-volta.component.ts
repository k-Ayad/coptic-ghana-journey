import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { CanvasFit } from '../shared/canvas-fit';
import { GameLoop } from '../shared/game-loop';
import { vibrate, vibrateError } from '../shared/haptics';
import { PLAY_SIZE, Orientation, orientationOf } from '../shared/play-area';
import { COURSE_LENGTH, VOLTA } from './volta.config';
import { CourseItem, SailState, makeCourse, riverCentre, starsFor, stepSail } from './volta.engine';

type Phase = 'sail' | 'landing' | 'done';

/**
 * Across the Volta (St. Moses): Canvas 2D. The river scrolls down while the
 * canoe "travels up". Everything per-frame is drawn directly; signals change
 * only on a crate pickup, a log hit, a steering press and the phase.
 */
@Component({
  selector: 'app-across-the-volta',
  templateUrl: './across-the-volta.component.html',
  styleUrl: './across-the-volta.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-phase]': 'phase()',
    '[attr.data-crates]': 'crates()',
    '[attr.data-hits]': 'hits()',
    '[attr.data-seed]': 'seed',
    '(pointerdown)': 'onDown($event)',
    '(pointermove)': 'onMove($event)',
    '(pointerup)': 'onUp($event)',
    '(pointercancel)': 'onUp($event)',
  },
})
export class AcrossTheVoltaComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly marker = viewChild.required<ElementRef<HTMLElement>>('marker');

  protected readonly total = VOLTA.crates;
  protected readonly crates = signal(0);
  protected readonly hits = signal(0);
  protected readonly phase = signal<Phase>('sail');
  protected readonly steer = signal<-1 | 0 | 1>(0);

  readonly seed = (Math.random() * 2 ** 32) >>> 0;
  protected readonly course: CourseItem[] = makeCourse(this.seed);
  // Plain fields, written every frame.
  protected dist = 0;
  /** Canoe offset from the river centre, px. */
  protected off = 0;
  private vx = 0;
  private slowT = 0;
  private wobbleT = 0;
  private landT = 0;
  private time = 0;
  private elapsed = 0;
  private W: number = PLAY_SIZE.portrait.w;
  private H: number = PLAY_SIZE.portrait.h;
  private orient: Orientation = 'portrait';
  private fit!: CanvasFit;
  private layoutTimers: number[] = [];
  private popups: { x: number; y: number; t: number }[] = [];
  private readonly pointers = new Map<number, -1 | 1>();
  private keyLeft = false;
  private keyRight = false;
  private emitted = false;
  private readonly reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly loop = new GameLoop((dt) => this.tick(dt));

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const setKey = (e: KeyboardEvent, down: boolean) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const dir = VOLTA.keys[e.key.toLowerCase()];
      if (dir === undefined) return;
      if (dir < 0) this.keyLeft = down;
      else this.keyRight = down;
      this.syncSteer();
      e.preventDefault();
    };
    const onDown = (e: KeyboardEvent) => setKey(e, true);
    const onUp = (e: KeyboardEvent) => setKey(e, false);
    const onResize = () => this.scheduleLayout();
    const onBlur = () => {
      this.keyLeft = this.keyRight = false;
      this.pointers.clear();
      this.syncSteer();
    };
    addEventListener('keydown', onDown);
    addEventListener('keyup', onUp);
    addEventListener('resize', onResize);
    addEventListener('blur', onBlur);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onDown);
      removeEventListener('keyup', onUp);
      removeEventListener('resize', onResize);
      removeEventListener('blur', onBlur);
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

  // ---- Geometry ----------------------------------------------------------------

  private get riverW(): number {
    return this.W * VOLTA.river[this.orient];
  }
  private get canoeY(): number {
    return this.H * VOLTA.canoeY;
  }

  private scheduleLayout(): void {
    this.layoutTimers.forEach(clearTimeout);
    this.layoutTimers = [0, 60, 250].map((ms) => window.setTimeout(() => this.layout(), ms));
  }

  private layout(): void {
    const o = orientationOf(innerWidth, innerHeight);
    if (o !== this.orient) {
      // Keep the canoe at the same place across the river.
      const k = (this.W * VOLTA.river[o]) / this.riverW;
      this.off *= k;
      this.vx *= k;
      this.orient = o;
      this.W = PLAY_SIZE[o].w;
      this.H = PLAY_SIZE[o].h;
      this.popups.length = 0;
    }
    if (this.fit.fit(this.W, this.H)) this.draw();
  }

  // ---- Input -------------------------------------------------------------------

  protected onDown(e: PointerEvent): void {
    if (this.paused() || (e.target as HTMLElement).closest('button')) return;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    this.pointers.set(e.pointerId, this.sideOf(e));
    this.syncSteer();
  }

  protected onMove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, this.sideOf(e));
    this.syncSteer();
  }

  protected onUp(e: PointerEvent): void {
    if (this.pointers.delete(e.pointerId)) this.syncSteer();
  }

  /** Left half of the play area steers left, right half steers right. */
  private sideOf(e: PointerEvent): -1 | 1 {
    const r = this.canvas().nativeElement.getBoundingClientRect();
    return e.clientX < r.left + r.width / 2 ? -1 : 1;
  }

  private syncSteer(): void {
    let left = this.keyLeft;
    let right = this.keyRight;
    this.pointers.forEach((s) => (s < 0 ? (left = true) : (right = true)));
    // Both or none: straight on.
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir !== this.steer()) this.steer.set(dir as -1 | 0 | 1);
    this.leftHeld.set(left);
    this.rightHeld.set(right);
  }
  protected readonly leftHeld = signal(false);
  protected readonly rightHeld = signal(false);

  // ---- Loop --------------------------------------------------------------------

  private tick(dt: number): void {
    if (this.fit.dprChanged()) this.scheduleLayout();
    this.time += dt;
    this.elapsed += dt * 1000;
    if (this.wobbleT > 0) this.wobbleT -= dt * 1000;
    this.popups = this.popups.filter((p) => (p.t -= dt) > 0);

    if (this.phase() === 'sail') this.sail(dt);
    else if (this.phase() === 'landing') {
      this.landT += dt * 1000;
      if (this.landT >= VOLTA.landingMs) this.finish();
    }
    this.draw();
  }

  private sail(dt: number): void {
    const dir = this.steer();
    const st: SailState = { dist: this.dist, off: this.off, vx: this.vx, slowT: this.slowT, touching: false };
    const ev = stepSail(st, this.course, dir, dt, this.W, this.riverW);
    this.dist = st.dist;
    this.off = st.off;
    this.vx = st.vx;
    this.slowT = st.slowT;
    ev.logs.forEach(() => this.hitLog());
    const cx = riverCentre(this.dist, this.W, this.riverW) + this.off;
    ev.crates.forEach(() => this.pickCrate(cx));
    this.updateBar();
    if (this.dist >= COURSE_LENGTH) {
      this.phase.set('landing');
      this.landT = 0;
      this.vx = 0;
      this.audio.play('chime', 12);
    }
  }

  private hitLog(): void {
    this.slowT = VOLTA.logSlowMs;
    this.wobbleT = VOLTA.wobbleMs;
    this.hits.update((n) => n + 1);
    this.audio.play('thud');
    vibrateError();
  }

  private pickCrate(x: number): void {
    this.crates.update((n) => n + 1);
    this.popups.push({ x, y: this.canoeY - 30, t: 0.7 });
    this.audio.play('chime', this.crates() - 1);
    vibrate(VOLTA.hapticMs);
  }

  /** Distance bar: the canoe icon rides a line to the landing. Written straight to the DOM. */
  private updateBar(): void {
    this.marker().nativeElement.style.left = `${(this.dist / COURSE_LENGTH) * 100}%`;
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    const c = this.crates();
    const h = this.hits();
    this.finished.emit({
      completed: true,
      stars: starsFor(c, h),
      score: Math.max(0, c * VOLTA.scorePerCrate - h * VOLTA.scorePerHit),
      durationMs: Math.round(this.elapsed),
      detail: `${c} of ${VOLTA.crates} crates, ${h} log${h === 1 ? '' : 's'} hit`,
    });
  }

  // ---- Drawing -----------------------------------------------------------------

  private draw(): void {
    const c = this.fit.ctx;
    if (!c) return;
    const { W, H } = this;
    const rw = this.riverW;
    const half = rw / 2;
    const cy = this.canoeY;
    const landY = cy - (COURSE_LENGTH - this.dist) - 16; // screen y of the shoreline

    // Ground: banks and river, row by row so the river can curve.
    c.fillStyle = '#3f8f4a';
    c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) {
      const d = this.dist + (cy - y);
      const mid = riverCentre(d, W, rw);
      c.fillStyle = '#7fb069';
      c.fillRect(mid - half - 10, y, 10, 5);
      c.fillRect(mid + half, y, 10, 5);
      c.fillStyle = (Math.floor(d / 22) + Math.floor(mid)) % 2 ? '#2f86a6' : '#2b7d9c';
      c.fillRect(mid - half, y, rw, 5);
    }
    // Ripples drift with the scroll (still under reduced motion).
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 2;
    for (let d0 = 0; d0 < COURSE_LENGTH + 200; d0 += 90) {
      const y = cy - (d0 - this.dist);
      if (y < -10 || y > H + 10) continue;
      const mid = riverCentre(d0, W, rw);
      const x = mid + (((d0 * 37) % rw) - half) * 0.8;
      c.beginPath();
      c.moveTo(x - 10, y);
      c.quadraticCurveTo(x, y - 4, x + 10, y);
      c.stroke();
    }
    // Palms on both banks.
    for (let d0 = 60; d0 < COURSE_LENGTH + 500; d0 += 210) {
      const y = cy - (d0 - this.dist);
      if (y < -40 || y > H + 40) continue;
      const left = (d0 / 210) % 2 < 1;
      const mid = riverCentre(d0, W, rw);
      const room = (W - rw) / 2;
      this.palm(c, left ? mid - half - 18 - ((d0 * 13) % Math.max(6, room - 40)) * 0.6 : mid + half + 18 + ((d0 * 7) % Math.max(6, room - 40)) * 0.6, y);
      this.palm(c, !left ? mid - half - 14 - ((d0 * 5) % Math.max(6, room - 40)) * 0.5 : mid + half + 14 + ((d0 * 11) % Math.max(6, room - 40)) * 0.5, y + 70);
    }
    // The landing: sand and the School Hall.
    if (landY > -260) {
      c.fillStyle = '#e9d9a8';
      c.fillRect(0, 0, W, Math.max(0, landY));
      c.fillStyle = '#d6c28a';
      c.fillRect(0, Math.max(0, landY - 6), W, 6);
      // Jetty planks.
      const jx = riverCentre(COURSE_LENGTH, W, rw);
      c.fillStyle = '#8a5a3c';
      c.fillRect(jx - 40, landY, 80, 18);
      this.hall(c, jx, landY - 120);
    }

    // Crates and logs.
    const half30 = half - 30;
    for (const it of this.course) {
      const y = cy - (it.d - this.dist);
      if (y < -40 || y > H + 40 || (it.kind === 'crate' && it.done)) continue;
      const x = riverCentre(it.d, W, rw) + it.u * half30;
      if (it.kind === 'log') this.log(c, x, y, !!it.done);
      else this.crate(c, x, y);
    }

    this.drawCanoe(c);
    for (const p of this.popups) {
      c.globalAlpha = Math.min(1, p.t / 0.4);
      c.fillStyle = '#fff';
      c.font = '800 16px Inter, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('+1', p.x, p.y - (0.7 - p.t) * 40);
    }
    c.globalAlpha = 1;
    if (this.phase() !== 'sail') this.drawChildren(c, landY);
  }

  private palm(c: CanvasRenderingContext2D, x: number, y: number): void {
    c.strokeStyle = '#6b4a2b';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x, y + 18);
    c.quadraticCurveTo(x + 4, y + 4, x + 2, y - 8);
    c.stroke();
    c.strokeStyle = '#1f6b34';
    c.lineWidth = 3;
    for (const a of [-2.6, -2.1, -1.57, -1.0, -0.5]) {
      c.beginPath();
      c.moveTo(x + 2, y - 8);
      c.quadraticCurveTo(x + 2 + Math.cos(a) * 12, y - 8 + Math.sin(a) * 12 - 4, x + 2 + Math.cos(a) * 20, y - 8 + Math.sin(a) * 18 + 6);
      c.stroke();
    }
  }

  private log(c: CanvasRenderingContext2D, x: number, y: number, hit: boolean): void {
    c.save();
    c.translate(x, y);
    c.rotate(hit ? 0.2 : -0.08);
    c.globalAlpha = hit ? 0.6 : 1;
    c.fillStyle = '#6b4a2b';
    c.beginPath();
    c.roundRect(-VOLTA.log.hw, -VOLTA.log.hh, VOLTA.log.hw * 2, VOLTA.log.hh * 2, 10);
    c.fill();
    c.strokeStyle = '#3d2a17';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#a97c50';
    c.beginPath();
    c.ellipse(VOLTA.log.hw - 5, 0, 4, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#3d2a17';
    c.beginPath();
    c.moveTo(-14, -3);
    c.lineTo(8, -3);
    c.moveTo(-20, 4);
    c.lineTo(0, 4);
    c.stroke();
    c.restore();
  }

  private crate(c: CanvasRenderingContext2D, x: number, y: number): void {
    const s = VOLTA.crate.hw;
    c.fillStyle = '#c9a227';
    c.fillRect(x - s, y - s, s * 2, s * 2);
    c.strokeStyle = '#6b1d2a';
    c.lineWidth = 3;
    c.strokeRect(x - s, y - s, s * 2, s * 2);
    c.beginPath();
    c.moveTo(x - s, y - s);
    c.lineTo(x + s, y + s);
    c.moveTo(x + s, y - s);
    c.lineTo(x - s, y + s);
    c.stroke();
  }

  private drawCanoe(c: CanvasRenderingContext2D): void {
    const x = riverCentre(this.dist, this.W, this.riverW) + this.off;
    const y = this.canoeY;
    c.save();
    c.translate(x, y);
    // Hit: a wobble, or a blink when motion is reduced.
    if (this.wobbleT > 0) {
      if (this.reduceMotion) c.globalAlpha = Math.floor(this.wobbleT / 100) % 2 ? 0.45 : 1;
      else c.rotate(Math.sin(this.wobbleT / 40) * 0.22 * (this.wobbleT / VOLTA.wobbleMs));
    }
    // Lean a little into the turn.
    else if (!this.reduceMotion) c.rotate(this.vx / 1400);
    c.fillStyle = '#8a5a3c';
    c.beginPath();
    c.moveTo(0, -30);
    c.quadraticCurveTo(15, -8, 13, 26);
    c.lineTo(-13, 26);
    c.quadraticCurveTo(-15, -8, 0, -30);
    c.fill();
    c.strokeStyle = '#4a2f1c';
    c.lineWidth = 2;
    c.stroke();
    ['#ce1126', '#fcd116', '#006b3f'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(-12 + i * 8, 0, 8, 6);
    });
    // Paddler.
    c.fillStyle = '#6b1d2a';
    c.beginPath();
    c.arc(0, 12, 7, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#c9a227';
    c.lineWidth = 3;
    const sw = Math.sin(this.time * 6) * 6;
    c.beginPath();
    c.moveTo(-18, 16 + sw);
    c.lineTo(18, 8 - sw);
    c.stroke();
    // Crates aboard.
    for (let i = 0; i < Math.min(this.crates(), 4); i++) {
      c.fillStyle = '#c9a227';
      c.fillRect(-9 + (i % 2) * 10, -14 + Math.floor(i / 2) * -8, 8, 7);
    }
    c.restore();
  }

  private hall(c: CanvasRenderingContext2D, x: number, y: number): void {
    c.fillStyle = '#fbf6ea';
    c.fillRect(x - 70, y, 140, 70);
    c.fillStyle = '#6b1d2a';
    c.beginPath();
    c.moveTo(x - 82, y);
    c.lineTo(x, y - 36);
    c.lineTo(x + 82, y);
    c.closePath();
    c.fill();
    c.fillStyle = '#4a2f1c';
    c.fillRect(x - 12, y + 30, 24, 40);
    c.fillStyle = '#c9a227';
    c.fillRect(x - 56, y + 14, 22, 20);
    c.fillRect(x + 34, y + 14, 22, 20);
    c.fillStyle = '#2a1f17';
    c.font = '800 13px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('School Hall', x, y - 6);
  }

  /** Landing scene: three children carry the crates from the canoe to the hall. */
  private drawChildren(c: CanvasRenderingContext2D, landY: number): void {
    const t = Math.min(1, this.landT / (VOLTA.landingMs * 0.85));
    const x0 = riverCentre(COURSE_LENGTH, this.W, this.riverW);
    const doorY = landY - 120 + 70;
    const per = Math.ceil(this.crates() / 3);
    for (let k = 0; k < 3; k++) {
      const tk = Math.max(0, Math.min(1, t * 1.25 - k * 0.14));
      const x = x0 + (k - 1) * 22 - (1 - tk) * 0;
      const y = landY + 8 - tk * (landY + 8 - doorY);
      const step = this.reduceMotion ? 0 : Math.sin(this.landT / 90 + k) * 2;
      c.fillStyle = ['#c2410c', '#006b3f', '#6b1d2a'][k];
      c.beginPath();
      c.roundRect(x - 6, y - 14 + step, 12, 18, 4);
      c.fill();
      c.fillStyle = '#8a5a3c';
      c.beginPath();
      c.arc(x, y - 20 + step, 6, 0, Math.PI * 2);
      c.fill();
      for (let n = 0; n < Math.min(per, 4); n++) {
        c.fillStyle = '#c9a227';
        c.fillRect(x - 8, y - 32 + step - n * 8, 16, 7);
        c.strokeStyle = '#6b1d2a';
        c.lineWidth = 1.5;
        c.strokeRect(x - 8, y - 32 + step - n * 8, 16, 7);
      }
    }
  }
}

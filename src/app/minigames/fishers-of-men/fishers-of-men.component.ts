import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { vibrate, vibrateError } from '../shared/haptics';
import { PLAY_SIZE, Orientation, orientationOf, toLogical } from '../shared/play-area';
import { mulberry32 } from '../shared/rng';
import { FISH } from './fishers.config';

type FishState = 'swim' | 'flip' | 'caught' | 'fade';

interface Fish {
  word: number;
  x: number;
  y: number;
  vx: number;
  w: number;
  state: FishState;
  /** Time left in flip / caught / fade, seconds. */
  t: number;
  alpha: number;
  spin: number;
  color: number;
}

interface Splash { x: number; y: number; vx: number; vy: number; t: number; r: number }

const COLORS = [
  { body: '#6b1d2a', ink: '#fff' },
  { body: '#c9a227', ink: '#2a1f17' },
  { body: '#006b3f', ink: '#fff' },
  { body: '#c2410c', ink: '#fff' },
];

/**
 * Fishers of Men (St. Peter): steer the canoe and catch the verse words in
 * order. Canvas 2D: everything per-frame is drawn straight to the canvas, so
 * no signal changes per frame; signals change only when a word is caught.
 */
@Component({
  selector: 'app-fishers-of-men',
  templateUrl: './fishers-of-men.component.html',
  styleUrl: './fishers-of-men.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-caught]': 'caught()',
    '[attr.data-wrong]': 'wrong()',
    '[attr.data-phase]': 'phase()',
    '(pointerdown)': 'onDown($event)',
    '(pointermove)': 'onMove($event)',
    '(pointerup)': 'onUp($event)',
    '(pointercancel)': 'onUp($event)',
  },
})
export class FishersOfMenComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');

  protected readonly words = FISH.verse;
  protected readonly reference = FISH.reference;
  protected readonly fullVerse = FISH.fullVerse;
  protected readonly caught = signal(0);
  protected readonly wrong = signal(0);
  protected readonly phase = signal<'play' | 'verse' | 'done'>('play');
  protected readonly label = computed(() => {
    const n = this.caught();
    return n >= FISH.verse.length ? 'The whole verse!' : `Catch: ${FISH.verse[n]} (${n} of ${FISH.verse.length})`;
  });

  // Plain fields: read and written every frame, never bound to the template.
  protected fish: Fish[] = [];
  private splashes: Splash[] = [];
  private W: number = PLAY_SIZE.portrait.w;
  private H: number = PLAY_SIZE.portrait.h;
  private orient: Orientation = 'portrait';
  private canoeX = this.W / 2;
  private targetX = this.W / 2;
  private keyDir = 0;
  private pointerId = -1;
  private ctx: CanvasRenderingContext2D | null = null;
  private time = 0;
  private elapsed = 0;
  private spawnT = 0.5;
  private verseT = 0;
  private emitted = false;
  private readonly reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly rand = mulberry32((Math.random() * 2 ** 32) >>> 0);
  private readonly loop = new GameLoop((dt) => this.tick(dt));
  private layoutTimers: number[] = [];
  private dpr = 0;

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft') this.keyDir = -1;
      else if (e.key === 'ArrowRight') this.keyDir = 1;
      else return;
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === 'ArrowLeft' && this.keyDir < 0) || (e.key === 'ArrowRight' && this.keyDir > 0)) this.keyDir = 0;
    };
    const onResize = () => this.scheduleLayout();
    const onBlur = () => (this.keyDir = 0);
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKeyUp);
    addEventListener('resize', onResize);
    addEventListener('blur', onBlur);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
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
    this.canoeX = this.targetX = this.W / 2;
    this.spawnNeeded(true);
    this.scheduleLayout();
    this.loop.start();
  }

  // ---- Geometry ----------------------------------------------------------------

  private get cfg() {
    return FISH.canoe[this.orient];
  }
  private get waterTop(): number {
    return this.H * FISH.skyShare;
  }
  private get canoeTop(): number {
    return this.H - this.cfg.bottom - this.cfg.h;
  }
  private laneY(i: number): number {
    const n = FISH.lanes[this.orient];
    const a = this.waterTop + 34;
    const b = this.canoeTop - (this.orient === 'portrait' ? 80 : 60);
    return a + ((b - a) * i) / (n - 1);
  }

  /** Size the backing store to the on-screen size × min(DPR, 2), and rescale state if the orientation changed. */
  private scheduleLayout(): void {
    this.layoutTimers.forEach(clearTimeout);
    this.layoutTimers = [0, 60, 250].map((ms) => window.setTimeout(() => this.layout(), ms));
  }

  private layout(): void {
    const o = orientationOf(innerWidth, innerHeight);
    const { w, h } = PLAY_SIZE[o];
    if (w !== this.W) {
      const fx = w / this.W;
      const fy = h / this.H;
      this.fish.forEach((f) => { f.x *= fx; f.y *= fy; });
      this.splashes.length = 0;
      this.canoeX *= fx;
      this.targetX *= fx;
      this.W = w;
      this.H = h;
      this.orient = o;
    }
    const cv = this.canvas().nativeElement;
    const rect = cv.getBoundingClientRect();
    if (rect.width < 2) return;
    this.dpr = window.devicePixelRatio;
    const ratio = Math.min(this.dpr || 1, FISH.maxDpr);
    const bw = Math.round(rect.width * ratio);
    const bh = Math.round(rect.height * ratio);
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw;
      cv.height = bh;
    }
    this.ctx = cv.getContext('2d');
    this.ctx?.setTransform(bw / this.W, 0, 0, bh / this.H, 0, 0);
    this.clampCanoe();
    this.draw();
  }

  // ---- Input -------------------------------------------------------------------

  protected onDown(e: PointerEvent): void {
    if (this.paused() || this.pointerId !== -1) return;
    if ((e.target as HTMLElement).closest('button')) return;
    this.pointerId = e.pointerId;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    this.follow(e);
  }

  protected onMove(e: PointerEvent): void {
    if (e.pointerId === this.pointerId && !this.paused()) this.follow(e);
  }

  protected onUp(e: PointerEvent): void {
    if (e.pointerId === this.pointerId) this.pointerId = -1;
  }

  private follow(e: PointerEvent): void {
    const rect = this.canvas().nativeElement.getBoundingClientRect();
    if (rect.width < 2) return;
    this.targetX = toLogical(e.clientX, e.clientY, rect, rect.width / this.W).x;
    this.clampTarget();
  }

  private clampTarget(): void {
    const half = this.cfg.w / 2;
    this.targetX = Math.max(half, Math.min(this.W - half, this.targetX));
  }

  private clampCanoe(): void {
    const half = this.cfg.w / 2;
    this.canoeX = Math.max(half, Math.min(this.W - half, this.canoeX));
    this.clampTarget();
  }

  // ---- Loop --------------------------------------------------------------------

  private tick(dt: number): void {
    // A new pixel ratio (window moved to another screen) changes no size, so no resize event: check it here.
    if (window.devicePixelRatio !== this.dpr) {
      this.dpr = window.devicePixelRatio;
      this.scheduleLayout();
    }
    this.time += dt;
    this.elapsed += dt * 1000;
    if (this.keyDir) {
      this.targetX += this.keyDir * FISH.keySpeed * dt;
      this.clampTarget();
    }
    this.canoeX += (this.targetX - this.canoeX) * (1 - Math.exp(-FISH.followRate * dt));
    const assist = this.elapsed >= FISH.assistAfterMs;
    const needed = this.caught();
    const half = this.cfg.w / 2;
    const zoneTop = this.canoeTop;
    const zoneBottom = this.canoeTop + FISH.catchBandPx;

    for (const f of this.fish) {
      switch (f.state) {
        case 'swim': {
          f.alpha = Math.min(1, f.alpha + dt * 1000 / FISH.fadeInMs);
          if (assist && f.word === needed && this.phase() === 'play') {
            f.vx = Math.max(-FISH.speedMax, Math.min(FISH.speedMax, (this.canoeX - f.x) * FISH.assistSteer));
          }
          f.x += f.vx * dt;
          f.y += FISH.driftSpeed * dt;
          const overlapsX = Math.abs(f.x - this.canoeX) < half + f.w / 2;
          const overlapsY = f.y + FISH.fishH / 2 > zoneTop && f.y - FISH.fishH / 2 < zoneBottom;
          if (overlapsX && overlapsY && this.phase() === 'play') this.onCatch(f);
          else if (f.y - FISH.fishH / 2 > zoneBottom) { f.state = 'fade'; f.t = FISH.fadeMs / 1000; }
          break;
        }
        case 'flip':
          if (!this.reduceMotion) { f.y -= 220 * dt; f.spin += 9 * dt; }
          f.alpha = Math.max(0, f.t / (FISH.flipMs / 1000));
          f.t -= dt;
          break;
        case 'caught':
          f.x += (this.canoeX - f.x) * Math.min(1, dt * 14);
          f.y += (zoneTop - f.y) * Math.min(1, dt * 14);
          f.alpha = Math.max(0, f.t / (FISH.caughtMs / 1000));
          f.t -= dt;
          break;
        case 'fade':
          f.alpha = Math.max(0, f.t / (FISH.fadeMs / 1000));
          f.t -= dt;
          break;
      }
    }
    // Remove finished fish and any that have swum off the sides.
    this.fish = this.fish.filter((f) => (f.state === 'swim' ? f.x > -f.w && f.x < this.W + f.w : f.t > 0));

    if (this.phase() === 'play') {
      this.keepNeededOnScreen();
      if (!assist) {
        this.spawnT -= dt;
        if (this.spawnT <= 0) {
          this.spawnT = FISH.spawnMin + this.rand() * (FISH.spawnMax - FISH.spawnMin);
          if (this.fish.length < FISH.maxFish) this.spawn(this.decoyWord(), false);
        }
      }
    } else if (this.phase() === 'verse') {
      this.verseT -= dt;
      if (this.verseT <= 0) this.finish();
    }
    this.stepSplashes(dt);
    this.draw();
  }

  private onCatch(f: Fish): void {
    const right = f.word === this.caught();
    this.addSplash(f.x, this.canoeTop + 4, right ? 10 : 6);
    if (right) {
      f.state = 'caught';
      f.t = FISH.caughtMs / 1000;
      const n = this.caught() + 1;
      this.caught.set(n);
      this.audio.play('chime', n - 1);
      vibrate(FISH.hapticMs);
      if (n >= FISH.verse.length) {
        this.phase.set('verse');
        this.verseT = FISH.verseMs / 1000;
        this.audio.play('chime', 12);
        // Remaining fish fade out; the full verse takes the stage.
        this.fish.forEach((o) => { if (o !== f && o.state === 'swim') { o.state = 'fade'; o.t = FISH.fadeMs / 1000; } });
      }
    } else {
      f.state = 'flip';
      f.t = FISH.flipMs / 1000;
      this.wrong.update((n) => n + 1);
      this.audio.play('buzz');
      vibrateError();
    }
  }

  // ---- Spawning ----------------------------------------------------------------

  private onScreenNeeded(): boolean {
    const n = this.caught();
    return this.fish.some((f) => f.word === n && f.state === 'swim' && f.x >= 0 && f.x <= this.W && f.y > this.waterTop && f.y < this.canoeTop + FISH.catchBandPx);
  }

  /** The next needed word must always be on screen: respawn it the moment it is gone. */
  private keepNeededOnScreen(): void {
    if (!this.onScreenNeeded()) this.spawnNeeded(false);
  }

  private spawnNeeded(initial: boolean): void {
    const word = this.caught();
    // Never exceed the fish cap: drop the decoy nearest the water's bottom first.
    while (this.fish.length >= FISH.maxFish) {
      let victim = -1;
      this.fish.forEach((f, i) => { if (f.word !== word && (victim < 0 || f.y > this.fish[victim].y)) victim = i; });
      if (victim < 0) break;
      this.fish.splice(victim, 1);
    }
    this.spawn(word, true, initial);
  }

  private decoyWord(): number {
    const needed = this.caught();
    let w = Math.floor(this.rand() * FISH.verse.length);
    if (w === needed) w = (w + 1) % FISH.verse.length;
    return w;
  }

  private spawn(word: number, visible: boolean, initial = false): void {
    const n = FISH.lanes[this.orient];
    let lane = Math.floor(this.rand() * n);
    // Prefer a lane with nothing near the entry edge.
    for (let k = 0; k < n; k++) {
      const l = (lane + k) % n;
      const dir = l % 2 === 0 ? 1 : -1;
      const entry = dir > 0 ? 0 : this.W;
      if (!this.fish.some((f) => f.state === 'swim' && Math.abs(f.y - this.laneY(l)) < 40 && Math.abs(f.x - entry) < 110)) { lane = l; break; }
    }
    const dir = lane % 2 === 0 ? 1 : -1;
    const w = Math.max(60, FISH.verse[word].length * 11 + 34);
    const speed = FISH.speedMin + this.rand() * (FISH.speedMax - FISH.speedMin);
    // The needed fish appears already inside the screen so it is visible at once.
    const x = initial ? this.W * (0.25 + this.rand() * 0.5)
      : visible ? (dir > 0 ? w / 2 + 6 : this.W - w / 2 - 6)
      : dir > 0 ? -w / 2 : this.W + w / 2;
    this.fish.push({
      word, x, y: this.laneY(lane) + (this.rand() - 0.5) * 16, vx: dir * speed, w,
      state: 'swim', t: 0, alpha: visible && !initial ? 0 : 1, spin: 0, color: Math.floor(this.rand() * COLORS.length),
    });
  }

  private addSplash(x: number, y: number, count: number): void {
    const k = this.reduceMotion ? 3 : count;
    for (let i = 0; i < k && this.splashes.length < 40; i++) {
      const a = Math.PI * (1 + this.rand());
      const s = 40 + this.rand() * 90;
      this.splashes.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: FISH.splashMs / 1000, r: 2 + this.rand() * 3 });
    }
  }

  private stepSplashes(dt: number): void {
    for (const s of this.splashes) {
      s.t -= dt;
      if (!this.reduceMotion) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; }
    }
    this.splashes = this.splashes.filter((s) => s.t > 0);
  }

  // ---- Drawing -----------------------------------------------------------------

  private draw(): void {
    const c = this.ctx;
    if (!c) return;
    const { W, H } = this;
    const wt = this.waterTop;

    // Sky / sand band, then water.
    const sky = c.createLinearGradient(0, 0, 0, wt);
    sky.addColorStop(0, '#f7e7b8');
    sky.addColorStop(1, '#efe6d2');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, wt);
    c.fillStyle = '#e3c98c';
    c.beginPath();
    c.arc(W - 40, wt - 6, 22, Math.PI, 0);
    c.fill();
    const water = c.createLinearGradient(0, wt, 0, H);
    water.addColorStop(0, '#2f8aa6');
    water.addColorStop(1, '#1b5873');
    c.fillStyle = water;
    c.fillRect(0, wt, W, H - wt);
    c.fillStyle = '#c9a227';
    c.fillRect(0, wt - 2, W, 3);

    // Waves (static under reduced motion).
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 2;
    const shift = this.reduceMotion ? 0 : (this.time * 14) % 60;
    for (let row = 0; row < 7; row++) {
      const y = wt + 40 + row * ((H - wt - 60) / 6);
      c.beginPath();
      for (let x = -60 + shift + (row % 2) * 30; x < W + 60; x += 60) {
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 15, y - 6, x + 30, y);
        c.quadraticCurveTo(x + 45, y + 6, x + 60, y);
      }
      c.stroke();
    }

    for (const f of this.fish) this.drawFish(c, f);
    this.drawCanoe(c);
    for (const s of this.splashes) {
      c.globalAlpha = Math.max(0, s.t / (FISH.splashMs / 1000));
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  private drawFish(c: CanvasRenderingContext2D, f: Fish): void {
    const pal = COLORS[f.color];
    const h = FISH.fishH;
    const dir = f.vx >= 0 ? 1 : -1;
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, f.alpha));
    c.translate(f.x, f.y);
    if (f.state === 'caught') c.scale(0.8, 0.8);
    c.rotate(f.spin);
    c.scale(dir, 1);
    // Tail, body, eye.
    c.fillStyle = pal.body;
    c.beginPath();
    c.moveTo(-f.w / 2 + 4, 0);
    c.lineTo(-f.w / 2 - 12, -h / 2 + 2);
    c.lineTo(-f.w / 2 - 12, h / 2 - 2);
    c.closePath();
    c.fill();
    c.beginPath();
    c.ellipse(0, 0, f.w / 2, h / 2, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(f.w / 2 - 10, -3, 3.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#111';
    c.beginPath();
    c.arc(f.w / 2 - 9, -3, 1.5, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // The label stays upright and unmirrored.
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, f.alpha));
    c.translate(f.x, f.y);
    c.rotate(f.spin);
    c.font = '800 16px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = pal.ink;
    c.fillText(FISH.verse[f.word], -dir * 4, 1);
    c.restore();
  }

  private drawCanoe(c: CanvasRenderingContext2D): void {
    const { w, h } = this.cfg;
    const x = this.canoeX;
    const top = this.canoeTop;
    const bob = this.reduceMotion ? 0 : Math.sin(this.time * 2.4) * 1.5;
    c.save();
    c.translate(x, top + bob);
    // Catch-zone hint: a faint dashed line along the canoe's top.
    c.strokeStyle = 'rgba(255,255,255,0.5)';
    c.setLineDash([5, 5]);
    c.lineWidth = 2;
    c.strokeRect(-w / 2, 0, w, FISH.catchBandPx);
    c.setLineDash([]);
    // Mast and sail.
    c.strokeStyle = '#4a2f1c';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, FISH.catchBandPx);
    c.lineTo(0, FISH.catchBandPx - 34);
    c.stroke();
    c.fillStyle = '#fbf6ea';
    c.beginPath();
    c.moveTo(2, FISH.catchBandPx - 32);
    c.lineTo(24, FISH.catchBandPx - 8);
    c.lineTo(2, FISH.catchBandPx - 8);
    c.closePath();
    c.fill();
    // Hull.
    const hy = FISH.catchBandPx;
    const hh = h - FISH.catchBandPx + 16;
    c.fillStyle = '#8a5a3c';
    c.beginPath();
    c.moveTo(-w / 2 - 8, hy);
    c.lineTo(w / 2 + 8, hy);
    c.quadraticCurveTo(w / 2 - 6, hy + hh, 0, hy + hh);
    c.quadraticCurveTo(-w / 2 + 6, hy + hh, -w / 2 - 8, hy);
    c.closePath();
    c.fill();
    // Ghana stripe along the gunwale.
    const sw = (w + 16) / 3;
    ['#ce1126', '#fcd116', '#006b3f'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(-w / 2 - 8 + i * sw, hy, sw, 6);
    });
    c.restore();
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    const m = this.wrong();
    this.finished.emit({
      completed: true,
      stars: m <= FISH.threeStarMaxWrong ? 3 : m <= FISH.twoStarMaxWrong ? 2 : 1,
      score: Math.max(0, FISH.verse.length * FISH.scorePerWord - m * FISH.scorePerWrong),
      durationMs: Math.round(this.elapsed),
      detail: `${m} wrong catch${m === 1 ? '' : 'es'}`,
    });
  }
}

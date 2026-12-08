import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { CanvasFit } from '../shared/canvas-fit';
import { GameLoop } from '../shared/game-loop';
import { vibrate, vibrateError } from '../shared/haptics';
import { PLAY_SIZE, Orientation, orientationOf } from '../shared/play-area';
import { HOSPITAL } from './hospital.config';
import { Block, cameraTarget, periodFor, resolveDrop, starsFor, swingX } from './hospital.engine';

type Phase = 'swing' | 'drop' | 'settle' | 'cross' | 'card' | 'done';

interface Piece extends Block {
  y: number;
  vy: number;
  alpha: number;
  label: string;
}

/**
 * Raise the Hospital (St. Mary): Canvas 2D. A crane swings the next block; tap to
 * drop it. Per-frame values are drawn directly; signals change only on a floor result.
 */
@Component({
  selector: 'app-raise-the-hospital',
  templateUrl: './raise-the-hospital.component.html',
  styleUrl: './raise-the-hospital.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-phase]': 'phase()',
    '[attr.data-floor]': 'floor()',
    '[attr.data-perfect]': 'perfect()',
    '[attr.data-misses]': 'misses()',
    '[attr.data-assist]': 'assist() ? 1 : null',
    '(pointerdown)': 'onDown($event)',
  },
})
export class RaiseTheHospitalComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');

  protected readonly names = HOSPITAL.floors;
  protected readonly endText = HOSPITAL.endText;
  /** Index of the floor being built (0 = foundation, already placed). */
  protected readonly floor = signal(1);
  protected readonly perfect = signal(0);
  protected readonly misses = signal(0);
  protected readonly phase = signal<Phase>('swing');
  protected readonly status = signal('');
  protected readonly cardReady = signal(false);
  protected readonly photoFailed = signal(false);
  protected readonly assist = signal(false);

  private tower: Block[] = [];
  private cur: Block = { cx: 0, w: 0 };
  private dropX = 0;
  private dropT = 0;
  private swingT = 0;
  private settleT = 0;
  private crossT = 0;
  private cardT = 0;
  private flash = 0;
  private cam = 0;
  private missesOnFloor = 0;
  private totalMisses = 0;
  private elapsed = 0;
  private pieces: Piece[] = [];
  private W: number = PLAY_SIZE.portrait.w;
  private H: number = PLAY_SIZE.portrait.h;
  private orient: Orientation = 'portrait';
  private fit!: CanvasFit;
  private layoutTimers: number[] = [];
  private emitted = false;
  private result: MiniGameResult | null = null;
  private readonly reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly loop = new GameLoop((dt) => this.tick(dt));

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      // On the end card, Space/Enter belongs to the focused button.
      if (this.phase() === 'card' || (e.target as HTMLElement | null)?.closest?.('button')) return;
      e.preventDefault();
      this.drop();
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
    this.tower = [{ cx: this.W / 2, w: this.startW }];
    this.cur = { cx: this.W / 2, w: this.startW };
    this.say(`Floor 2 of 8: ${this.names[1]}. Tap to drop.`);
    this.scheduleLayout();
    this.loop.start();
  }

  private get startW(): number {
    return HOSPITAL.startWidth[this.orient];
  }
  private get groundY(): number {
    return this.H - (this.orient === 'portrait' ? 60 : 36);
  }
  private blockTop(i: number): number {
    return this.groundY - (i + 1) * HOSPITAL.blockH;
  }
  private get period(): number {
    return periodFor(this.floor() - 1, this.assist());
  }

  private scheduleLayout(): void {
    this.layoutTimers.forEach(clearTimeout);
    this.layoutTimers = [0, 60, 250].map((ms) => window.setTimeout(() => this.layout(), ms));
  }

  private layout(): void {
    const o = orientationOf(innerWidth, innerHeight);
    if (o !== this.orient) {
      // Rotate: re-centre the tower in the new play width and rescale widths to the new start width.
      const k = HOSPITAL.startWidth[o] / this.startW;
      const dx = PLAY_SIZE[o].w / 2 - this.W / 2;
      this.tower = this.tower.map((b) => ({ cx: b.cx + dx, w: b.w * k }));
      this.cur = { cx: this.cur.cx + dx, w: this.cur.w * k };
      this.pieces.length = 0;
      this.orient = o;
      this.W = PLAY_SIZE[o].w;
      this.H = PLAY_SIZE[o].h;
      this.cam = this.targetCam();
    }
    if (this.fit.fit(this.W, this.H)) this.draw();
  }

  // ---- Input -------------------------------------------------------------------

  protected onDown(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('button')) return;
    this.drop();
  }

  private drop(): void {
    if (this.paused() || this.phase() !== 'swing') return;
    this.dropX = this.swingNow();
    this.cur = { cx: this.dropX, w: this.cur.w };
    this.dropT = 0;
    this.phase.set('drop');
  }

  // ---- Loop --------------------------------------------------------------------

  private swingNow(): number {
    return swingX(this.swingT, this.period, this.cur.w, this.W);
  }

  private targetCam(): number {
    return cameraTarget(this.blockTop(this.tower.length - 1), this.H);
  }

  private tick(dt: number): void {
    if (this.fit.dprChanged()) this.scheduleLayout();
    const ph = this.phase();
    if (ph !== 'card' && ph !== 'done') this.elapsed += dt * 1000;
    this.flash = Math.max(0, this.flash - dt);
    // The camera rises smoothly (frame-rate independent).
    const k = 1 - Math.exp(-HOSPITAL.cameraStiffness * dt);
    this.cam += (this.targetCam() - this.cam) * (this.reduceMotion ? 1 : k);
    this.pieces = this.pieces.filter((p) => {
      if (!this.reduceMotion) {
        p.vy += 900 * dt;
        p.y += p.vy * dt;
      }
      p.alpha -= dt * (this.reduceMotion ? 2.5 : 1.3);
      return p.alpha > 0;
    });

    if (ph === 'swing') this.swingT += dt;
    else if (ph === 'drop') {
      this.dropT += dt * 1000;
      if (this.dropT >= HOSPITAL.dropMs) this.land();
    } else if (ph === 'settle') {
      this.settleT -= dt * 1000;
      if (this.settleT <= 0) this.nextBlock();
    } else if (ph === 'cross') {
      this.crossT += dt * 1000;
      if (this.crossT >= HOSPITAL.crossMs) this.showCard();
    } else if (ph === 'card') {
      this.cardT += dt * 1000;
      if (this.cardT >= HOSPITAL.cardDelayMs && !this.cardReady()) this.cardReady.set(true);
    }
    this.draw();
  }

  private land(): void {
    const below = this.tower[this.tower.length - 1];
    const res = resolveDrop(below, this.cur, this.startW);
    const idx = this.tower.length;
    const y = this.blockTop(idx);
    const label = this.names[this.floor()];
    for (const f of res.fallen) this.pieces.push({ ...f, y, vy: 0, alpha: 1, label: res.kind === 'miss' ? label : '' });

    if (res.kind === 'miss') {
      this.misses.update((n) => n + 1);
      this.totalMisses++;
      this.missesOnFloor++;
      if (this.missesOnFloor >= HOSPITAL.assistMisses && !this.assist()) this.assist.set(true);
      this.audio.play('buzz');
      vibrateError();
      this.say(`Missed. Try the ${label} again.`);
      this.settleT = 350;
      this.cur = { cx: this.cur.cx, w: this.cur.w };
      this.phase.set('settle');
      return;
    }
    this.tower.push(res.block!);
    this.cur = { cx: res.block!.cx, w: res.block!.w };
    if (res.kind === 'perfect') {
      this.perfect.update((n) => n + 1);
      this.flash = 0.5;
      this.audio.play('chime', this.perfect() - 1);
      vibrate(HOSPITAL.hapticMs);
      this.say(`Perfect! ${label} is in place.`);
    } else {
      this.audio.play('thud');
      this.say(`${label} is in place.`);
    }
    this.missesOnFloor = 0;
    this.assist.set(false);
    this.settleT = 260;
    this.phase.set('settle');
  }

  private nextBlock(): void {
    if (this.tower.length >= HOSPITAL.floors.length) {
      this.phase.set('cross');
      this.crossT = 0;
      this.audio.play('chime', 12);
      this.say('The cross is lit. The hospital stands!');
      this.result = {
        completed: true,
        stars: starsFor(this.perfect(), this.totalMisses),
        score: this.perfect() * 100 + this.tower.length * 50 - this.totalMisses * 25,
        durationMs: Math.round(this.elapsed),
        detail: `${this.perfect()} perfect drop${this.perfect() === 1 ? '' : 's'}, ${this.totalMisses} miss${this.totalMisses === 1 ? '' : 'es'}`,
      };
      return;
    }
    this.floor.set(this.tower.length);
    this.swingT = 0;
    this.phase.set('swing');
    this.say(`Floor ${this.floor() + 1} of 8: ${this.names[this.floor()]}. Tap to drop.`);
  }

  private showCard(): void {
    this.phase.set('card');
    this.cardT = 0;
  }

  protected continue(): void {
    if (this.emitted || !this.result || !this.cardReady()) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    this.finished.emit(this.result);
  }

  private say(text: string): void {
    this.status.set(text);
  }

  // ---- Drawing -----------------------------------------------------------------

  private draw(): void {
    const c = this.fit.ctx;
    if (!c) return;
    const { W, H } = this;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#bfe3f2');
    sky.addColorStop(1, '#fbeed0');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    // Clouds drift with the camera for a sense of height.
    c.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 4; i++) {
      const y = ((i * 190 + 40 + this.cam * 0.25) % (H + 80)) - 40;
      const x = (i * 131) % W;
      c.beginPath();
      c.ellipse(x, y, 34, 11, 0, 0, Math.PI * 2);
      c.ellipse(x + 22, y + 4, 24, 9, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.save();
    c.translate(0, this.cam);
    // Ground.
    c.fillStyle = '#7a9e4d';
    c.fillRect(0, this.groundY, W, H * 3);
    c.fillStyle = '#c9a56b';
    c.fillRect(0, this.groundY, W, 6);

    const ph = this.phase();
    this.tower.forEach((b, i) => this.block(c, b, this.blockTop(i), this.names[i], i === this.tower.length - 1 && this.flash > 0 ? this.flash / 0.5 : 0, i === HOSPITAL.floors.length - 1 && (ph === 'cross' || ph === 'card' || ph === 'done')));
    for (const p of this.pieces) {
      c.globalAlpha = Math.max(0, p.alpha);
      this.block(c, p, p.y, p.label, 0, false);
    }
    c.globalAlpha = 1;

    const topY = this.blockTop(this.tower.length - 1);
    if (ph === 'swing' || ph === 'drop') {
      const y = ph === 'swing' ? topY - HOSPITAL.swingGap : topY - HOSPITAL.swingGap + this.dropEase() * (HOSPITAL.swingGap - HOSPITAL.blockH);
      const x = ph === 'swing' ? this.swingNow() : this.dropX;
      if (this.assist()) this.guide(c, this.tower[this.tower.length - 1], topY, y);
      // Crane arm above the swinging block (below the HUD pills).
      const armY = -this.cam + 40;
      c.strokeStyle = '#3a3a3a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x, armY + 14);
      c.lineTo(x, y);
      c.stroke();
      c.fillStyle = '#e0a526';
      c.fillRect(0, armY, W, 14);
      c.strokeStyle = '#8a6a14';
      c.lineWidth = 2;
      c.strokeRect(0, armY, W, 14);
      this.block(c, { cx: x, w: this.cur.w }, y - HOSPITAL.blockH + HOSPITAL.blockH, this.names[this.floor()], 0, false);
    }
    c.restore();
  }

  private dropEase(): number {
    const t = Math.min(1, this.dropT / HOSPITAL.dropMs);
    return t * t;
  }

  /** Where the block should land: a dashed line down the middle of the tower top. */
  private guide(c: CanvasRenderingContext2D, below: Block, topY: number, fromY: number): void {
    c.save();
    c.strokeStyle = 'rgba(107,29,42,0.7)';
    c.lineWidth = 2;
    c.setLineDash([6, 6]);
    c.beginPath();
    c.moveTo(below.cx, fromY - 10);
    c.lineTo(below.cx, topY);
    c.stroke();
    c.restore();
  }

  private block(c: CanvasRenderingContext2D, b: Block, topY: number, label: string, glow: number, cross: boolean): void {
    const h = HOSPITAL.blockH;
    const x = b.cx - b.w / 2;
    c.save();
    if (glow > 0) {
      c.shadowColor = '#ffd84a';
      c.shadowBlur = 22 * glow;
    }
    c.fillStyle = '#f4ead2';
    c.fillRect(x, topY, b.w, h);
    c.restore();
    c.fillStyle = '#6b1d2a';
    c.fillRect(x, topY, b.w, 5);
    c.strokeStyle = '#4a2f1c';
    c.lineWidth = 2;
    c.strokeRect(x, topY, b.w, h);
    // Windows.
    c.fillStyle = '#9ccbe0';
    for (let wx = x + 12; wx < x + b.w - 14; wx += 26) c.fillRect(wx, topY + h - 14, 10, 8);
    if (label && b.w >= 36) {
      c.save();
      c.beginPath();
      c.rect(x + 2, topY, b.w - 4, h);
      c.clip();
      // Shrink to fit; on a very narrow block use the first word only.
      let size = 13;
      c.font = `800 ${size}px Inter, system-ui, sans-serif`;
      const max = b.w - 10;
      while (size > 8 && c.measureText(label).width > max) {
        size--;
        c.font = `800 ${size}px Inter, system-ui, sans-serif`;
      }
      let text = label;
      if (size === 8 && c.measureText(label).width > max && label.includes(' ')) {
        text = label.split(' ')[0];
        size = 11;
        c.font = `800 ${size}px Inter, system-ui, sans-serif`;
        while (size > 8 && c.measureText(text).width > max) {
          size--;
          c.font = `800 ${size}px Inter, system-ui, sans-serif`;
        }
      }
      c.fillStyle = '#2a1f17';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, b.cx, topY + 17);
      c.restore();
    }
    if (cross) this.crossShape(c, b.cx, topY);
  }

  private crossShape(c: CanvasRenderingContext2D, x: number, y: number): void {
    const lit = Math.min(1, this.crossT / 500);
    c.save();
    c.shadowColor = '#ffd84a';
    c.shadowBlur = 24 * lit;
    c.strokeStyle = '#e7c75a';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y - 6);
    c.lineTo(x, y - 40);
    c.moveTo(x - 12, y - 28);
    c.lineTo(x + 12, y - 28);
    c.stroke();
    c.restore();
  }
}

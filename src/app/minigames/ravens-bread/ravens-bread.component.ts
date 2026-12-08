import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { vibrate } from '../shared/haptics';
import { PLAY_SIZE, orientationOf } from '../shared/play-area';
import { mulberry32 } from '../shared/rng';
import { CropComponent } from './crop.component';
import { RAVEN } from './ravens.config';
import { Plot, PlotAction, actionFor, addBread, advancePlot, applyAction, cropFor, emptyPlot, growth, spend, stageFor, starsFor } from './ravens.engine';

interface Flight { id: number; dir: 1 | -1; t: number; dur: number; dropX: number; dropped: boolean }
interface Loaf { id: number; x: number; y: number; landed: boolean; t: number }
type Phase = 'play' | 'celebrate' | 'done';

/** Where a loaf comes to rest, and where the raven flies. Logical px. */
const LAYOUT = {
  portrait: { landY: 252, gridX: 0, gridW: 360 },
  landscape: { landY: 176, gridX: 288, gridW: 352 },
} as const;
const RAVEN_Y = 50;
const LOAF_START_Y = 62;

/**
 * The Raven's Bread (St. Paul Monastery). The plot rules are the pure state
 * machine in ravens.engine.ts. This component runs the clock (dt-based, so
 * pausing freezes everything and active time excludes pauses), the raven and
 * the falling bread. Per-frame motion is written straight to the DOM.
 */
@Component({
  selector: 'app-ravens-bread',
  imports: [CropComponent],
  templateUrl: './ravens-bread.component.html',
  styleUrl: './ravens-bread.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.paused]': 'paused()',
    '[attr.data-phase]': 'phase()',
    '[attr.data-harvests]': 'harvests()',
    '[attr.data-energy]': 'energy()',
    '[attr.data-stage]': 'stage()',
  },
})
export class RavensBreadComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly cells = Array.from({ length: RAVEN.plots }, (_, i) => i);
  protected readonly segs = Array.from({ length: RAVEN.energyMax }, (_, i) => i);
  protected readonly crops = RAVEN.crops;
  protected readonly stageNames = RAVEN.stageNames;
  protected readonly goal = RAVEN.harvestsToWin;
  protected readonly view = signal<{ state: Plot['state']; crop: number; busy: boolean }[]>(
    Array.from({ length: RAVEN.plots }, () => ({ state: 'empty', crop: 0, busy: false })),
  );
  protected readonly energy = signal<number>(RAVEN.energyMax);
  protected readonly harvests = signal(0);
  protected readonly stage = computed(() => stageFor(this.harvests()));
  protected readonly phase = signal<Phase>('play');
  protected readonly flights = signal<Flight[]>([]);
  protected readonly loaves = signal<Loaf[]>([]);
  protected readonly focus = signal(4);
  protected readonly kbd = signal(false);
  protected readonly naming = signal<{ plot: number; text: string } | null>(null);
  protected readonly toast = signal('');
  protected readonly status = computed(() => {
    const s = this.stage();
    if (this.phase() !== 'play') return 'The monastery is complete!';
    if (this.toast()) return this.toast();
    if (this.energy() === 0) return 'Tired: actions take a moment. Catch the raven’s bread!';
    return s > 0 ? `${this.stageNames[s - 1]} built` : 'Plant, water, harvest';
  });
  protected readonly landscape = signal(orientationOf(innerWidth, innerHeight) === 'landscape');

  private plots: Plot[] = Array.from({ length: RAVEN.plots }, emptyPlot);
  private busy: boolean[] = Array(RAVEN.plots).fill(false);
  private plantings = 0;
  private seenCrops = new Set<number>();
  private readonly rand = mulberry32((Math.random() * 2 ** 32) >>> 0);
  private readonly loop = new GameLoop((dt) => this.tick(dt * 1000));
  private tasks: { t: number; fn: () => void }[] = [];
  /** Active play time in ms: advances only while the loop ticks, so pauses never count. */
  protected elapsed = 0;
  private activeAtWin = 0;
  private ravenIn = 0;
  private nextId = 1;
  private emitted = false;
  private winTimerSet = false;

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      const move = (dc: number, dr: number) => {
        const i = this.focus();
        const c = Math.max(0, Math.min(2, (i % 3) + dc));
        const r = Math.max(0, Math.min(2, Math.floor(i / 3) + dr));
        this.focus.set(r * 3 + c);
        this.kbd.set(true);
        e.preventDefault();
      };
      if (k === 'ArrowLeft') move(-1, 0);
      else if (k === 'ArrowRight') move(1, 0);
      else if (k === 'ArrowUp') move(0, -1);
      else if (k === 'ArrowDown') move(0, 1);
      else if ((k === ' ' || k === 'Enter') && !e.repeat) {
        // A focused button already handles its own Enter/Space click.
        if ((e.target as HTMLElement | null)?.closest?.('button')) return;
        this.kbd.set(true);
        this.tapPlot(this.focus());
        e.preventDefault();
      } else if ((k === 'b' || k === 'B') && !e.repeat) this.collectOldest();
    };
    const onResize = () => this.landscape.set(orientationOf(innerWidth, innerHeight) === 'landscape');
    addEventListener('keydown', onKey);
    addEventListener('resize', onResize);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      this.loop.stop();
    });
  }

  ngOnInit(): void {
    this.ravenIn = RAVEN.ravenEveryMs + (this.rand() * 2 - 1) * RAVEN.ravenJitterMs;
    this.loop.start();
  }

  // ---- Input -------------------------------------------------------------------

  protected onPlot(i: number, e: PointerEvent): void {
    e.preventDefault();
    this.focus.set(i);
    this.kbd.set(false);
    this.tapPlot(i);
  }

  /** Enter / Space on a focused button (a real click has detail > 0 and was already handled). */
  protected onPlotClick(i: number, e: MouseEvent): void {
    if (e.detail === 0) {
      this.focus.set(i);
      this.tapPlot(i);
    }
  }

  protected onLoaf(id: number, e: Event): void {
    e.preventDefault();
    e.stopPropagation();
    this.collect(id);
  }

  protected loafClick(id: number, e: MouseEvent): void {
    if (e.detail === 0) this.collect(id);
  }

  // ---- Plots -------------------------------------------------------------------

  private tapPlot(i: number): void {
    if (this.paused() || this.phase() !== 'play' || this.busy[i]) return;
    const action = actionFor(this.plots[i]);
    if (!action) return;
    // Energy never blocks: at 0 the action still happens after a tired delay.
    const cost = spend(this.energy());
    this.energy.set(cost.energy);
    if (cost.delayMs === 0) {
      this.perform(i, action);
    } else {
      this.busy[i] = true;
      this.publish();
      this.after(cost.delayMs, () => {
        this.busy[i] = false;
        this.perform(i, action);
      });
    }
  }

  private perform(i: number, action: PlotAction): void {
    const before = this.plots[i];
    const crop = action === 'plant' ? cropFor(this.plantings++) : before.crop;
    this.plots[i] = applyAction(before, action, crop);
    if (action === 'plant' && !this.seenCrops.has(crop)) {
      // Each crop is labelled the first time it appears.
      this.seenCrops.add(crop);
      this.naming.set({ plot: i, text: RAVEN.crops[crop] });
      this.after(2600, () => this.naming()?.plot === i && this.naming.set(null));
    }
    vibrate(RAVEN.hapticMs);
    if (action === 'harvest') {
      this.audio.play('chime', this.harvests() * 2);
      this.harvests.update((n) => n + 1);
      if (this.harvests() >= RAVEN.harvestsToWin && !this.winTimerSet) this.win();
    } else {
      this.audio.blip(action === 'plant' ? 440 : 600, 0.07);
    }
    this.publish();
  }

  private win(): void {
    this.winTimerSet = true;
    this.activeAtWin = this.elapsed;
    this.phase.set('celebrate');
    this.audio.play('chime', 12);
    this.after(RAVEN.celebrationMs, () => this.finish());
  }

  private publish(): void {
    this.view.set(this.plots.map((p, i) => ({ state: p.state, crop: p.crop, busy: this.busy[i] })));
  }

  // ---- Raven and bread ---------------------------------------------------------

  private launchRaven(assist: boolean): void {
    const o = orientationOf(innerWidth, innerHeight);
    const { gridX, gridW } = LAYOUT[o];
    const dir: 1 | -1 = this.rand() < 0.5 ? 1 : -1;
    const dropX = gridX + 34 + this.rand() * (gridW - 68);
    const dur = assist ? RAVEN.ravenAssistFlightMs : RAVEN.ravenFlightMs;
    this.flights.update((f) => [...f, { id: this.nextId++, dir, t: 0, dur, dropX, dropped: false }]);
  }

  private collect(id: number): void {
    const loaf = this.loaves().find((l) => l.id === id);
    if (!loaf || this.paused()) return;
    this.loaves.update((l) => l.filter((x) => x.id !== id));
    this.energy.update(addBread);
    this.audio.play('chime', 5);
    vibrate(RAVEN.hapticMs);
    this.toast.set('+5 energy');
    this.after(1100, () => this.toast() === '+5 energy' && this.toast.set(''));
  }

  private collectOldest(): void {
    const first = this.loaves()[0];
    if (first) this.collect(first.id);
  }

  // ---- Loop --------------------------------------------------------------------

  private after(ms: number, fn: () => void): void {
    this.tasks.push({ t: ms, fn });
  }

  private tick(ms: number): void {
    this.elapsed += ms;
    const assist = this.elapsed >= RAVEN.assistAfterMs;

    // Delayed (tired) actions and other timers.
    if (this.tasks.length) {
      const due: { t: number; fn: () => void }[] = [];
      this.tasks = this.tasks.filter((k) => {
        k.t -= ms;
        if (k.t > 0) return true;
        due.push(k);
        return false;
      });
      due.sort((a, b) => a.t - b.t).forEach((k) => k.fn());
    }

    // Growth.
    let changed = false;
    const root = this.host.nativeElement;
    for (let i = 0; i < this.plots.length; i++) {
      const p = this.plots[i];
      if (p.state === 'watered' || p.state === 'growing') {
        const next = advancePlot(p, ms, assist);
        if (next.state !== p.state) changed = true;
        this.plots[i] = next;
        root.querySelector<HTMLElement>(`[data-plot="${i}"]`)?.style.setProperty('--g', String(growth(next)));
      }
    }
    if (changed) this.publish();

    if (this.phase() === 'play') {
      // Assist: from 120 s the next raven comes within 3 s, then every 3 s.
      if (assist && this.ravenIn > RAVEN.ravenAssistEveryMs) this.ravenIn = RAVEN.ravenAssistEveryMs;
      this.ravenIn -= ms;
      if (this.ravenIn <= 0) {
        this.launchRaven(assist);
        this.ravenIn = assist ? RAVEN.ravenAssistEveryMs : RAVEN.ravenEveryMs + (this.rand() * 2 - 1) * RAVEN.ravenJitterMs;
      }
    }
    this.moveBirds(ms);
  }

  private moveBirds(ms: number): void {
    const o = orientationOf(innerWidth, innerHeight);
    const W = PLAY_SIZE[o].w;
    const root = this.host.nativeElement;
    let flightsChanged = false;
    const keep: Flight[] = [];
    for (const f of this.flights()) {
      f.t += ms;
      const p = Math.min(1, f.t / f.dur);
      const x = f.dir > 0 ? -40 + (W + 80) * p : W + 40 - (W + 80) * p;
      root.querySelector<HTMLElement>(`[data-flight="${f.id}"]`)?.style.setProperty('transform', `translate(${x}px, ${RAVEN_Y + Math.sin(f.t / 260) * 5}px) scaleX(${f.dir})`);
      if (!f.dropped && ((f.dir > 0 && x >= f.dropX) || (f.dir < 0 && x <= f.dropX))) {
        f.dropped = true;
        this.loaves.update((l) => [...l, { id: this.nextId++, x: f.dropX, y: LOAF_START_Y, landed: false, t: 0 }]);
      }
      if (p < 1) keep.push(f);
      else flightsChanged = true;
    }
    if (flightsChanged) this.flights.set(keep);

    const landY = LAYOUT[o].landY;
    const gone: number[] = [];
    for (const l of this.loaves()) {
      if (!l.landed) {
        l.y = Math.min(landY, l.y + (RAVEN.breadFallPxPerS * ms) / 1000);
        if (l.y >= landY) {
          l.landed = true;
          l.t = 0;
        }
      } else {
        l.t += ms;
        if (l.t >= RAVEN.breadLandedMs) gone.push(l.id);
      }
      const el = root.querySelector<HTMLElement>(`[data-loaf="${l.id}"]`);
      if (el) el.style.transform = `translate(${l.x - 28}px, ${l.y - 28}px)`;
    }
    // A loaf that lands on the grid is collected on its own after 2 s.
    gone.forEach((id) => this.collect(id));
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    const sec = Math.round(this.activeAtWin / 1000);
    this.finished.emit({
      completed: true,
      stars: starsFor(this.activeAtWin),
      score: this.harvests() * RAVEN.scorePerHarvest,
      durationMs: Math.round(this.activeAtWin),
      detail: `${sec} s`,
    });
  }
}

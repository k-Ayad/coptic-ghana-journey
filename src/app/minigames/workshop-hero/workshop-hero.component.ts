import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { vibrate, vibrateError } from '../shared/haptics';
import { mulberry32 } from '../shared/rng';
import { HeroIconComponent } from './icon.component';
import { HERO, TOOLS, WORKSHOPS } from './workshop.config';

type Phase = 'slide' | 'ready' | 'fly' | 'shake' | 'shelf' | 'done';

/**
 * Workshop Hero (St. George): sort 16 tools into 4 workshops. Logic timers run
 * on the dt loop, so pausing freezes them; the slide, fly and shake visuals are
 * CSS and are paused with the `paused` class. Signals change per event only.
 */
@Component({
  selector: 'app-workshop-hero',
  imports: [HeroIconComponent],
  templateUrl: './workshop-hero.component.html',
  styleUrl: './workshop-hero.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.paused]': 'paused()',
    '[attr.data-phase]': 'phase()',
    '[attr.data-placed]': 'placedTotal()',
    '[attr.data-mistakes]': 'mistakes()',
    '[attr.data-streak]': 'streak()',
  },
})
export class WorkshopHeroComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly itemEl = viewChild<ElementRef<HTMLElement>>('item');
  private readonly doorEls = viewChild<ElementRef<HTMLElement>>('doors');

  protected readonly flyMs = HERO.flyMs;
  protected readonly workshops = WORKSHOPS;
  protected readonly tools = TOOLS;
  /** Tool indexes still to place; the head is on the bench. A wrong tap moves the head to the end. */
  protected readonly queue = signal<number[]>([]);
  protected readonly serial = signal(0);
  protected readonly phase = signal<Phase>('slide');
  protected readonly streak = signal(0);
  protected readonly mistakes = signal(0);
  protected readonly placed = signal<number[]>([0, 0, 0, 0]);
  protected readonly hint = signal(-1);
  protected readonly badge = signal<{ door: number; n: number } | null>(null);
  protected readonly slideMs = signal<number>(HERO.slideMs);
  protected readonly flyTo = signal<{ x: number; y: number } | null>(null);

  protected readonly current = computed(() => this.queue()[0] ?? -1);
  protected readonly upNext = computed(() => this.queue().slice(1, 3));
  protected readonly placedTotal = computed(() => this.placed().reduce((a, b) => a + b, 0));
  protected readonly fast = computed(() => this.streak() >= HERO.fastStreak);
  protected readonly ending = computed(() => this.phase() === 'shelf' || this.phase() === 'done');
  protected readonly status = computed(() => {
    if (this.ending()) return 'Four workshops, four finished things!';
    return `${this.placedTotal()} of ${TOOLS.length} placed`;
  });

  private readonly rand = mulberry32((Math.random() * 2 ** 32) >>> 0);
  private readonly loop = new GameLoop((dt) => this.tick(dt * 1000));
  private tasks: { t: number; fn: () => void }[] = [];
  private elapsed = 0;
  private emitted = false;

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const door = HERO.keys[e.key.toLowerCase()];
      if (door !== undefined) this.choose(door);
    };
    addEventListener('keydown', onKey);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      this.loop.stop();
    });
  }

  ngOnInit(): void {
    const order = TOOLS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.queue.set(order);
    this.spawn();
    this.loop.start();
  }

  // ---- Input -----------------------------------------------------------------

  protected onPointer(door: number, e: PointerEvent): void {
    e.preventDefault();
    this.choose(door);
  }

  /** Enter / Space on a focused door (a real click has detail > 0 and was already handled). */
  protected onClick(door: number, e: MouseEvent): void {
    if (e.detail === 0) this.choose(door);
  }

  private choose(door: number): void {
    const ph = this.phase();
    if (this.paused() || (ph !== 'slide' && ph !== 'ready')) return;
    const tool = TOOLS[this.current()];
    if (tool.shop === door) this.correct(door);
    else this.wrong(tool.shop);
  }

  private correct(door: number): void {
    this.phase.set('fly');
    this.streak.update((n) => n + 1);
    this.flyTo.set(this.offsetToDoor(door));
    this.audio.play('chime', Math.min(this.streak() - 1, 7) * 2);
    vibrate(HERO.hapticMs);
    this.badge.set({ door, n: this.serial() });
    this.after(HERO.badgeMs, () => this.badge()?.n === this.serial() && this.badge.set(null));
    this.after(HERO.flyMs, () => {
      this.placed.update((p) => p.map((v, i) => (i === door ? v + 1 : v)));
      this.queue.update((q) => q.slice(1));
      this.flyTo.set(null);
      if (this.queue().length === 0) {
        this.phase.set('shelf');
        this.hint.set(-1);
        this.audio.play('chime', 12);
        this.after(HERO.shelfMs, () => this.finish());
      } else {
        this.spawn();
      }
    });
  }

  private wrong(rightDoor: number): void {
    this.phase.set('shake');
    this.streak.set(0);
    this.mistakes.update((n) => n + 1);
    this.audio.play('buzz');
    vibrateError();
    // Assist: after 60 s the right door glows for a second.
    if (this.elapsed >= HERO.assistAfterMs) {
      this.hint.set(rightDoor);
      this.after(HERO.assistHintMs, () => this.hint.set(-1));
    }
    this.after(HERO.shakeMs, () => {
      this.queue.update((q) => [...q.slice(1), q[0]]);
      this.spawn();
    });
  }

  /** Bring the next tool onto the bench (500 ms, or 300 ms on a streak of 5+). */
  private spawn(): void {
    const ms = this.streak() >= HERO.fastStreak ? HERO.fastSlideMs : HERO.slideMs;
    this.slideMs.set(ms);
    this.serial.update((n) => n + 1);
    this.phase.set('slide');
    this.after(ms, () => this.phase() === 'slide' && this.phase.set('ready'));
  }

  /** Screen-space offset from the bench item to a door, in logical (unscaled) px. */
  private offsetToDoor(door: number): { x: number; y: number } {
    const item = this.itemEl()?.nativeElement;
    const grid = this.doorEls()?.nativeElement;
    const el = grid?.children[door] as HTMLElement | undefined;
    if (!item || !el) return { x: 0, y: 0 };
    const a = item.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const scale = item.offsetWidth ? a.width / item.offsetWidth : 1;
    return { x: (b.left + b.width / 2 - (a.left + a.width / 2)) / scale, y: (b.top + b.height / 2 - (a.top + a.height / 2)) / scale };
  }

  // ---- Loop ------------------------------------------------------------------

  private after(ms: number, fn: () => void): void {
    this.tasks.push({ t: ms, fn });
  }

  private tick(ms: number): void {
    this.elapsed += ms;
    if (this.tasks.length === 0) return;
    const due: (() => void)[] = [];
    this.tasks = this.tasks.filter((k) => {
      k.t -= ms;
      if (k.t > 0) return true;
      due.push(k.fn);
      return false;
    });
    due.forEach((fn) => fn());
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    const m = this.mistakes();
    this.finished.emit({
      completed: true,
      stars: m <= HERO.threeStarMaxMistakes ? 3 : m <= HERO.twoStarMaxMistakes ? 2 : 1,
      score: Math.max(0, TOOLS.length * HERO.scorePerItem - m * HERO.scorePerMistake),
      durationMs: Math.round(this.elapsed),
      detail: `${m} mistake${m === 1 ? '' : 's'}`,
    });
  }
}

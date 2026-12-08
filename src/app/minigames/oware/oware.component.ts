import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { vibrate } from '../shared/haptics';
import { mulberry32 } from '../shared/rng';
import { MAX_MOVES_EACH, OwareState, applyMove, chooseAiMove, endReason, finalScores, newGame, sideOf, starsFor } from './oware.engine';
import { OWARE_UI } from './oware.config';

type Turn = 'you' | 'think' | 'sow' | 'over';

interface Flight { pit: number; n: number; x: number; y: number; dx: number; dy: number }

/**
 * Oware at Break Time (St. Philopater). The rules are pure functions in
 * oware.engine.ts; this component only plays them out: it animates the sowing
 * from the engine's `path`, slides captures to the store, and runs the
 * classmate's turn. Timers are dt-based, so pausing freezes the animation.
 */
@Component({
  selector: 'app-oware',
  templateUrl: './oware.component.html',
  styleUrl: './oware.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.paused]': 'paused()',
    '[attr.data-turn]': 'turn()',
    '[attr.data-board]': 'shown().join(",")',
    '[attr.data-stores]': 'stores().join(",")',
    '[attr.data-moves]': 'moves().join(",")',
  },
})
export class OwareComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly boardEl = viewChild<ElementRef<HTMLElement>>('board');

  /** Display order, left → right: the classmate's row runs 7 → 4, yours 0 → 3. */
  protected readonly topRow = [7, 6, 5, 4];
  protected readonly bottomRow = [0, 1, 2, 3];
  protected readonly maxMoves = MAX_MOVES_EACH;
  protected readonly line = OWARE_UI.classmateLine;

  protected readonly shown = signal<number[]>(newGame().pits);
  protected readonly stores = signal<[number, number]>([0, 0]);
  protected readonly moves = signal<[number, number]>([0, 0]);
  protected readonly turn = signal<Turn>('you');
  protected readonly active = signal(-1);
  protected readonly shake = signal(-1);
  protected readonly flights = signal<Flight[]>([]);
  protected readonly end = signal<{ you: number; them: number; stage: 1 | 2 } | null>(null);
  protected readonly note = signal('');
  protected readonly label = computed(() => {
    switch (this.turn()) {
      case 'you': return 'Your turn: tap one of your pits';
      case 'think': return 'Your classmate is thinking…';
      case 'sow': return this.note() || 'Sowing…';
      default: return 'Game over';
    }
  });
  protected readonly range = (n: number) => Array.from({ length: Math.min(n, 12) }, (_, i) => i);

  private state: OwareState = newGame();
  private readonly rand = mulberry32((Math.random() * 2 ** 32) >>> 0);
  private readonly loop = new GameLoop((dt) => this.tick(dt * 1000));
  private tasks: { t: number; fn: () => void }[] = [];
  private elapsed = 0;
  private emitted = false;
  private readonly reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const pit = OWARE_UI.keys[e.key];
      if (pit !== undefined) this.tap(pit);
    };
    addEventListener('keydown', onKey);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      this.loop.stop();
    });
  }

  ngOnInit(): void {
    this.loop.start();
  }

  // ---- Input -------------------------------------------------------------------

  protected onPointer(pit: number, e: PointerEvent): void {
    e.preventDefault();
    this.tap(pit);
  }

  /** Enter / Space on a focused pit (a real click has detail > 0 and was already handled). */
  protected onClick(pit: number, e: MouseEvent): void {
    if (e.detail === 0) this.tap(pit);
  }

  private tap(pit: number): void {
    if (this.paused() || this.turn() !== 'you') return;
    // Gentle shake, no penalty: an empty pit or one of the classmate's.
    if (sideOf(pit) !== 0 || this.state.pits[pit] === 0) {
      this.shake.set(pit);
      this.after(OWARE_UI.shakeMs, () => this.shake() === pit && this.shake.set(-1));
      return;
    }
    vibrate(OWARE_UI.hapticMs);
    this.play(pit);
  }

  // ---- Playing a move ----------------------------------------------------------

  private play(pit: number): void {
    const mover = this.state.turn;
    const result = applyMove(this.state, pit);
    this.turn.set('sow');
    this.note.set('');
    const display = this.shown().slice();
    display[pit] = 0;
    this.shown.set(display.slice());

    // Sow: one seed per step, 160 ms each (all at once under reduced motion).
    const step = this.reduceMotion ? 0 : OWARE_UI.stepMs;
    result.path.forEach((p, i) => {
      this.after(step * (i + 1), () => {
        display[p]++;
        this.shown.set(display.slice());
        this.active.set(p);
        this.audio.blip(520 + i * 40, 0.06);
      });
    });
    let t = step * result.path.length;

    if (result.captured.length > 0) {
      this.after(t + (this.reduceMotion ? 0 : OWARE_UI.captureDelayMs), () => this.slideCaptures(result.captured, display, mover));
      t += (this.reduceMotion ? 0 : OWARE_UI.captureDelayMs + OWARE_UI.captureSlideMs);
    } else if (result.grandSlam) {
      this.after(t, () => this.note.set(mover === 0 ? 'Grand slam: you take nothing this turn' : 'Grand slam: your classmate takes nothing'));
      t += this.reduceMotion ? 0 : 500;
    }
    this.after(t + 1, () => {
      this.state = result.state;
      this.shown.set(result.state.pits.slice());
      this.stores.set([result.state.stores[0], result.state.stores[1]]);
      this.moves.set([result.state.moves[0], result.state.moves[1]]);
      this.active.set(-1);
      this.afterMove();
    });
  }

  /** Captured pits empty into the mover's store; seeds fly there unless motion is reduced. */
  private slideCaptures(captured: number[], display: number[], mover: 0 | 1): void {
    const storeEl = this.host.nativeElement.querySelector<HTMLElement>(mover === 0 ? '.side.you .store' : '.side.them .store');
    const board = this.boardEl()?.nativeElement;
    const target = storeEl?.getBoundingClientRect();
    const origin = board?.getBoundingClientRect();
    const scale = board && board.offsetWidth ? board.getBoundingClientRect().width / board.offsetWidth : 1;
    const flights: Flight[] = [];
    for (const p of captured) {
      const el = board?.querySelector<HTMLElement>(`[data-pit="${p}"]`);
      const r = el?.getBoundingClientRect();
      if (!this.reduceMotion && r && target && origin) {
        flights.push({ pit: p, n: display[p], x: (r.left + r.width / 2 - origin.left) / scale, y: (r.top + r.height / 2 - origin.top) / scale, dx: (target.left + target.width / 2 - (r.left + r.width / 2)) / scale, dy: (target.top + target.height / 2 - (r.top + r.height / 2)) / scale });
      }
      display[p] = 0;
    }
    this.shown.set(display.slice());
    this.audio.play('chime', captured.length * 2);
    vibrate(OWARE_UI.hapticMs);
    if (flights.length) {
      this.flights.set(flights);
      this.after(OWARE_UI.captureSlideMs, () => this.flights.set([]));
    }
  }

  private afterMove(): void {
    const why = endReason(this.state);
    if (why) {
      this.conclude();
      return;
    }
    if (this.state.turn === 0) {
      this.turn.set('you');
      return;
    }
    this.turn.set('think');
    this.after(OWARE_UI.aiThinkMs, () => {
      this.play(chooseAiMove(this.state, this.rand));
    });
  }

  // ---- End ---------------------------------------------------------------------

  private conclude(): void {
    this.turn.set('over');
    const [you, them] = finalScores(this.state);
    // Show the final tally: seeds left on the board count for the side they sit on.
    this.stores.set([you, them]);
    this.shown.set(Array(8).fill(0));
    this.end.set({ you, them, stage: 1 });
    this.audio.play('chime', you >= them ? 12 : 5);
    this.after(OWARE_UI.resultMs, () => this.end.update((e) => e && { ...e, stage: 2 }));
    this.after(OWARE_UI.resultMs + OWARE_UI.lineMs, () => this.finish(you, them));
  }

  private finish(you: number, them: number): void {
    if (this.emitted) return;
    this.emitted = true;
    this.loop.stop();
    this.finished.emit({
      completed: true,
      stars: starsFor(you, them),
      score: you * 10,
      durationMs: Math.round(this.elapsed),
      detail: you > them ? `Won ${you}–${them}` : you === them ? `Draw ${you}–${them}` : `Lost ${you}–${them}`,
    });
  }

  // ---- Loop --------------------------------------------------------------------

  private after(ms: number, fn: () => void): void {
    this.tasks.push({ t: ms, fn });
  }

  private tick(ms: number): void {
    this.elapsed += ms;
    if (this.tasks.length === 0) return;
    const due: { t: number; fn: () => void }[] = [];
    this.tasks = this.tasks.filter((k) => {
      k.t -= ms;
      if (k.t > 0) return true;
      due.push(k);
      return false;
    });
    // Run in the order they were due, so a chain of 160 ms steps stays in sequence.
    due.sort((a, b) => a.t - b.t).forEach((k) => k.fn());
  }

  protected canTap(pit: number): boolean {
    return this.turn() === 'you' && sideOf(pit) === 0 && this.shown()[pit] > 0;
  }
}

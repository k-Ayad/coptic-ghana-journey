import {
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  DestroyRef,
  ElementRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { AudioService } from '../../core/services/audio.service';
import { DialogService } from '../../core/services/dialog.service';
import { GameService } from '../../core/services/game.service';
import { AwardResult } from '../../core/models/save.model';
import { SaveService } from '../../core/services/save.service';
import { SheetFocusDirective } from '../../ui/shared/sheet-focus.directive';
import { StampAction, StampScreenComponent } from '../../ui/stamp-screen/stamp-screen.component';
import { MINIGAME_REGISTRY } from '../minigame-registry';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { fitScale, orientationOf } from '../shared/play-area';

type State = 'intro' | 'loading' | 'playing' | 'paused' | 'result' | 'unavailable' | 'error';

const mmss = (totalSeconds: number): string =>
  `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;

/**
 * Runs one mini-game: intro → playing ⇄ paused → stamp screen.
 * A full-screen overlay above the map. The host owns everything around the
 * game (top bar, timer, pause, stamp); the game owns only its play state and
 * reports one result through `finished`.
 */
@Component({
  selector: 'app-minigame-host',
  imports: [SheetFocusDirective, StampScreenComponent],
  templateUrl: './minigame-host.component.html',
  styleUrl: './minigame-host.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MinigameHostComponent {
  protected readonly game = inject(GameService);
  protected readonly audio = inject(AudioService);
  private readonly save = inject(SaveService);
  private readonly dialog = inject(DialogService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly church = this.game.gamesChurch;
  protected readonly state = signal<State>('intro');
  protected readonly landscape = signal(orientationOf(innerWidth, innerHeight) === 'landscape');
  protected readonly outcome = signal<{ result: MiniGameResult; award: AwardResult } | null>(null);

  protected readonly available = computed(() => {
    const c = this.church();
    return !!c && !!MINIGAME_REGISTRY[c.game.id];
  });
  protected readonly best = computed(() => {
    const c = this.church();
    return c ? this.save.data().stamps[c.id]?.bestStars ?? 0 : 0;
  });
  protected readonly bestText = computed(() => '★'.repeat(this.best()) + '☆'.repeat(3 - this.best()));

  private readonly slot = viewChild('slot', { read: ViewContainerRef });
  private readonly fit = viewChild<ElementRef<HTMLElement>>('fit');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly pill = viewChild<ElementRef<HTMLElement>>('pill');
  private readonly stampScreen = viewChild(StampScreenComponent);

  private ref: ComponentRef<MiniGame> | null = null;
  private resizeObserver?: ResizeObserver;
  private elapsed = 0;
  private lastSecond = -1;
  /** A game that emits `finished` twice (a bug) only counts once. */
  private finishedOnce = false;
  /** Blocks double taps on Start / Restart while something is in flight. */
  private busy = false;
  /** Bumped when the host resets, so a slow chunk load for an old run is dropped. */
  private run = 0;

  private readonly timer = new GameLoop((dt) => this.tickTimer(dt));

  constructor() {
    // A different church (or none) → a fresh intro and no leftover game.
    effect(() => {
      const c = this.church();
      untracked(() => this.reset(!!c));
    });

    // Pause freezes the game and the timer together.
    effect(() => {
      const s = this.state();
      untracked(() => {
        this.ref?.setInput('paused', s === 'paused');
        this.timer.setPaused(s !== 'playing');
      });
    });

    // Keep the play area scaled to the free space.
    effect(() => {
      const el = this.fit();
      untracked(() => {
        this.resizeObserver?.disconnect();
        if (el) {
          this.resizeObserver = new ResizeObserver(() => this.applyScale());
          this.resizeObserver.observe(el.nativeElement);
        }
      });
    });

    // Esc and the Back button come through GameService.
    this.game.registerHostBack(() => this.back());

    const autoPause = () => this.pause();
    const onHidden = () => document.visibilityState === 'hidden' && autoPause();
    const onResize = () => {
      this.landscape.set(orientationOf(innerWidth, innerHeight) === 'landscape');
      this.applyScale();
    };
    addEventListener('blur', autoPause);
    addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onHidden);
    this.destroyRef.onDestroy(() => {
      removeEventListener('blur', autoPause);
      removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onHidden);
      this.resizeObserver?.disconnect();
      this.timer.stop();
      this.game.registerHostBack(null);
    });
  }

  // ---- Flow ------------------------------------------------------------------

  protected async start(): Promise<void> {
    const c = this.church();
    if (!c || this.busy) return;
    const loader = MINIGAME_REGISTRY[c.game.id];
    if (!loader) return;
    this.busy = true;
    const run = this.run;
    this.audio.unlock();
    this.state.set('loading');
    try {
      const component = await loader();
      if (run !== this.run) return; // closed or restarted while loading
      for (let i = 0; i < 30 && !this.slot(); i++) await new Promise((r) => requestAnimationFrame(r));
      const slot = this.slot();
      if (!slot) throw new Error('no slot');
      this.ref = slot.createComponent(component);
      this.ref.setInput('church', c);
      this.ref.setInput('paused', false);
      this.ref.instance.finished.subscribe((r) => this.onFinished(r));
      this.elapsed = 0;
      this.lastSecond = -1;
      this.finishedOnce = false;
      this.state.set('playing');
      this.timer.start();
      this.applyScale();
    } catch {
      if (run === this.run) this.state.set('error');
    } finally {
      if (run === this.run) this.busy = false;
    }
  }

  protected pause(): void {
    if (this.state() === 'playing') this.state.set('paused');
  }

  protected resume(): void {
    if (this.state() === 'paused') this.state.set('playing');
  }

  protected async restart(): Promise<void> {
    if (this.busy) return;
    this.destroyGame();
    this.run++;
    this.state.set('intro');
    await this.start();
  }

  protected async leave(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Leave the game?',
      message: 'This round won’t be saved.',
      confirmText: 'Leave',
      cancelText: 'Keep playing',
    });
    if (ok) this.game.closeGames();
  }

  protected close(): void {
    this.game.closeGames();
  }

  /** Esc / Back: pause first, then the leave confirm; the stamp screen acts like its primary button. */
  private back(): void {
    switch (this.state()) {
      case 'playing': this.pause(); break;
      case 'paused': void this.leave(); break;
      case 'result': this.stampScreen()?.triggerPrimary(); break;
      default: this.game.closeGames(); // intro, loading, unavailable, error
    }
  }

  private onFinished(r: MiniGameResult): void {
    const c = this.church();
    if (!c || this.finishedOnce) return;
    this.finishedOnce = true;
    this.timer.stop();
    queueMicrotask(() => this.destroyGame());
    if (!r.completed) {
      this.game.closeGames();
      return;
    }
    // Only the host awards the stamp (and persists it immediately).
    const award = this.save.awardStamp(c.id, r.stars);
    this.outcome.set({ result: r, award });
    this.state.set('result');
  }

  protected onStampAction(action: StampAction): void {
    const c = this.church();
    if (!c) return;
    const next = this.game.nextChurch(c.id);
    if (action === 'next' && next) this.game.setDestination(next.id); // closes back to the map
    else {
      this.game.closeGames();
      if (action === 'ending') this.game.showToast('The ending arrives in a later phase');
    }
    // A milestone unlocked by this stamp shows after the stamp screen closes.
    this.game.presentMilestones();
  }

  /** "Play again": restart the same game from its intro. */
  protected onPlayAgain(): void {
    this.outcome.set(null);
    this.run++;
    this.busy = false;
    this.state.set('intro');
  }

  // ---- Helpers ---------------------------------------------------------------

  private reset(open: boolean): void {
    this.run++;
    this.destroyGame();
    this.timer.stop();
    this.outcome.set(null);
    this.busy = false;
    this.finishedOnce = false;
    this.state.set('intro');
    void open;
  }

  private destroyGame(): void {
    this.ref?.destroy();
    this.ref = null;
  }

  /** Top-bar timer: counts up, written straight to the DOM once per second. */
  private tickTimer(dt: number): void {
    this.elapsed += dt;
    const sec = Math.floor(this.elapsed);
    if (sec === this.lastSecond) return;
    this.lastSecond = sec;
    const el = this.pill()?.nativeElement;
    if (el) el.textContent = mmss(sec);
  }

  /** Scale the logical play area (360x640 / 640x360) to fit, centred. */
  private applyScale(): void {
    const fit = this.fit()?.nativeElement;
    const stage = this.stage()?.nativeElement;
    if (!fit || !stage) return;
    const o = this.landscape() ? 'landscape' : 'portrait';
    stage.style.setProperty('--s', fitScale(fit.clientWidth, fit.clientHeight, o).toFixed(4));
  }
}

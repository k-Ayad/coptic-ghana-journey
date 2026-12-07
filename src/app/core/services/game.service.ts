import { Injectable, computed, inject, signal } from '@angular/core';
import { GAME_CONFIG } from '../config/game.config';
import { CHURCHES } from '../data/churches.data';
import { Point, project } from '../geo/projection';
import { Church } from '../models/church.model';
import { DialogService } from './dialog.service';
import { InputService } from './input.service';
import { SaveService } from './save.service';

export type Screen = 'menu' | 'playing';

/**
 * Session state + game actions. UI reads signals from here; the render loop
 * (WorldComponent) owns per-frame state and only writes signals on change.
 */
@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly save = inject(SaveService);
  private readonly dialog = inject(DialogService);
  private readonly input = inject(InputService);

  readonly churches: readonly Church[] = CHURCHES;
  readonly startPoint: Point = project(GAME_CONFIG.start.position);

  /** Player position in world px — mutated by the render loop, never a signal. */
  readonly player: Point;
  /** Bumped when the player is moved instantly (reset, return to start). */
  readonly teleportTick = signal(0);

  readonly screen = signal<Screen>('menu');
  readonly nearbyChurchId = signal<string | null>(null);
  readonly openChurchId = signal<string | null>(null);
  readonly pauseOpen = signal(false);
  readonly overview = signal(false);
  readonly hasMoved = signal(false);
  readonly toast = signal<{ id: number; text: string } | null>(null);

  readonly nearbyChurch = computed(() => this.findChurch(this.nearbyChurchId()));
  readonly openChurch = computed(() => this.findChurch(this.openChurchId()));

  readonly progress = computed(() => {
    const visited = this.save.visited();
    const done = this.churches.filter((c) => visited.has(c.id)).length;
    const total = this.churches.length;
    return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
  });

  /** Anything on top of the map stops the player from walking. */
  readonly movementLocked = computed(
    () =>
      this.screen() !== 'playing' ||
      this.openChurchId() !== null ||
      this.pauseOpen() ||
      this.overview() ||
      this.dialog.current() !== null
  );

  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    const saved = this.save.data().player;
    this.player = saved ? { ...saved } : { ...this.startPoint };

    this.input.actions$.subscribe((action) =>
      action === 'interact' ? this.interact() : this.back()
    );
  }

  isVisited(churchId: string): boolean {
    return this.save.visited().has(churchId);
  }

  // ---- Screens -------------------------------------------------------------

  startJourney(): void {
    const isNew = !this.save.hasProgress();
    this.screen.set('playing');
    if (isNew) this.showToast(`Akwaaba! You have landed at ${GAME_CONFIG.start.label}.`);
  }

  async newJourney(): Promise<void> {
    if (await this.confirmReset()) {
      this.applyReset();
      this.startJourney();
    }
  }

  goToMenu(): void {
    this.closeAll();
    this.screen.set('menu');
  }

  // ---- Churches ------------------------------------------------------------

  openChurchPanel(churchId: string): void {
    this.input.clear();
    this.openChurchId.set(churchId);
    if (this.save.markVisited(churchId)) {
      const { done, total } = this.progress();
      this.showToast(`New church visited · ${done} of ${total}`);
    }
  }

  closeChurchPanel(): void {
    this.openChurchId.set(null);
  }

  // ---- Pause menu & map ----------------------------------------------------

  openPause(): void {
    this.input.clear();
    this.pauseOpen.set(true);
  }

  closePause(): void {
    this.pauseOpen.set(false);
  }

  toggleOverview(): void {
    this.input.clear();
    this.overview.update((v) => !v);
  }

  returnToStart(): void {
    this.closeAll();
    this.teleport(this.startPoint);
    this.showToast(`Back at ${GAME_CONFIG.start.label}`);
  }

  async resetProgress(): Promise<void> {
    if (!(await this.confirmReset())) return;
    this.applyReset();
    this.showToast('Progress reset — a fresh journey begins');
  }

  // ---- Helpers -------------------------------------------------------------

  showToast(text: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ id: Date.now(), text });
    this.toastTimer = setTimeout(() => this.toast.set(null), 2800);
  }

  private confirmReset(): Promise<boolean> {
    return this.dialog.confirm({
      title: 'Reset progress?',
      message: 'Your visited churches and position will be erased. This cannot be undone.',
      confirmText: 'Reset',
      cancelText: 'Keep progress',
      tone: 'danger',
    });
  }

  private applyReset(): void {
    this.save.reset();
    this.closeAll();
    this.nearbyChurchId.set(null);
    this.hasMoved.set(false);
    this.teleport(this.startPoint);
  }

  private teleport(p: Point): void {
    this.player.x = p.x;
    this.player.y = p.y;
    this.teleportTick.update((n) => n + 1);
  }

  private closeAll(): void {
    this.openChurchId.set(null);
    this.pauseOpen.set(false);
    this.overview.set(false);
    this.input.clear();
  }

  private interact(): void {
    const near = this.nearbyChurchId();
    if (near && !this.movementLocked()) this.openChurchPanel(near);
  }

  private back(): void {
    if (this.dialog.current()) this.dialog.close(false);
    else if (this.openChurchId()) this.closeChurchPanel();
    else if (this.pauseOpen()) this.closePause();
    else if (this.overview()) this.overview.set(false);
    else if (this.screen() === 'playing') this.openPause();
  }

  private findChurch(id: string | null): Church | null {
    return id ? this.churches.find((c) => c.id === id) ?? null : null;
  }
}

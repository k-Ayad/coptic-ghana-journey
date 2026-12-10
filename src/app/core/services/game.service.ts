import { Injectable, computed, effect, inject, isDevMode, signal, untracked } from '@angular/core';
import { GAME_CONFIG } from '../config/game.config';
import { CHURCHES } from '../data/churches.data';
import { CocoaPod } from '../data/cocoa-pods.data';
import { GHANA_FACTS } from '../data/ghana-facts.data';
import { Milestone, MILESTONES, MilestoneRewardKind } from '../data/milestones.data';
import { churchAnchor } from '../geo/church-anchor';
import { findWalkable } from '../geo/spiral';
import { Point, project } from '../geo/projection';
import { Church, ChurchVideo } from '../models/church.model';
import { videoOf } from '../models/church-video';
import { nextChurch } from '../models/church-progress';
import { AudioService } from './audio.service';
import { DialogService } from './dialog.service';
import { InputService } from './input.service';
import { SaveService } from './save.service';

export type Screen = 'menu' | 'playing';

/** Everything that can sit on top of the map, topmost first (spec §10.4). */
type LayerId =
  | 'dialog'
  | 'video'
  | 'milestone'
  | 'factCard'
  | 'games'
  | 'passportDetail'
  | 'passport'
  | 'legend'
  | 'churchPanel'
  | 'arrival'
  | 'popover'
  | 'overview'
  | 'pause';

/** Fast travel in progress (spec §9.5). */
export interface TravelState {
  churchId: string;
}

export interface ToastState {
  id: number;
  text: string;
  /** Tapping the toast opens this "Did you know?" fact card (cocoa pods, spec §9.4). */
  factId?: string;
}

export interface OverviewPopover {
  churchId: string;
  /** Screen position of the tap (CSS px). */
  x: number;
  y: number;
}

/**
 * Session state + game actions. UI reads signals from here; the render loop
 * (WorldComponent) owns per-frame state and only writes signals on change.
 */
@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly save = inject(SaveService);
  private readonly dialog = inject(DialogService);
  private readonly input = inject(InputService);
  private readonly audio = inject(AudioService);

  readonly churches: readonly Church[] = CHURCHES;
  readonly startPoint: Point = project(GAME_CONFIG.start.position);

  /** Player position in world px — mutated by the render loop, never a signal. */
  readonly player: Point;
  /** Bumped when the player is moved instantly (reset, return to start). */
  readonly teleportTick = signal(0);

  readonly screen = signal<Screen>('menu');
  readonly nearbyChurchId = signal<string | null>(null);
  readonly openChurchId = signal<string | null>(null);
  readonly arrivalChurchId = signal<string | null>(null);
  readonly pauseOpen = signal(false);
  readonly overview = signal(false);
  /** Overview framed on the player AND the destination (guide-arrow tap). */
  readonly overviewFocusDest = signal(false);
  readonly overviewPopover = signal<OverviewPopover | null>(null);
  readonly passportOpen = signal(false);
  readonly passportDetailId = signal<string | null>(null);
  /** Temporary "Games arrive in Phase 3" sheet; becomes the mini-game host. */
  readonly gamesSheetChurchId = signal<string | null>(null);
  /** Unlock modals waiting to be shown (spec §8.1); the first one is on screen. */
  readonly milestoneQueue = signal<Milestone[]>([]);
  readonly hasMoved = signal(false);
  readonly toast = signal<ToastState | null>(null);
  readonly legendOpen = signal(false);
  readonly factCardId = signal<string | null>(null);
  /** Church whose video viewer is open (the video is read through videoFor()). */
  readonly videoChurchId = signal<string | null>(null);
  /** Fast travel in progress: movement is locked and the companion is hidden. */
  readonly travel = signal<TravelState | null>(null);
  /** The ending is showing (Phase 8 sets this): the companion hides. */
  readonly endingActive = signal(false);

  /** Which milestone rewards are unlocked (by stamp count) — drives legend, badges, travel, companion. */
  readonly rewards = computed(() => new Set<MilestoneRewardKind>(this.save.unlockedMilestones().map((m) => m.reward)));
  /** The companion shows when unlocked and nothing hides it: games, ending, fast travel. */
  readonly companionVisible = computed(
    () =>
      this.screen() === 'playing' &&
      this.rewards().has('companion') &&
      this.gamesSheetChurchId() === null &&
      !this.endingActive() &&
      this.travel() === null
  );
  readonly factCard = computed(() => GHANA_FACTS.find((f) => f.id === this.factCardId()) ?? null);

  readonly nearbyChurch = computed(() => this.findChurch(this.nearbyChurchId()));
  readonly openChurch = computed(() => this.findChurch(this.openChurchId()));
  readonly arrivalChurch = computed(() => this.findChurch(this.arrivalChurchId()));
  readonly videoChurch = computed(() => this.findChurch(this.videoChurchId()));
  readonly gamesChurch = computed(() => this.findChurch(this.gamesSheetChurchId()));
  readonly destinationId = computed(() => this.save.data().destination);

  readonly progress = computed(() => {
    // Progress counts STAMPS (earned by finishing a mini-game), not visits.
    const done = this.save.stampCount();
    const total = this.churches.length;
    return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
  });

  /** Open overlays, topmost first. Drives Esc / back and the arrival queue. */
  private readonly layers = computed<LayerId[]>(() => {
    const l: LayerId[] = [];
    if (this.dialog.current() !== null) l.push('dialog');
    if (this.videoChurchId() !== null) l.push('video');
    if (this.milestoneQueue().length > 0) l.push('milestone');
    if (this.factCardId() !== null) l.push('factCard');
    if (this.gamesSheetChurchId() !== null) l.push('games');
    if (this.passportDetailId() !== null) l.push('passportDetail');
    if (this.passportOpen()) l.push('passport');
    if (this.legendOpen()) l.push('legend');
    if (this.openChurchId() !== null) l.push('churchPanel');
    if (this.arrivalChurchId() !== null) l.push('arrival');
    if (this.overviewPopover() !== null) l.push('popover');
    if (this.overview()) l.push('overview');
    if (this.pauseOpen()) l.push('pause');
    return l;
  });

  /** Anything on top of the map stops the player from walking. */
  readonly movementLocked = computed(() => this.screen() !== 'playing' || this.layers().length > 0 || this.travel() !== null);

  private toastTimer?: ReturnType<typeof setTimeout>;
  /** History entries we pushed for open layers, and popstates we caused ourselves. */
  private pushed = 0;
  private suppressPop = 0;
  private hostBack: (() => void) | null = null;

  constructor() {
    const saved = this.save.data().player;
    this.player = saved ? { ...saved } : { ...this.startPoint };

    this.input.actions$.subscribe((action) =>
      action === 'interact' ? this.interact() : this.back()
    );

    // Arrival queue: the card opens the first time the player is in range of a
    // church, but only when nothing else is open. Because this effect reads both
    // the nearby church and the open layers, a card that was blocked simply opens
    // when the blocker closes — if the player is still in range.
    effect(() => {
      const id = this.nearbyChurchId();
      const blocked = this.movementLocked();
      if (!id || blocked) return;
      untracked(() => {
        if (!this.save.data().arrivalSeen.includes(id)) this.openArrival(id);
      });
    });

    // Reaching the destination clears the guide arrow.
    effect(() => {
      const id = this.nearbyChurchId();
      const dest = this.save.data().destination;
      if (id && id === dest) untracked(() => this.save.setDestination(null));
    });

    // One history entry per open layer; one popstate handler (spec §10.4).
    history.pushState({ cgj: 'root' }, ''); // buffer so Back never leaves the app
    effect(() => {
      const n = this.layers().length;
      untracked(() => this.syncHistory(n));
    });
    addEventListener('popstate', () => this.onPopState());

    // Dev-only debug helper: jump to N stamps to test milestones. Absent in production builds.
    if (isDevMode()) {
      (globalThis as Record<string, unknown>)['__ghana'] = {
        giveStamps: (n: number) => this.debugGiveStamps(n),
        teleport: (x: number, y: number) => this.teleport({ x, y }),
        game: this,
      };
    }
  }

  /** DEV ONLY: stamp exactly the first `n` churches (by order), then show the milestone modals as a real stamp would. */
  private debugGiveStamps(n: number): void {
    const ids = this.churches
      .slice()
      .sort((a, b) => a.order - b.order)
      .slice(0, Math.max(0, Math.min(this.churches.length, Math.floor(n))))
      .map((c) => c.id);
    this.save.debugSetStamps(ids);
    this.presentMilestones();
  }

  isVisited(churchId: string): boolean {
    return this.save.visited().has(churchId);
  }

  /** Lowest-order church without a stamp, excluding `excludeId` (spec §9.1). */
  nextChurch(excludeId?: string | null): Church | null {
    return nextChurch(this.churches, this.save.data().stamps, excludeId);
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

  /** The arrival card: opens automatically once per church, and from the Visit button. */
  openArrival(churchId: string): void {
    this.input.clear();
    this.arrivalChurchId.set(churchId);
    this.save.markArrivalSeen(churchId);
    this.markDiscovered(churchId);
  }

  closeArrival(): void {
    this.arrivalChurchId.set(null);
  }

  /** "Meet the church" → the full church panel. */
  openChurchPanel(churchId: string): void {
    this.input.clear();
    this.arrivalChurchId.set(null);
    this.openChurchId.set(churchId);
    this.markDiscovered(churchId);
  }

  closeChurchPanel(): void {
    this.openChurchId.set(null);
  }

  /** The church's validated video, or null. An invalid id is logged in dev only. */
  videoFor(church: Church | null | undefined): ChurchVideo | null {
    return videoOf(church, (id) => {
      if (isDevMode()) console.warn(`[video] ${id}: invalid youtubeId, treated as no video`);
    });
  }

  /** Opens the video viewer for a church that has a valid video. Never autoplays. */
  openVideo(churchId: string): void {
    if (!this.videoFor(this.findChurch(churchId))) return;
    this.input.clear();
    this.videoChurchId.set(churchId);
  }

  closeVideo(): void {
    this.videoChurchId.set(null);
  }

  /** Every "Play" button opens the mini-game host for that church. */
  openGames(churchId: string): void {
    this.input.clear();
    this.gamesSheetChurchId.set(churchId);
  }

  closeGames(): void {
    this.gamesSheetChurchId.set(null);
  }

  /** The host registers how Esc / Back behave inside a game (pause, leave confirm, …). */
  registerHostBack(handler: (() => void) | null): void {
    this.hostBack = handler;
  }

  /**
   * After the stamp screen closes: show each unlocked milestone the player has
   * not seen, once, in order (spec §8.1).
   */
  presentMilestones(): void {
    const seen = new Set(this.save.data().milestonesSeen);
    const unseen = MILESTONES.filter((m) => this.save.stampCount() >= m.at && !seen.has(m.id));
    if (unseen.length) this.milestoneQueue.set(unseen);
  }

  dismissMilestone(): void {
    const [first, ...rest] = this.milestoneQueue();
    if (!first) return;
    this.save.markMilestoneSeen(first.id);
    this.milestoneQueue.set(rest);
  }

  // ---- Passport & destination ------------------------------------------------

  openPassport(): void {
    this.input.clear();
    this.pauseOpen.set(false);
    this.overview.set(false);
    this.passportOpen.set(true);
  }

  closePassport(): void {
    this.passportDetailId.set(null);
    this.passportOpen.set(false);
  }

  openPassportDetail(churchId: string): void {
    this.passportDetailId.set(churchId);
  }

  closePassportDetail(): void {
    this.passportDetailId.set(null);
  }

  /** Point the guide arrow at a church and go back to walking. */
  setDestination(churchId: string): void {
    this.save.setDestination(churchId);
    const c = this.findChurch(churchId);
    this.closeAll();
    if (c) this.showToast(`Destination: ${c.saintName}, ${c.city}`);
  }

  clearDestination(): void {
    this.save.setDestination(null);
  }

  // ---- Legend, cocoa pods, fact cards ------------------------------------------

  openLegend(): void {
    if (!this.rewards().has('mapLegend')) return;
    this.input.clear();
    this.pauseOpen.set(false);
    this.legendOpen.set(true);
  }

  closeLegend(): void {
    this.legendOpen.set(false);
  }

  openFactCard(factId: string): void {
    this.input.clear();
    this.toast.set(null);
    this.factCardId.set(factId);
  }

  closeFactCard(): void {
    this.factCardId.set(null);
  }

  /** Walking over a pod collects it once: toast "Cocoa pod N/12 · Did you know? …" (tap → fact card). */
  collectPod(pod: CocoaPod): boolean {
    if (this.save.data().cocoa.includes(pod.id)) return false;
    this.save.collectPod(pod.id);
    const n = this.save.data().cocoa.length;
    const index = Number(pod.id.slice(4)) - 1; // pod N reveals fact N
    const fact = GHANA_FACTS[index];
    this.audio.play('chime', 7);
    this.showToast(`Cocoa pod ${n}/${GAME_CONFIG.cocoaPodCount} · Did you know? ${fact?.label ?? ''}`, fact?.id, GAME_CONFIG.podToastMs);
    return true;
  }

  // ---- Fast travel by tro-tro (spec §9.5) ---------------------------------------

  /** Passport → "Travel here": only after Exploration, only to a stamped church, never from a game. */
  fastTravel(churchId: string): boolean {
    const church = this.findChurch(churchId);
    if (!church || !this.rewards().has('fastTravel') || !this.save.data().stamps[churchId]) return false;
    if (this.gamesSheetChurchId() !== null || this.travel() !== null || this.screen() !== 'playing') return false;
    this.closeAll();
    this.travel.set({ churchId });
    return true;
  }

  /** Called mid-trip (screen fully covered): place the player below the church on walkable ground. */
  completeTravelMove(): void {
    const t = this.travel();
    const church = t ? this.findChurch(t.churchId) : null;
    if (!church) return;
    const a = churchAnchor(church);
    const spot = findWalkable(a.x, a.y + GAME_CONFIG.travel.landingDy) ?? a;
    this.teleport(spot);
    this.nearbyChurchId.set(null); // the loop re-checks next frame
  }

  endTravel(): void {
    this.travel.set(null);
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
    this.overviewPopover.set(null);
    this.overviewFocusDest.set(false);
    this.overview.update((v) => !v);
  }

  /** Guide-arrow tap: overview framed on the player and the destination, or back. */
  toggleDestinationOverview(): void {
    this.input.clear();
    this.overviewPopover.set(null);
    if (this.overview() && this.overviewFocusDest()) {
      this.overview.set(false);
      this.overviewFocusDest.set(false);
    } else {
      this.overviewFocusDest.set(true);
      this.overview.set(true);
    }
  }

  showOverviewPopover(p: OverviewPopover | null): void {
    this.overviewPopover.set(p);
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

  showToast(text: string, factId?: string, ms = 2800): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ id: Date.now(), text, factId });
    this.toastTimer = setTimeout(() => this.toast.set(null), ms);
  }

  private markDiscovered(churchId: string): void {
    if (this.save.markVisited(churchId)) this.showToast('New church discovered');
  }

  private confirmReset(): Promise<boolean> {
    return this.dialog.confirm({
      title: 'Reset progress?',
      message: 'Your stamps, discoveries and position will be erased. Sound settings are kept. This cannot be undone.',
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
    this.milestoneQueue.set([]);
    this.videoChurchId.set(null);
    this.gamesSheetChurchId.set(null);
    this.passportDetailId.set(null);
    this.passportOpen.set(false);
    this.legendOpen.set(false);
    this.factCardId.set(null);
    this.openChurchId.set(null);
    this.arrivalChurchId.set(null);
    this.overviewPopover.set(null);
    this.overviewFocusDest.set(false);
    this.pauseOpen.set(false);
    this.overview.set(false);
    this.input.clear();
  }

  private interact(): void {
    const near = this.nearbyChurchId();
    if (near && !this.movementLocked()) this.openArrival(near);
  }

  // ---- Back / Esc layering (spec §10.4) ------------------------------------

  /** Esc: close the topmost layer; with nothing open, open the pause menu. */
  private back(): void {
    if (this.travel()) return; // the tro-tro is already on its way
    if (!this.closeTopmost() && this.screen() === 'playing') this.openPause();
  }

  /** Closes the topmost open layer. Returns false when nothing was open. */
  private closeTopmost(): boolean {
    const top = this.layers()[0];
    switch (top) {
      case 'dialog': this.dialog.close(false); break;
      case 'video': this.closeVideo(); break;
      case 'milestone': this.dismissMilestone(); break;
      case 'factCard': this.closeFactCard(); break;
      case 'games': if (this.hostBack) this.hostBack(); else this.closeGames(); break;
      case 'passportDetail': this.closePassportDetail(); break;
      case 'passport': this.closePassport(); break;
      case 'legend': this.closeLegend(); break;
      case 'churchPanel': this.closeChurchPanel(); break;
      case 'arrival': this.closeArrival(); break;
      case 'popover': this.overviewPopover.set(null); break;
      case 'overview': this.overview.set(false); this.overviewFocusDest.set(false); break;
      case 'pause': this.closePause(); break;
      default: return false;
    }
    return true;
  }

  /** Keep history in step with the open layers. */
  private syncHistory(n: number): void {
    if (n > this.pushed) {
      for (let i = this.pushed; i < n; i++) history.pushState({ cgj: i + 1 }, '');
      this.pushed = n;
    } else if (n < this.pushed) {
      const k = this.pushed - n;
      this.pushed = n;
      this.suppressPop++;
      history.go(-k); // fires ONE popstate, which we ignore
    }
  }

  private onPopState(): void {
    if (this.suppressPop > 0) {
      this.suppressPop--;
      return;
    }
    if (this.pushed > 0) {
      this.pushed--; // the browser already removed this layer's entry
      this.closeTopmost();
    } else {
      // Back with nothing open would leave the app: stay, and open the pause menu.
      history.pushState({ cgj: 'root' }, '');
      if (this.screen() === 'playing' && !this.travel()) this.openPause();
    }
  }

  private findChurch(id: string | null): Church | null {
    return id ? this.churches.find((c) => c.id === id) ?? null : null;
  }
}

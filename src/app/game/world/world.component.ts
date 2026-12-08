import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { GAME_CONFIG } from '../../core/config/game.config';
import { CITIES } from '../../core/data/cities.data';
import { generateDecor } from '../../core/geo/decor';
import {
  GHANA_LAND_BORDER_PATH,
  GHANA_PATH,
  LAKE_VOLTA_PATH,
  NEIGHBOURS,
  RIVER_PATHS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../core/geo/ghana-geo.generated';
import { PX_PER_KM, project } from '../../core/geo/projection';
import { churchAnchor } from '../../core/geo/church-anchor';
import { isWalkable } from '../../core/geo/walkable';
import { GameService } from '../../core/services/game.service';
import { InputService } from '../../core/services/input.service';
import { Church } from '../../core/models/church.model';
import { SaveService } from '../../core/services/save.service';
import { CharacterComponent } from '../character/character.component';
import { ChurchMarkerComponent } from '../church-marker/church-marker.component';
import { JoystickComponent } from '../joystick/joystick.component';

const MAJOR_CITIES = new Set(['Accra', 'Kumasi', 'Tamale', 'Sekondi-Takoradi']);

/**
 * The map + the game loop.
 *
 * Performance rules (lessons from the first game):
 * - Zoneless app: requestAnimationFrame never triggers change detection.
 * - Per-frame values (position, camera) are written straight to the DOM.
 * - Signals are written only when something discrete changes.
 * - Movement and camera smoothing use delta time → same speed at 60/90/120 Hz.
 * - The camera is the SVG viewBox: crisp at any zoom, no huge GPU layer.
 */
@Component({
  selector: 'app-world',
  imports: [CharacterComponent, ChurchMarkerComponent, JoystickComponent],
  templateUrl: './world.component.html',
  styleUrl: './world.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorldComponent implements AfterViewInit, OnDestroy {
  protected readonly game = inject(GameService);
  private readonly input = inject(InputService);
  private readonly save = inject(SaveService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  // ---- Static map data for the template -------------------------------------
  protected readonly W = WORLD_WIDTH;
  protected readonly H = WORLD_HEIGHT;
  protected readonly ghanaPath = GHANA_PATH;
  protected readonly borderPath = GHANA_LAND_BORDER_PATH;
  protected readonly lakePath = LAKE_VOLTA_PATH;
  protected readonly decor = generateDecor();
  protected readonly riverPaths = RIVER_PATHS;
  protected readonly neighbours = NEIGHBOURS;
  protected readonly cities = CITIES.map((c) => ({
    ...c,
    p: project(c.position),
    major: MAJOR_CITIES.has(c.name),
  }));
  protected readonly labels = [
    { text: "CÔTE D'IVOIRE", p: project({ lat: 7.4, lon: -3.45 }), rotate: -90, kind: 'country' },
    { text: 'BURKINA FASO', p: project({ lat: 11.42, lon: -1.3 }), rotate: 0, kind: 'country' },
    { text: 'TOGO', p: project({ lat: 8.9, lon: 1.15 }), rotate: 90, kind: 'country' },
    { text: 'Gulf of Guinea', p: project({ lat: 4.55, lon: -1.2 }), rotate: 0, kind: 'water' },
    { text: 'Lake Volta', p: project({ lat: 7.55, lon: -0.2 }), rotate: 0, kind: 'water' },
  ];

  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly playerEl = viewChild.required<ElementRef<SVGGElement>>('player');
  private readonly characterEl = viewChild.required('character', { read: ElementRef });

  // ---- Per-frame state (plain fields, not signals) ---------------------------
  private readonly churchPoints = this.game.churches.map((c) => ({ id: c.id, p: churchAnchor(c) }));
  private readonly anchorById = new Map(this.churchPoints.map((c) => [c.id, c.p]));
  private readonly markerEls = new Map<string, Element>();
  private readonly guideEl = viewChild.required<ElementRef<HTMLElement>>('guide');
  private readonly guideArrow = viewChild.required<ElementRef<HTMLElement>>('guideArrow');
  private readonly guideLabel = viewChild.required<ElementRef<HTMLElement>>('guideLabel');
  private readonly guideArea = viewChild.required<ElementRef<HTMLElement>>('guideArea');
  /** Where the guide arrow may sit (inside safe areas and clear of the HUD), px in the view. */
  private area = { l: 0, t: 0, r: 1, b: 1 };
  private guideShown = false;
  private guideText = '';
  private pulsedId: string | null = null;
  private readonly dir = { x: 0, y: 0 };
  private readonly cam = { x: 0, y: 0, zoom: 1 };
  private viewW = 1;
  private viewH = 1;
  private rafId = 0;
  private lastTime = 0;
  private walking = false;
  private faceLeft = false;
  private far = false;
  private ready = false;
  private resizeObserver?: ResizeObserver;

  constructor() {
    // Instant moves (reset / return to start) snap the camera instead of flying.
    effect(() => {
      this.game.teleportTick();
      untracked(() => this.ready && this.snapCamera());
    });
  }

  ngAfterViewInit(): void {
    const el = this.host.nativeElement;
    this.resizeObserver = new ResizeObserver(() => {
      this.viewW = Math.max(1, el.clientWidth);
      this.viewH = Math.max(1, el.clientHeight);
      this.measureGuideArea();
      if (!this.ready) {
        this.ready = true;
        this.snapCamera();
      }
    });
    this.resizeObserver.observe(el);
    // Marker elements, in church order, so the loop can toggle classes directly.
    el.querySelectorAll('.church-marker').forEach((m, i) => this.markerEls.set(this.game.churches[i].id, m));
    this.rafId = requestAnimationFrame(this.frame);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
  }

  // ---- Template handlers -----------------------------------------------------

  /** Overview only: tapping a church marker opens a small popover. */
  protected onMarkerTap(church: Church, e: MouseEvent): void {
    if (!this.game.overview()) return;
    e.stopPropagation();
    const open = this.game.overviewPopover()?.churchId === church.id;
    this.game.showOverviewPopover(open ? null : { churchId: church.id, x: e.clientX, y: e.clientY });
  }

  protected onMapTap(): void {
    if (this.game.overviewPopover()) this.game.showOverviewPopover(null);
  }

  protected popoverChurch(): Church | null {
    const id = this.game.overviewPopover()?.churchId;
    return this.game.churches.find((c) => c.id === id) ?? null;
  }

  protected popoverLeft(x: number): number {
    return Math.min(Math.max(x, 110), Math.max(110, this.viewW - 110));
  }

  protected stateOf(churchId: string): string {
    const d = this.save.data();
    const s = d.stamps[churchId];
    if (s) return `Stamp earned · ${'★'.repeat(s.bestStars)}${'☆'.repeat(3 - s.bestStars)}`;
    return d.visited.includes(churchId) ? 'Visited, game not played' : 'Not visited yet';
  }

  // ---- Loop ------------------------------------------------------------------

  private readonly frame = (now: number): void => {
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, GAME_CONFIG.maxFrameDelta) : 0;
    this.lastTime = now;

    if (this.ready) {
      const moved = this.game.movementLocked() ? false : this.move(dt, now);
      this.setWalking(moved);
      this.updateNearby();
      this.updateCamera(dt);
      this.render();
    }
    this.rafId = requestAnimationFrame(this.frame);
  };

  private move(dt: number, now: number): boolean {
    this.input.readVector(this.dir);
    const { x: vx, y: vy } = this.dir;
    if (Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01) return false;

    const p = this.game.player;
    const step = GAME_CONFIG.walkSpeed * dt;
    let nx = p.x + vx * step;
    let ny = p.y + vy * step;

    // Stay on land: try the full step, then slide along the border/shore.
    if (!isWalkable(nx, ny)) {
      if (isWalkable(nx, p.y)) ny = p.y;
      else if (isWalkable(p.x, ny)) nx = p.x;
      else return false;
    }

    p.x = nx;
    p.y = ny;
    if (vx < -0.1) this.setFacing(true);
    else if (vx > 0.1) this.setFacing(false);

    this.save.updatePlayerPosition(p, now);
    if (!this.game.hasMoved()) this.game.hasMoved.set(true);
    return true;
  }

  private updateNearby(): void {
    const p = this.game.player;
    const r2 = GAME_CONFIG.visitRadius ** 2;
    let nearest: string | null = null;
    let best = r2;
    for (const c of this.churchPoints) {
      const d2 = (c.p.x - p.x) ** 2 + (c.p.y - p.y) ** 2;
      if (d2 < best) {
        best = d2;
        nearest = c.id;
      }
    }
    if (nearest !== this.game.nearbyChurchId()) this.game.nearbyChurchId.set(nearest);
  }

  // ---- Camera ----------------------------------------------------------------

  private cameraTarget(): { x: number; y: number; zoom: number } {
    const showAll = this.game.overview() || this.game.screen() === 'menu';
    if (showAll) {
      const full = Math.min(this.viewW / this.W, this.viewH / this.H);
      const dest = this.game.overviewFocusDest() && this.game.screen() === 'playing' ? this.destPoint() : undefined;
      if (dest) {
        // Frame the player and the destination together.
        const p = this.game.player;
        const pad = GAME_CONFIG.overviewFocusPadding;
        const bw = Math.abs(dest.x - p.x) + pad * 2;
        const bh = Math.abs(dest.y - p.y) + pad * 2;
        const zoom = Math.max(full, Math.min(GAME_CONFIG.walkZoom, this.viewW / bw, this.viewH / bh));
        return { x: (dest.x + p.x) / 2, y: (dest.y + p.y) / 2, zoom };
      }
      return { x: this.W / 2, y: this.H / 2, zoom: full };
    }
    return { x: this.game.player.x, y: this.game.player.y - 30, zoom: GAME_CONFIG.walkZoom };
  }

  private destPoint(): { x: number; y: number } | undefined {
    const id = this.save.data().destination;
    return id ? this.anchorById.get(id) : undefined;
  }

  private updateCamera(dt: number): void {
    const t = this.cameraTarget();
    const k = 1 - Math.exp(-GAME_CONFIG.cameraStiffness * dt);
    // Zoom eases in log space so zooming in and out feel equally smooth.
    this.cam.zoom = Math.exp(Math.log(this.cam.zoom) + (Math.log(t.zoom) - Math.log(this.cam.zoom)) * k);
    const c = this.clampCenter(t.x, t.y, this.cam.zoom);
    this.cam.x += (c.x - this.cam.x) * k;
    this.cam.y += (c.y - this.cam.y) * k;
  }

  private snapCamera(): void {
    const t = this.cameraTarget();
    const c = this.clampCenter(t.x, t.y, t.zoom);
    Object.assign(this.cam, { x: c.x, y: c.y, zoom: t.zoom });
    this.render();
  }

  /** Keep the view inside the map; centre the map when it is smaller than the view. */
  private clampCenter(x: number, y: number, zoom: number): { x: number; y: number } {
    const halfW = this.viewW / zoom / 2;
    const halfH = this.viewH / zoom / 2;
    return {
      x: this.W > halfW * 2 ? Math.min(Math.max(x, halfW), this.W - halfW) : this.W / 2,
      y: this.H > halfH * 2 ? Math.min(Math.max(y, halfH), this.H - halfH) : this.H / 2,
    };
  }

  // ---- DOM writes ------------------------------------------------------------

  private render(): void {
    const svg = this.svg().nativeElement;
    const { x, y, zoom } = this.cam;
    const w = this.viewW / zoom;
    const h = this.viewH / zoom;
    svg.setAttribute('viewBox', `${(x - w / 2).toFixed(2)} ${(y - h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);

    // Markers, labels and the player keep a readable on-screen size:
    // full size while walking, ~55% when zoomed out over the whole country.
    const screenSize = Math.min(1, 0.55 + 0.45 * (zoom / GAME_CONFIG.walkZoom));
    svg.style.setProperty('--ms', (screenSize / zoom).toFixed(4));
    svg.style.setProperty('--ls', (Math.max(screenSize, 0.85) / zoom).toFixed(4)); // text labels
    const far = zoom < GAME_CONFIG.walkZoom / 3;
    if (far !== this.far) {
      this.far = far;
      svg.classList.toggle('is-far', far);
    }

    const p = this.game.player;
    this.playerEl().nativeElement.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    this.renderGuide();
  }

  /**
   * Guide arrow (spec §9.1): direct DOM writes, no signals per frame.
   * Off-screen destination → an arrow on the screen edge; on-screen → no arrow
   * and the destination marker pulses instead.
   */
  private renderGuide(): void {
    const id = this.save.data().destination;
    const dest = id && this.game.screen() === 'playing' ? this.anchorById.get(id) : undefined;
    let offScreen = false;
    let pulse: string | null = null;

    if (dest && id) {
      const { x, y, zoom } = this.cam;
      const sx = (dest.x - x) * zoom + this.viewW / 2;
      const sy = (dest.y - y) * zoom + this.viewH / 2;
      const a = this.area;
      offScreen = sx < a.l || sx > a.r || sy < a.t || sy > a.b;
      if (!offScreen) pulse = id;
      else this.placeGuide(sx, sy, id, dest);
    }

    if (offScreen !== this.guideShown) {
      this.guideShown = offScreen;
      this.guideEl().nativeElement.classList.toggle('is-shown', offScreen);
    }
    if (pulse !== this.pulsedId) {
      if (this.pulsedId) this.markerEls.get(this.pulsedId)?.classList.remove('is-destination');
      if (pulse) this.markerEls.get(pulse)?.classList.add('is-destination');
      this.pulsedId = pulse;
    }
  }

  private placeGuide(sx: number, sy: number, id: string, dest: { x: number; y: number }): void {
    const a = this.area;
    const cx = this.viewW / 2;
    const cy = this.viewH / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    // Walk from the view centre toward the target until we hit the allowed rectangle.
    const tx = dx > 0 ? (a.r - cx) / dx : dx < 0 ? (a.l - cx) / dx : Infinity;
    const ty = dy > 0 ? (a.b - cy) / dy : dy < 0 ? (a.t - cy) / dy : Infinity;
    const t = Math.min(tx, ty, 1);
    this.guideEl().nativeElement.style.transform = `translate3d(${(cx + dx * t).toFixed(1)}px, ${(cy + dy * t).toFixed(1)}px, 0)`;
    this.guideArrow().nativeElement.style.transform = `rotate(${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)}deg)`;

    const p = this.game.player;
    const km = Math.hypot(dest.x - p.x, dest.y - p.y) / PX_PER_KM;
    const text = `${this.game.churches.find((c) => c.id === id)?.shortName ?? ''} · ${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
    if (text !== this.guideText) {
      this.guideText = text;
      this.guideLabel().nativeElement.textContent = text;
    }
  }

  private measureGuideArea(): void {
    const host = this.host.nativeElement.getBoundingClientRect();
    const r = this.guideArea().nativeElement.getBoundingClientRect();
    this.area = { l: r.left - host.left, t: r.top - host.top, r: r.right - host.left, b: r.bottom - host.top };
  }

  private setWalking(walking: boolean): void {
    if (walking === this.walking) return;
    this.walking = walking;
    (this.characterEl().nativeElement as Element).classList.toggle('is-walking', walking);
  }

  private setFacing(left: boolean): void {
    if (left === this.faceLeft) return;
    this.faceLeft = left;
    (this.characterEl().nativeElement as Element).classList.toggle('face-left', left);
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { YOUTUBE_ID_RE, shortsUrl } from '../../core/models/church-video';
import { AudioService } from '../../core/services/audio.service';
import { GameService } from '../../core/services/game.service';

/** If the iframe has not fired `load` by then, offer the fallback. */
const LOAD_TIMEOUT_MS = 10_000;

/**
 * Full-screen video viewer (z-index 48: above sheets and milestones, below the
 * confirm dialog). The iframe exists only while the viewer is open, so closing
 * it stops playback. Never autoplays from anywhere but an explicit tap.
 */
@Component({
  selector: 'app-video-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:offline)': 'onOffline()' },
  template: `
    @if (video(); as v) {
      <div class="root" role="dialog" aria-modal="true" [attr.aria-label]="v.title" (click)="onBackdrop($event)">
        <header class="bar">
          <button #closeBtn class="close" type="button" aria-label="Close video" (click)="game.closeVideo()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          <h2 class="title">{{ v.title }}</h2>
          <a class="yt" [href]="shorts()" target="_blank" rel="noopener">Open in YouTube</a>
        </header>
        <div class="stage">
          <div class="box">
            @if (!failed()) {
              <div #frameHost class="frame"></div>
              @if (loading()) { <div class="spin" role="status" aria-label="Loading video"></div> }
            } @else {
              <div class="fail" role="alert">
                <p>The video can't load here.</p>
                <a class="btn" [href]="shorts()" target="_blank" rel="noopener">Open in YouTube</a>
                <button class="btn alt" type="button" (click)="retry()">Retry</button>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: 48; pointer-events: none; }
    .root {
      pointer-events: auto;
      position: absolute; inset: 0;
      display: flex; flex-direction: column;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      background: rgba(0, 0, 0, 0.92);
      animation: fade 180ms ease-out;
    }
    .bar {
      flex: none; height: 56px; display: flex; align-items: center; gap: 8px; padding: 0 6px;
      color: #fff;
    }
    .close {
      flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center;
      background: rgba(255, 255, 255, 0.14); border: 0; cursor: pointer;
      touch-action: manipulation; -webkit-tap-highlight-color: transparent;
      svg { width: 20px; height: 20px; fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; }
      &:focus-visible { outline: 3px solid #e7c75a; outline-offset: 2px; }
    }
    .title { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .yt {
      flex: none; min-height: 44px; display: grid; place-items: center; padding: 0 10px;
      color: #e7c75a; font-size: 13.5px; font-weight: 800; text-decoration: underline;
      &:focus-visible { outline: 3px solid #e7c75a; outline-offset: 2px; }
    }
    .stage { flex: 1 1 auto; min-height: 0; container-type: size; display: grid; place-items: center; }
    .box {
      position: relative; aspect-ratio: 9 / 16;
      width: min(100cqw, calc(100cqh * 9 / 16));
      background: #000; border-radius: 12px; overflow: hidden;
    }
    .frame { position: absolute; inset: 0; }
    .frame ::ng-deep iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
    .spin {
      position: absolute; top: 50%; left: 50%; width: 44px; height: 44px; margin: -22px 0 0 -22px;
      border-radius: 50%; border: 4px solid rgba(255, 255, 255, 0.25); border-top-color: #e7c75a;
      animation: spin 800ms linear infinite; pointer-events: none;
    }
    .fail {
      position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: 12px;
      padding: 20px; text-align: center; color: #fff; font-size: 16px; font-weight: 800;
    }
    .btn {
      min-height: 48px; min-width: 180px; display: grid; place-items: center; padding: 0 20px; border-radius: 14px;
      background: #6b1d2a; color: #fff; border: 2px solid #c9a227; font: 800 15px/1 'Nunito Variable', system-ui, sans-serif;
      text-decoration: none; cursor: pointer; touch-action: manipulation;
      &:focus-visible { outline: 3px solid #e7c75a; outline-offset: 2px; }
    }
    .btn.alt { background: transparent; color: #fbf6ea; border-color: rgba(251, 246, 234, 0.5); }
    @keyframes fade { from { opacity: 0; } }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .root { animation: none; }
      .spin { animation-duration: 2400ms; }
    }
  `,
})
export class VideoViewerComponent implements OnDestroy {
  protected readonly game = inject(GameService);
  private readonly audio = inject(AudioService);

  private readonly frameHost = viewChild<ElementRef<HTMLElement>>('frameHost');
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  protected readonly video = computed(() => this.game.videoFor(this.game.videoChurch()));
  protected readonly shorts = computed(() => shortsUrl(this.video()?.youtubeId ?? ''));

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);

  private open = false;
  private opener: HTMLElement | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Open / close side effects, driven by the one source of truth (GameService).
    effect(() => {
      const isOpen = this.video() !== null;
      untracked(() => (isOpen ? this.onOpen() : this.onClose()));
    });
    // The iframe is created only while the host element exists (open, not failed),
    // so closing or failing removes it and playback stops. Retry re-creates it.
    effect(() => {
      const host = this.frameHost();
      const v = this.video();
      if (host && v) untracked(() => this.mountFrame(host.nativeElement, v.youtubeId, v.title));
    });
    // Focus Close once its element exists, before the iframe can take focus.
    effect(() => {
      const btn = this.closeBtn();
      if (btn) untracked(() => btn.nativeElement.focus({ preventScroll: true }));
    });
  }

  ngOnDestroy(): void {
    if (this.open) this.onClose();
  }

  /**
   * The ONE place the embed URL is built: only from an id that passes the regex.
   * The iframe is created in the DOM (not bound with [src]) so Angular's sanitizer,
   * which would add about 7 kB to the main bundle, is not needed; the URL is trusted
   * only because it is rebuilt from the validated id in exactly this shape.
   */
  private mountFrame(host: HTMLElement, id: string, title: string): void {
    if (!YOUTUBE_ID_RE.test(id)) return;
    host.replaceChildren();
    const f = document.createElement('iframe');
    f.title = title;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.addEventListener('load', () => this.onLoad());
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    host.appendChild(f);
  }

  private onOpen(): void {
    if (this.open) return;
    this.open = true;
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.audio.suspendForVideo();
    this.begin();
  }

  /** The viewer's close path: the only place game sound comes back. */
  private onClose(): void {
    if (!this.open) return;
    this.open = false;
    clearTimeout(this.timer);
    this.audio.resumeAfterVideo();
    const back = this.opener;
    this.opener = null;
    // Wait for the iframe to leave the DOM, then hand focus back to the play button.
    queueMicrotask(() => {
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    });
  }

  /** (Re)start a load attempt: offline or 10 s without `load` shows the fallback. */
  private begin(): void {
    clearTimeout(this.timer);
    if (navigator.onLine === false) {
      this.loading.set(false);
      this.failed.set(true);
      return;
    }
    this.failed.set(false);
    this.loading.set(true);
    this.timer = setTimeout(() => {
      if (this.loading()) {
        this.loading.set(false);
        this.failed.set(true);
      }
    }, LOAD_TIMEOUT_MS);
  }

  protected onLoad(): void {
    clearTimeout(this.timer);
    this.loading.set(false);
  }

  protected onOffline(): void {
    if (this.open && this.loading()) {
      clearTimeout(this.timer);
      this.loading.set(false);
      this.failed.set(true);
    }
  }

  protected retry(): void {
    this.begin();
  }

  /** Tapping the black area outside the player closes the viewer. */
  protected onBackdrop(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (t.classList.contains('root') || t.classList.contains('stage')) this.game.closeVideo();
  }
}

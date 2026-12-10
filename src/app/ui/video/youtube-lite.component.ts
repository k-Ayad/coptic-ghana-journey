import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { formatDuration, thumbnailUrl } from '../../core/models/church-video';
import { GameService } from '../../core/services/game.service';

/**
 * Lite YouTube embed: only a thumbnail until the player taps. Tapping opens the
 * video viewer overlay; no iframe ever lives inside a sheet.
 */
@Component({
  selector: 'app-youtube-lite',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (video(); as v) {
      <div class="box">
        @if (!thumbFailed()) {
          <img class="thumb" [src]="thumb()" [alt]="v.title" loading="lazy" (error)="thumbFailed.set(true)" />
        } @else {
          <div class="ph">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="m10 8 6 4-6 4Z" /></svg>
            <span>{{ v.title }}</span>
          </div>
        }
        <button class="play" type="button" [attr.aria-label]="'Play video: ' + v.title" (click)="game.openVideo(church().id)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6.5 9 5.5-9 5.5Z" /></svg>
        </button>
        @if (duration()) { <span class="pill">{{ duration() }}</span> }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .box {
      position: relative;
      aspect-ratio: 9 / 16;
      width: 100%;
      overflow: hidden;
      border-radius: 16px;
      background: #4a121c;
      box-shadow: 0 2px 10px rgba(42, 31, 23, 0.16);
    }
    .thumb { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .ph {
      position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px;
      padding: 16px; text-align: center; color: #fbf6ea; font-weight: 800; font-size: 15px;
      background: linear-gradient(160deg, #8a2636, #6b1d2a 60%, #4a121c);
      svg { width: 56px; height: 56px; fill: #fbf6ea; stroke: none; }
      svg circle { fill: none; stroke: #fbf6ea; stroke-width: 1.4; }
      svg path { fill: #fbf6ea; }
    }
    .play {
      position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%);
      width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(251, 246, 234, 0.85);
      background: #6b1d2a; display: grid; place-items: center; cursor: pointer;
      touch-action: manipulation; -webkit-tap-highlight-color: transparent;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
      transition: transform 120ms ease;
      svg { width: 30px; height: 30px; fill: #fbf6ea; }
      &:active { transform: translate(-50%, -50%) scale(0.94); }
      &:focus-visible { outline: 3px solid #c9a227; outline-offset: 3px; }
    }
    .pill {
      position: absolute; right: 8px; bottom: 8px; padding: 2px 8px; border-radius: 999px;
      background: rgba(0, 0, 0, 0.72); color: #fff; font-size: 12.5px; font-weight: 800; line-height: 1.5;
    }
    @media (prefers-reduced-motion: reduce) { .play { transition: none; } }
  `,
})
export class YoutubeLiteComponent {
  protected readonly game = inject(GameService);
  readonly church = input.required<Church>();
  protected readonly video = computed(() => this.game.videoFor(this.church()));
  protected readonly thumb = computed(() => thumbnailUrl(this.video()?.youtubeId ?? ''));
  protected readonly duration = computed(() => formatDuration(this.video()?.durationSec));
  protected readonly thumbFailed = signal(false);
}

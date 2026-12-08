import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { GAME_CONFIG } from '../../core/config/game.config';
import { AudioService } from '../../core/services/audio.service';
import { GameService } from '../../core/services/game.service';

type Phase = 'in' | 'drive' | 'out';

/**
 * Fast travel by tro-tro (spec §9.5), 1.6 s: fade to sand (300) → the minibus drives
 * across (900) → the player is placed and the camera snaps → fade back (400).
 * Reduced motion: a fade only (no bus).
 */
@Component({
  selector: 'app-travel-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './travel-scene.component.scss',
  host: { '[attr.data-phase]': 'phase()' },
  template: `
    @if (game.travel()) {
      <div class="veil" [class.out]="phase() === 'out'" aria-hidden="true">
        @if (!reduced && phase() !== 'out') {
          <svg class="bus" [class.go]="phase() === 'drive'" viewBox="0 0 220 120" aria-hidden="true">
            <ellipse cx="110" cy="108" rx="88" ry="7" fill="rgba(42,31,23,.22)" />
            <!-- roof rack with luggage -->
            <path d="M52 34H172" stroke="#4a3d33" stroke-width="3" stroke-linecap="round" />
            <path d="M58 34V28M96 34V28M134 34V28M168 34V28" stroke="#4a3d33" stroke-width="2.5" />
            <rect x="60" y="14" width="34" height="20" rx="4" fill="#c0392b" stroke="#7a2118" stroke-width="2" />
            <rect x="100" y="18" width="28" height="16" rx="3" fill="#e1b12c" stroke="#8a6a12" stroke-width="2" />
            <ellipse cx="150" cy="24" rx="15" ry="10" fill="#2e8b57" stroke="#1d5a38" stroke-width="2" />
            <!-- body: yellow, blue lower band -->
            <path d="M24 98V52Q24 38 38 38H168Q184 38 192 56L200 78V98Z" fill="#f2c315" stroke="#8a6a12" stroke-width="2.5" stroke-linejoin="round" />
            <path d="M24 78H200V98H24Z" fill="#2a63b8" />
            <!-- windows -->
            <path d="M34 48H78V70H34Z M84 48H128V70H84Z M134 48H166Q176 48 182 62L184 70H134Z" fill="#cfe9f7" stroke="#4a3d33" stroke-width="2" stroke-linejoin="round" />
            <!-- slogan painted on the back -->
            <text x="112" y="92" text-anchor="middle" font-family="Nunito Variable, system-ui, sans-serif" font-size="13" font-weight="800" fill="#fff">★ Nyame Adom ★</text>
            <rect x="193" y="78" width="9" height="9" rx="2" fill="#e8523f" />
            <!-- wheels -->
            <g><circle cx="62" cy="100" r="13" fill="#2a1f17" /><circle cx="62" cy="100" r="5.5" fill="#b8b2a6" /></g>
            <g><circle cx="162" cy="100" r="13" fill="#2a1f17" /><circle cx="162" cy="100" r="5.5" fill="#b8b2a6" /></g>
          </svg>
          <p class="blessing">By God's grace</p>
        }
      </div>
    }
  `,
})
export class TravelSceneComponent {
  protected readonly game = inject(GameService);
  private readonly audio = inject(AudioService);
  protected readonly phase = signal<Phase>('in');
  protected readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
    effect(() => {
      const trip = this.game.travel();
      untracked(() => (trip ? this.run() : this.clear()));
    });
  }

  private run(): void {
    this.clear();
    const t = GAME_CONFIG.travel;
    const drive = this.reduced ? 0 : t.driveMs;
    this.phase.set('in');
    this.later(t.fadeInMs, () => {
      if (!this.reduced) {
        this.phase.set('drive');
        this.audio.engineHum(drive / 1000);
      }
    });
    // Fully covered: place the player and snap the camera, then fade back.
    this.later(t.fadeInMs + drive, () => {
      this.game.completeTravelMove();
      this.phase.set('out');
    });
    this.later(t.fadeInMs + drive + t.fadeOutMs, () => this.game.endTravel());
  }

  private later(ms: number, fn: () => void): void {
    this.timers.push(setTimeout(fn, ms));
  }

  private clear(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}

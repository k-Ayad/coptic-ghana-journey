import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { StampIcon } from '../../core/models/church.model';

/** Inline stroke icons for the nine passport stamps (2px stroke, round caps, no emoji). */
@Component({
  selector: 'app-stamp-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host { display: block; }
    svg { display: block; width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .f { fill: currentColor; stroke: none; }
  `,
  template: `
    <svg viewBox="0 0 64 64">
      @switch (icon()) {
        @case ('lion') {
          <circle cx="32" cy="34" r="12" />
          <path d="M32 16v-5M19 22l-4-4M45 22l4-4M13 36H8M51 36h5M19 48l-4 4M45 48l4 4M32 52v5" />
          <circle class="f" cx="27" cy="32" r="1.6" /><circle class="f" cx="37" cy="32" r="1.6" />
          <path d="M29 40q3 3 6 0M32 35v3" />
        }
        @case ('shield') {
          <path d="M32 8 52 15v16c0 14-9 22-20 26C21 53 12 45 12 31V15Z" />
          <path d="M32 18v26M22 28h20" />
        }
        @case ('keys') {
          <circle cx="22" cy="20" r="7" /><path d="M27 25 50 48M42 40l5-5M46 44l4-4" />
          <circle cx="42" cy="20" r="7" /><path d="M37 25 14 48M22 40l-5-5M18 44l-4-4" />
        }
        @case ('oware') {
          <rect x="6" y="20" width="52" height="24" rx="8" />
          <circle cx="16" cy="28" r="3.4" /><circle cx="26" cy="28" r="3.4" /><circle cx="38" cy="28" r="3.4" /><circle cx="48" cy="28" r="3.4" />
          <circle cx="16" cy="37" r="3.4" /><circle cx="26" cy="37" r="3.4" /><circle cx="38" cy="37" r="3.4" /><circle cx="48" cy="37" r="3.4" />
        }
        @case ('canoe') {
          <path d="M6 38q26 14 52 0l-4 8q-22 8-44 0Z" />
          <path d="M32 40V14M32 14l16 20H32M14 54q6 4 12 0t12 0 12 0 12 0" />
        }
        @case ('raven') {
          <path d="M10 34q8-18 26-14l10-6-3 10q6 6 2 14-12 6-26 2Z" />
          <circle class="f" cx="38" cy="26" r="1.6" />
          <path d="M44 34h8M18 44l-6 8M24 46l-2 9" />
          <circle cx="50" cy="48" r="5" />
        }
        @case ('scroll') {
          <path d="M18 12h30a4 4 0 0 1 4 4v28a8 8 0 0 1-8 8H16a6 6 0 0 0 6-6V16a4 4 0 0 0-4-4Z" />
          <path d="M18 12a4 4 0 0 0-4 4v4h8M28 24h16M28 32h16M28 40h10" />
        }
        @case ('redcross') {
          <path d="M26 10h12v16h16v12H38v16H26V38H10V26h16Z" />
        }
        @case ('basket') {
          <path d="M10 28h44l-6 26H16Z" />
          <path d="M18 28 22 54M30 28l1 26M42 28l-3 26M12 38h40M14 46h36" />
          <path d="M18 28q14-22 28 0" />
        }
      }
    </svg>
  `,
})
export class StampArtComponent {
  readonly icon = input.required<StampIcon>();
}

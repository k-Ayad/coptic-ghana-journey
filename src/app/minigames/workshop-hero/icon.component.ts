import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './workshop.config';

/** Stroke icon on a 24 × 24 grid. */
@Component({
  selector: 'svg[app-hero-icon]',
  template: `<svg:g [attr.transform]="icon().rotate ? 'rotate(' + icon().rotate + ' 12 12)' : null">
    @for (d of icon().d; track $index) { <svg:path [attr.d]="d" /> }
  </svg:g>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
})
export class HeroIconComponent {
  readonly icon = input.required<Icon>();
}

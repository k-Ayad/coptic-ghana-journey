import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';

/** "Did you know?" fact card, opened by tapping the cocoa-pod toast (spec §9.4). */
@Component({
  selector: 'app-fact-card',
  imports: [SheetFocusDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './fact-card.component.scss',
  template: `
    @if (game.factCard(); as f) {
      <div class="scrim" (click)="game.closeFactCard()">
        <section class="card" appSheetFocus role="dialog" aria-modal="true" aria-labelledby="fact-title" (click)="$event.stopPropagation()">
          <svg class="pod" viewBox="-12 -24 24 26" aria-hidden="true">
            <path d="M0 -22 C7 -20 9 -11 6 -4 C4 -1 -4 -1 -6 -4 C-9 -11 -7 -20 0 -22 Z" />
            <path class="r" d="M0 -21 V-2 M-3.4 -19 Q-5.2 -11 -3.4 -3 M3.4 -19 Q5.2 -11 3.4 -3" />
          </svg>
          <p class="eyebrow">Did you know? · {{ f.label }}</p>
          <h2 id="fact-title">{{ f.value }}</h2>
          <p class="note">{{ f.note }}</p>
          <button type="button" (click)="game.closeFactCard()">Nice!</button>
        </section>
      </div>
    }
  `,
})
export class FactCardComponent {
  protected readonly game = inject(GameService);
}

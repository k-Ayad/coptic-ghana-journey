import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';

/** "Milestone unlocked" (spec §8.1). Shows the first queued milestone; Continue shows the next. */
@Component({
  selector: 'app-milestone-modal',
  imports: [SheetFocusDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './milestone-modal.component.scss',
  template: `
    @if (game.milestoneQueue()[0]; as m) {
      <div class="scrim">
        <section class="card" appSheetFocus role="dialog" aria-modal="true" aria-labelledby="ms-name">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z" /></svg>
          <p class="eyebrow">Milestone unlocked</p>
          <h2 id="ms-name">{{ m.name }}</h2>
          <p class="reward">{{ m.description }}</p>
          <button type="button" (click)="game.dismissMilestone()">Continue</button>
        </section>
      </div>
    }
  `,
})
export class MilestoneModalComponent {
  protected readonly game = inject(GameService);
}

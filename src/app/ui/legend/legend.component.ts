import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';

/** Map legend (spec §9.2): marker states, badges (once unlocked), cocoa pods, the companion. */
@Component({
  selector: 'app-legend',
  imports: [SheetFocusDirective],
  templateUrl: './legend.component.html',
  styleUrl: './legend.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegendComponent {
  protected readonly game = inject(GameService);
}

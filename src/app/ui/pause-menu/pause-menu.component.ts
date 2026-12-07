import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { GAME_CONFIG } from '../../core/config/game.config';

@Component({
  selector: 'app-pause-menu',
  templateUrl: './pause-menu.component.html',
  styleUrl: './pause-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PauseMenuComponent {
  protected readonly game = inject(GameService);
  protected readonly startLabel = GAME_CONFIG.start.label;
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { InputService } from '../../core/services/input.service';

@Component({
  selector: 'app-hud',
  templateUrl: './hud.component.html',
  styleUrl: './hud.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HudComponent {
  protected readonly game = inject(GameService);
  protected readonly input = inject(InputService);
}

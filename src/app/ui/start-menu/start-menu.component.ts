import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { InputService } from '../../core/services/input.service';
import { SaveService } from '../../core/services/save.service';

@Component({
  selector: 'app-start-menu',
  templateUrl: './start-menu.component.html',
  styleUrl: './start-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StartMenuComponent {
  protected readonly game = inject(GameService);
  protected readonly save = inject(SaveService);
  protected readonly input = inject(InputService);
}

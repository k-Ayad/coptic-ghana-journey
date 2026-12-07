import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from './core/services/game.service';
import { WorldComponent } from './game/world/world.component';
import { ChurchPanelComponent } from './ui/church-panel/church-panel.component';
import { ConfirmDialogComponent } from './ui/confirm-dialog/confirm-dialog.component';
import { HudComponent } from './ui/hud/hud.component';
import { PauseMenuComponent } from './ui/pause-menu/pause-menu.component';
import { StartMenuComponent } from './ui/start-menu/start-menu.component';

@Component({
  selector: 'app-root',
  imports: [
    WorldComponent,
    HudComponent,
    StartMenuComponent,
    ChurchPanelComponent,
    PauseMenuComponent,
    ConfirmDialogComponent,
  ],
  template: `
    <app-world />
    @if (game.screen() === 'playing') {
      <app-hud />
    } @else {
      <app-start-menu />
    }
    <app-church-panel />
    <app-pause-menu />
    <app-confirm-dialog />
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      overflow: hidden;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  protected readonly game = inject(GameService);
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameService } from './core/services/game.service';
import { WorldComponent } from './game/world/world.component';
import { ArrivalCardComponent } from './ui/arrival-card/arrival-card.component';
import { MinigameHostComponent } from './minigames/host/minigame-host.component';
import { FactCardComponent } from './ui/fact-card/fact-card.component';
import { LegendComponent } from './ui/legend/legend.component';
import { VideoViewerComponent } from './ui/video/video-viewer.component';
import { TravelSceneComponent } from './ui/travel-scene/travel-scene.component';
import { MilestoneModalComponent } from './ui/milestone-modal/milestone-modal.component';
import { PassportComponent } from './ui/passport/passport.component';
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
    ArrivalCardComponent,
    ChurchPanelComponent,
    PassportComponent,
    MinigameHostComponent,
    MilestoneModalComponent,
    FactCardComponent,
    LegendComponent,
    TravelSceneComponent,
    VideoViewerComponent,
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
    <app-arrival-card />
    <app-church-panel />
    @defer (when game.passportOpen(); prefetch on idle) {
      <app-passport />
    }
    @defer (when game.legendOpen(); prefetch on idle) {
      <app-legend />
    }
    <app-pause-menu />
    @defer (when game.gamesSheetChurchId() !== null; prefetch on idle) {
      <app-minigame-host />
    }
    @defer (when game.milestoneQueue().length > 0; prefetch on idle) {
      <app-milestone-modal />
    }
    @defer (when game.videoChurchId() !== null; prefetch on idle) {
      <app-video-viewer />
    }
    @defer (when game.factCardId() !== null; prefetch on idle) {
      <app-fact-card />
    }
    @defer (when game.travel() !== null; prefetch on idle) {
      <app-travel-scene />
    }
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

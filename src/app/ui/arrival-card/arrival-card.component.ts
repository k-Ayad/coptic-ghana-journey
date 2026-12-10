import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AudioService } from '../../core/services/audio.service';
import { GameService } from '../../core/services/game.service';
import { formatDuration } from '../../core/models/church-video';
import { SaveService } from '../../core/services/save.service';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';

/** "You have arrived" card (spec §9.1): bottom sheet, or a side panel in short landscape. */
@Component({
  selector: 'app-arrival-card',
  imports: [SheetFocusDirective],
  templateUrl: './arrival-card.component.html',
  styleUrl: './arrival-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArrivalCardComponent {
  protected readonly game = inject(GameService);
  protected readonly audio = inject(AudioService);
  private readonly save = inject(SaveService);

  protected readonly total = this.game.churches.length;
  protected readonly church = this.game.arrivalChurch;
  /** Best stars for this church, or 0 when there is no stamp yet. */
  protected readonly best = computed(() => {
    const c = this.church();
    return c ? this.save.data().stamps[c.id]?.bestStars ?? 0 : 0;
  });
  protected readonly video = computed(() => this.game.videoFor(this.church()));
  protected readonly videoTime = computed(() => formatDuration(this.video()?.durationSec));
  protected readonly bestText = computed(() => '★'.repeat(this.best()) + '☆'.repeat(3 - this.best()));
}

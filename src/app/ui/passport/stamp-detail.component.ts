import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LocalWord } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { GameService } from '../../core/services/game.service';
import { SaveService } from '../../core/services/save.service';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';
import { StampArtComponent } from '../stamp-art/stamp-art.component';

/** Passport → tap a stamp: saint, word, adinkra, best stars, plays, and the action buttons. */
@Component({
  selector: 'app-stamp-detail',
  imports: [SheetFocusDirective, StampArtComponent],
  templateUrl: './stamp-detail.component.html',
  styleUrl: './stamp-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StampDetailComponent {
  protected readonly game = inject(GameService);
  private readonly audio = inject(AudioService);
  private readonly save = inject(SaveService);

  protected readonly detail = computed(() => {
    const id = this.game.passportDetailId();
    const church = this.game.churches.find((c) => c.id === id);
    if (!church) return null;
    const data = this.save.data();
    return {
      church,
      stamp: data.stamps[church.id],
      visited: data.visited.includes(church.id),
      hasVideo: this.game.videoFor(church) !== null,
      canTravel: this.save.unlockedMilestones().some((m) => m.id === 'exploration') && !!data.stamps[church.id],
    };
  });

  protected stars(n: number): string {
    return '★'.repeat(n) + '☆'.repeat(3 - n);
  }
  protected play(word: LocalWord): void {
    this.audio.playWord(word);
  }
}

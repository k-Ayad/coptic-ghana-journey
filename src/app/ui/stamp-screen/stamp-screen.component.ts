import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { Church, ServiceKind } from '../../core/models/church.model';
import { AwardResult } from '../../core/models/save.model';
import { AudioService } from '../../core/services/audio.service';
import { GameService } from '../../core/services/game.service';
import { SaveService } from '../../core/services/save.service';
import { MiniGameResult } from '../../minigames/minigame.types';
import { vibrate } from '../../minigames/shared/haptics';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';
import { StampArtComponent } from '../stamp-art/stamp-art.component';

export type StampAction = 'next' | 'ending' | 'back';

const SERVICE_NOUN: Record<ServiceKind, string> = {
  school: 'school',
  clinic: 'clinic',
  hospital: 'hospital',
  monastery: 'monastery',
  trainingCentre: 'training centre',
  deaconsSchool: 'deacons school',
  sundaySchool: 'Sunday school',
};

const stars = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);

/** After every game (spec §7.10): the stamp, stars, the three cards and what to do next. */
@Component({
  selector: 'app-stamp-screen',
  imports: [SheetFocusDirective, StampArtComponent],
  templateUrl: './stamp-screen.component.html',
  styleUrl: './stamp-screen.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StampScreenComponent implements OnInit {
  readonly church = input.required<Church>();
  readonly result = input.required<MiniGameResult>();
  readonly award = input.required<AwardResult>();
  readonly act = output<StampAction>();
  readonly again = output<void>();

  private readonly save = inject(SaveService);
  private readonly game = inject(GameService);
  protected readonly audio = inject(AudioService);

  /** Blocks a double tap: the first press wins. */
  private busy = false;
  protected readonly heard = signal(false);

  protected readonly total = this.game.churches.length;
  protected readonly count = this.save.stampCount;
  protected readonly best = computed(() => this.save.data().stamps[this.church().id]?.bestStars ?? 1);

  /** What the primary button does: next church, the ending (9th stamp), or back to the map. */
  protected readonly action = computed<StampAction>(() => {
    if (this.count() < this.total) return 'next';
    return this.award().isFirst ? 'ending' : 'back';
  });
  protected readonly next = computed(() => this.game.nextChurch(this.church().id));
  protected readonly primaryLabel = computed(() => {
    const a = this.action();
    const n = this.next();
    if (a === 'next' && n) return `Next: ${n.saintName}, ${n.city}`;
    return a === 'ending' ? 'See the ending' : 'Back to the map';
  });
  protected readonly eyebrow = computed(() =>
    this.award().isFirst
      ? `Stamp earned · ${this.count()} of ${this.total}`
      : `Played again · best ${stars(this.best())}`
  );
  protected readonly discovered = computed(() => {
    const nouns = [...new Set(this.church().services.map((s) => SERVICE_NOUN[s]))];
    return nouns.map((n) => `+1 ${n}`).join(' · ');
  });
  protected readonly earnedStars = computed(() => [1, 2, 3].map((n) => n <= this.result().stars));

  ngOnInit(): void {
    if (this.award().isFirst) {
      this.audio.play('thud');
      vibrate(20);
    }
  }

  protected primary(): void {
    if (this.busy) return;
    this.busy = true;
    this.act.emit(this.action());
  }

  protected replay(): void {
    if (this.busy) return;
    this.busy = true;
    this.again.emit();
  }

  /** Esc / Back on this screen acts like the primary button. */
  triggerPrimary(): void {
    this.primary();
  }

  protected playWord(): void {
    this.audio.playWord(this.church().word);
    this.heard.set(true);
  }
}

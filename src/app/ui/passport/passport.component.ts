import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GAME_CONFIG } from '../../core/config/game.config';
import { MILESTONES } from '../../core/data/milestones.data';
import { Church, LocalWord, ServiceKind } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { GameService } from '../../core/services/game.service';
import { SaveService } from '../../core/services/save.service';
import { SheetFocusDirective } from '../shared/sheet-focus.directive';
import { StampArtComponent } from '../stamp-art/stamp-art.component';
import { StampDetailComponent } from './stamp-detail.component';

type Tab = 'stamps' | 'journey' | 'discovered' | 'words';

const TABS: { id: Tab; label: string }[] = [
  { id: 'stamps', label: 'Stamps' },
  { id: 'journey', label: 'Journey' },
  { id: 'discovered', label: 'Discovered' },
  { id: 'words', label: 'Words' },
];

const DISCOVERED: { kind: ServiceKind; label: string }[] = [
  { kind: 'school', label: 'St. Mary Coptic Schools' },
  { kind: 'clinic', label: 'Clinics' },
  { kind: 'hospital', label: 'Hospital' },
  { kind: 'monastery', label: 'Monastery' },
];

const stars = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);

/** Ghana Passport (spec §8.2): stamps, the journey road, discovered services and words. */
@Component({
  selector: 'app-passport',
  imports: [SheetFocusDirective, StampArtComponent, StampDetailComponent],
  templateUrl: './passport.component.html',
  styleUrl: './passport.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PassportComponent {
  protected readonly game = inject(GameService);
  protected readonly audio = inject(AudioService);
  private readonly save = inject(SaveService);

  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('stamps');
  protected readonly maxStars = this.game.churches.length * 3;
  protected readonly totalStars = this.save.totalStars;
  protected readonly cocoaTotal = GAME_CONFIG.cocoaPodCount;
  protected readonly stars = stars;

  protected readonly stampRows = computed(() => {
    const data = this.save.data();
    return this.game.churches.map((church) => {
      const stamp = data.stamps[church.id];
      const visited = data.visited.includes(church.id);
      return {
        church,
        stamp,
        visited,
        status: stamp ? '' : visited ? 'Visited, game not played' : 'Not visited yet',
      };
    });
  });

  protected readonly road = computed(() => {
    const n = this.save.stampCount();
    return MILESTONES.map((m, i) => ({ ...m, number: i + 1, done: n >= m.at }));
  });
  protected readonly stampCount = this.save.stampCount;

  protected readonly discovered = computed(() => {
    const d = this.save.discovered();
    const visited = this.save.visited();
    return DISCOVERED.map(({ kind, label }) => ({
      label,
      count: d[kind].count,
      total: d[kind].total,
      percent: d[kind].total ? Math.round((d[kind].count / d[kind].total) * 100) : 0,
      churches: this.game.churches.filter((c) => c.services.includes(kind)).map((c) => ({ c, seen: visited.has(c.id) })),
    }));
  });
  protected readonly cocoaCount = computed(() => this.save.data().cocoa.length);
  protected readonly wordsHeard = computed(() => this.save.data().wordsHeard.length);

  protected readonly words = computed(() => {
    const data = this.save.data();
    return this.game.churches.map((c) => ({
      church: c,
      known: data.visited.includes(c.id),
      heard: data.wordsHeard.includes(c.word.id),
    }));
  });

  protected play(word: LocalWord): void {
    this.audio.playWord(word);
  }
  protected label(c: Church): string {
    return `${c.order}. ${c.saintName}`;
  }
}

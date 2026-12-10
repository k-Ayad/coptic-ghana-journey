import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { GameService } from '../../core/services/game.service';
import { YoutubeLiteComponent } from '../video/youtube-lite.component';
import { formatDuration } from '../../core/models/church-video';
import { SaveService } from '../../core/services/save.service';

type Tab = 'about' | 'game' | 'video';

/** What the player sees when visiting a church. Tabs appear only if the church has that content. */
@Component({
  selector: 'app-church-panel',
  imports: [YoutubeLiteComponent],
  templateUrl: './church-panel.component.html',
  styleUrl: './church-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChurchPanelComponent {
  protected readonly game = inject(GameService);
  protected readonly church = this.game.openChurch;
  private readonly save = inject(SaveService);
  protected readonly tab = signal<Tab>('about');
  /** Best stars for the open church (0 = no stamp yet). */
  protected readonly best = computed(() => {
    const c = this.church();
    return c ? this.save.data().stamps[c.id]?.bestStars ?? 0 : 0;
  });
  protected readonly bestText = computed(() => '★'.repeat(this.best()) + '☆'.repeat(3 - this.best()));
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');

  protected readonly video = computed(() => this.game.videoFor(this.church()));
  protected readonly videoTime = computed(() => formatDuration(this.video()?.durationSec));

  protected readonly tabs = computed(() => {
    const c = this.church();
    if (!c) return [];
    const tabs: { id: Tab; label: string }[] = [{ id: 'about', label: 'About' }];
    tabs.push({ id: 'game', label: 'Mini-game' }, { id: 'video', label: 'Video' });
    return tabs;
  });

  constructor() {
    // New church → back to the About tab, focus the sheet for keyboard/screen readers.
    effect(() => {
      if (this.church()) {
        this.tab.set('about');
        queueMicrotask(() => this.closeBtn()?.nativeElement.focus());
      }
    });
  }
}

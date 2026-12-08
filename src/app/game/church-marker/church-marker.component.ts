import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { churchAnchor } from '../../core/geo/church-anchor';
import { Church } from '../../core/models/church.model';

/**
 * A church on the map. Its art keeps a constant on-screen size at any zoom:
 * the world sets the CSS variable --ms (marker scale) on the <svg>.
 */
@Component({
  selector: 'g[appChurchMarker]',
  templateUrl: './church-marker.component.html',
  styleUrl: './church-marker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'church-marker',
    '[class.is-visited]': 'visited()',
    '[class.is-near]': 'near()',
    '[class.is-stamped]': 'stamped()',
    '[attr.transform]': 'transform()',
  },
})
export class ChurchMarkerComponent {
  readonly church = input.required<Church>();
  readonly visited = input(false);
  readonly near = input(false);
  /** Gold ring: the church has a stamp. */
  readonly stamped = input(false);
  /** Service badges, once their milestone is unlocked (spec §8.1). */
  readonly clinic = input(false);
  readonly school = input(false);

  protected readonly transform = computed(() => {
    const p = churchAnchor(this.church());
    return `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;
  });

  /** Label pill width from the text length (no DOM measuring). */
  protected readonly labelWidth = computed(() => this.church().shortName.length * 7.6 + 22);
}

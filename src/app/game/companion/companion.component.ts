import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The companion (spec §9.6): a Sunday-school child in a blue shirt and white
 * trousers, drawn like the deacon. The world scales it to ~85% and toggles
 * .is-walking / .face-left straight on the host (copied from the player's path).
 */
@Component({
  selector: 'g[appCompanion]',
  templateUrl: './companion.component.html',
  styleUrl: './companion.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'companion-art' },
})
export class CompanionComponent {}

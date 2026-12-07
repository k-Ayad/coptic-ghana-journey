import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The player: a young Coptic deacon in a white tonia with the red crossed
 * sash (orarion). Drawn in SVG with its feet at (0,0), about 66px tall.
 *
 * State is driven by CSS classes the render loop toggles directly
 * (no change detection per frame):
 *   .is-walking   → walk cycle
 *   .face-left    → mirrored
 */
@Component({
  selector: 'g[appCharacter]',
  templateUrl: './character.component.html',
  styleUrl: './character.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'character' },
})
export class CharacterComponent {}

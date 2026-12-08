import { Church } from '../models/church.model';
import { Point, project } from './projection';

/**
 * The ONE place that turns a church into a world-px point: real lat/lon
 * projected, plus the optional visual `mapNudge`. The marker, proximity check,
 * decor clearing, fast travel and guide arrow must all use this — never
 * project(church.position) directly.
 */
export function churchAnchor(church: Pick<Church, 'position' | 'mapNudge'>): Point {
  const p = project(church.position);
  const n = church.mapNudge;
  return n ? { x: p.x + n.dx, y: p.y + n.dy } : p;
}

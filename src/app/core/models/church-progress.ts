import { Church } from './church.model';

/**
 * "Next church" (spec §9.1): the lowest `order` church without a stamp,
 * excluding the current one. null when none is left.
 */
export function nextChurch(
  churches: readonly Church[],
  stamps: Record<string, unknown>,
  excludeId?: string | null
): Church | null {
  let best: Church | null = null;
  for (const c of churches) {
    if (c.id === excludeId || stamps[c.id]) continue;
    if (!best || c.order < best.order) best = c;
  }
  return best;
}

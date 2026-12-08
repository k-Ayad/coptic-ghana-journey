import { Point } from '../geo/projection';

/** Save shape and pure helpers (docs/GAME_DESIGN_SPEC.md §5). No Angular, no storage: easy to test. */

export const SAVE_VERSION = 2;
export const PLAYER_NAME_MAX = 24;

export type Stars = 1 | 2 | 3;

export interface StampRecord {
  firstAt: number;
  bestStars: Stars;
  plays: number;
}

export interface SaveDataV2 {
  version: 2;
  /** Last player position in world px, or null before the first walk. */
  player: Point | null;
  /** Churches whose arrival card was opened (= "discovered"). */
  visited: string[];
  /** churchId → record; key exists = stamp earned. */
  stamps: Record<string, StampRecord>;
  /** Word ids played at least once. */
  wordsHeard: string[];
  /** Cocoa pod ids collected. */
  cocoa: string[];
  /** Milestone ids whose unlock modal was shown. */
  milestonesSeen: string[];
  /** Churches whose arrival card auto-opened once. */
  arrivalSeen: string[];
  /** Church id for the guide arrow. */
  destination: string | null;
  /** Certificate name, ≤ 24 chars, trimmed. */
  playerName: string | null;
  endingSeen: boolean;
  settings: { sound: boolean };
}

export type SaveData = SaveDataV2;

/** v1 church id that was the single demo entry; replaced by st-mark-achimota. */
const LEGACY_IDS: Record<string, string> = { 'st-mark-accra': 'st-mark-achimota' };

export const freshSave = (): SaveData => ({
  version: SAVE_VERSION,
  player: null,
  visited: [],
  stamps: {},
  wordsHeard: [],
  cocoa: [],
  milestonesSeen: [],
  arrivalSeen: [],
  destination: null,
  playerName: null,
  endingSeen: false,
  settings: { sound: true },
});

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const strings = (v: unknown, legacy = false): string[] => {
  if (!Array.isArray(v)) return [];
  const out = v
    .filter((x): x is string => typeof x === 'string')
    .map((x) => (legacy ? LEGACY_IDS[x] ?? x : x));
  return [...new Set(out)];
};

const point = (v: unknown): Point | null =>
  isObj(v) && Number.isFinite(v['x']) && Number.isFinite(v['y'])
    ? { x: v['x'] as number, y: v['y'] as number }
    : null;

const isStars = (v: unknown): v is Stars => v === 1 || v === 2 || v === 3;

function stamps(v: unknown): Record<string, StampRecord> {
  const out: Record<string, StampRecord> = {};
  if (!isObj(v)) return out;
  for (const [id, r] of Object.entries(v)) {
    if (!isObj(r) || !isStars(r['bestStars']) || !Number.isFinite(r['firstAt'])) continue;
    const plays = Number.isInteger(r['plays']) && (r['plays'] as number) >= 1 ? (r['plays'] as number) : 1;
    out[id] = { firstAt: r['firstAt'] as number, bestStars: r['bestStars'], plays };
  }
  return out;
}

export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const name = v.trim().slice(0, PLAYER_NAME_MAX).trim();
  return name ? name : null;
}

/**
 * Turn whatever was stored into a valid v2 save.
 * v1 → v2 keeps `player` and `visited` (every other field gets its default).
 * Unknown / newer / missing version → fresh save. Malformed fields → their defaults.
 */
export function migrate(raw: unknown): SaveData {
  if (!isObj(raw)) return freshSave();
  const base = freshSave();
  switch (raw['version']) {
    case 1:
      return { ...base, player: point(raw['player']), visited: strings(raw['visited'], true) };
    case 2: {
      const settings = isObj(raw['settings']) ? raw['settings'] : {};
      return {
        ...base,
        player: point(raw['player']),
        visited: strings(raw['visited']),
        stamps: stamps(raw['stamps']),
        wordsHeard: strings(raw['wordsHeard']),
        cocoa: strings(raw['cocoa']),
        milestonesSeen: strings(raw['milestonesSeen']),
        arrivalSeen: strings(raw['arrivalSeen']),
        destination: typeof raw['destination'] === 'string' ? raw['destination'] : null,
        playerName: cleanName(raw['playerName']),
        endingSeen: raw['endingSeen'] === true,
        settings: { sound: typeof settings['sound'] === 'boolean' ? settings['sound'] : true },
      };
    }
    default:
      return freshSave();
  }
}

/** Parse the stored string (null, corrupt JSON, anything) into a valid save. Never throws. */
export function parseSave(raw: string | null): SaveData {
  if (!raw) return freshSave();
  try {
    return migrate(JSON.parse(raw));
  } catch {
    return freshSave();
  }
}

export interface AwardResult {
  isFirst: boolean;
  improved: boolean;
}

/**
 * Idempotent stamp award: creates the record (stars = result) if missing,
 * otherwise plays++ and bestStars = max. Returns a new save object.
 */
export function awardStamp(
  data: SaveData,
  churchId: string,
  stars: Stars,
  now: number
): { data: SaveData; result: AwardResult } {
  const old = data.stamps[churchId];
  if (!old) {
    return {
      data: { ...data, stamps: { ...data.stamps, [churchId]: { firstAt: now, bestStars: stars, plays: 1 } } },
      result: { isFirst: true, improved: false },
    };
  }
  const improved = stars > old.bestStars;
  const next: StampRecord = {
    ...old,
    plays: old.plays + 1,
    bestStars: improved ? stars : old.bestStars,
  };
  return { data: { ...data, stamps: { ...data.stamps, [churchId]: next } }, result: { isFirst: false, improved } };
}

/** Reset clears everything except settings. */
export function resetSave(data: SaveData): SaveData {
  return { ...freshSave(), settings: { ...data.settings } };
}

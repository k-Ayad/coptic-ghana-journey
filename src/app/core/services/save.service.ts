import { Injectable, computed, signal } from '@angular/core';
import { GAME_CONFIG } from '../config/game.config';
import { CHURCHES } from '../data/churches.data';
import { MILESTONES } from '../data/milestones.data';
import { Point } from '../geo/projection';
import { ServiceKind } from '../models/church.model';
import {
  AwardResult,
  SaveData,
  Stars,
  awardStamp,
  cleanName,
  parseSave,
  resetSave,
} from '../models/save.model';

export type { SaveData, StampRecord, Stars } from '../models/save.model';

const SERVICE_KINDS: ServiceKind[] = [
  'school',
  'clinic',
  'hospital',
  'monastery',
  'trainingCentre',
  'deaconsSchool',
  'sundaySchool',
];

/**
 * ONE versioned save for the whole game (no scattered localStorage keys).
 * Shape, migration and stamp logic are pure functions in models/save.model.ts;
 * this service holds the signal and talks to localStorage.
 * Bump GAME_CONFIG.storage.version + migrate() when the shape changes.
 */
@Injectable({ providedIn: 'root' })
export class SaveService {
  private readonly key = GAME_CONFIG.storage.key;
  private readonly _data = signal<SaveData>(this.load());
  private lastPositionWrite = 0;

  readonly data = this._data.asReadonly();
  readonly visited = computed(() => new Set(this._data().visited));
  readonly hasProgress = computed(() => {
    const d = this._data();
    return d.player !== null || d.visited.length > 0;
  });

  // ---- Derived (spec §5) ---------------------------------------------------
  readonly stampCount = computed(() => Object.keys(this._data().stamps).length);
  readonly totalStars = computed(() =>
    Object.values(this._data().stamps).reduce((sum, s) => sum + s.bestStars, 0)
  );
  /** Per ServiceKind: visited churches that have it, out of all churches that have it. */
  readonly discovered = computed(() => {
    const visited = this.visited();
    const out = {} as Record<ServiceKind, { count: number; total: number }>;
    for (const kind of SERVICE_KINDS) {
      const having = CHURCHES.filter((c) => c.services.includes(kind));
      out[kind] = { count: having.filter((c) => visited.has(c.id)).length, total: having.length };
    }
    return out;
  });
  readonly unlockedMilestones = computed(() => {
    const n = this.stampCount();
    return MILESTONES.filter((m) => n >= m.at);
  });

  constructor() {
    // Never lose the last position when the app is backgrounded or closed (mobile).
    const flush = () => this.persist();
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  /** Returns true the first time a church is visited. */
  markVisited(churchId: string): boolean {
    if (this.visited().has(churchId)) return false;
    this.update((d) => ({ ...d, visited: [...d.visited, churchId] }));
    return true;
  }

  /** Award (or replay) a stamp. Persists immediately. */
  awardStamp(churchId: string, stars: Stars, now = Date.now()): AwardResult {
    const { data, result } = awardStamp(this._data(), churchId, stars, now);
    this._data.set(data);
    this.persist();
    return result;
  }

  markWordHeard(wordId: string): void {
    this.addTo('wordsHeard', wordId);
  }
  collectPod(podId: string): void {
    this.addTo('cocoa', podId);
  }
  /**
   * DEV ONLY (called from the dev-mode debug helper): make these exactly the stamped churches,
   * and mark them visited / arrival-seen so the map is in a realistic state.
   */
  debugSetStamps(ids: readonly string[], now = Date.now()): void {
    this.update((d) => {
      const stamps: SaveData['stamps'] = {};
      for (const id of ids) stamps[id] = d.stamps[id] ?? { firstAt: now, bestStars: 3, plays: 1 };
      return {
        ...d,
        stamps,
        visited: [...new Set([...d.visited, ...ids])],
        arrivalSeen: [...new Set([...d.arrivalSeen, ...ids])],
      };
    });
  }
  markMilestoneSeen(milestoneId: string): void {
    this.addTo('milestonesSeen', milestoneId);
  }
  markArrivalSeen(churchId: string): void {
    this.addTo('arrivalSeen', churchId);
  }
  setDestination(churchId: string | null): void {
    this.update((d) => ({ ...d, destination: churchId }));
  }
  setPlayerName(name: string): void {
    this.update((d) => ({ ...d, playerName: cleanName(name) }));
  }
  setEndingSeen(): void {
    this.update((d) => ({ ...d, endingSeen: true }));
  }
  setSound(on: boolean): void {
    this.update((d) => ({ ...d, settings: { ...d.settings, sound: on } }));
  }

  /** Called every frame while walking — writes to storage only every so often. */
  updatePlayerPosition(p: Point, now: number): void {
    const d = this._data();
    d.player = { x: p.x, y: p.y }; // mutate in place: no signal churn per frame
    if (now - this.lastPositionWrite > GAME_CONFIG.positionSaveInterval) {
      this.lastPositionWrite = now;
      this.persist();
    }
  }

  /** Clears everything except settings. */
  reset(): void {
    this._data.update(resetSave);
    this.persist();
  }

  private addTo(field: 'wordsHeard' | 'cocoa' | 'milestonesSeen' | 'arrivalSeen', id: string): void {
    if (this._data()[field].includes(id)) return;
    this.update((d) => ({ ...d, [field]: [...d[field], id] }));
  }

  private update(fn: (d: SaveData) => SaveData): void {
    this._data.update(fn);
    this.persist();
  }

  private persist(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this._data()));
    } catch {
      /* storage full or blocked (private mode) — the game still works in memory */
    }
  }

  private load(): SaveData {
    try {
      return parseSave(localStorage.getItem(this.key));
    } catch {
      return parseSave(null); // localStorage itself threw
    }
  }
}

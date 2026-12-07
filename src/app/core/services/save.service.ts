import { Injectable, computed, signal } from '@angular/core';
import { GAME_CONFIG } from '../config/game.config';
import { Point } from '../geo/projection';

/**
 * ONE versioned save for the whole game (no scattered localStorage keys).
 * Add fields here and bump GAME_CONFIG.storage.version + migrate() when the
 * shape changes.
 */
export interface SaveData {
  version: number;
  /** Last player position in world px, or null before the first walk. */
  player: Point | null;
  /** Ids of churches the player has visited. */
  visited: string[];
}

const fresh = (): SaveData => ({
  version: GAME_CONFIG.storage.version,
  player: null,
  visited: [],
});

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
    this._data.update((d) => ({ ...d, visited: [...d.visited, churchId] }));
    this.persist();
    return true;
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

  reset(): void {
    this._data.set(fresh());
    this.persist();
  }

  private persist(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this._data()));
    } catch {
      /* storage full or blocked (private mode) — the game still works */
    }
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return fresh();
      return this.migrate(JSON.parse(raw));
    } catch {
      return fresh();
    }
  }

  private migrate(data: Partial<SaveData>): SaveData {
    if (data?.version !== GAME_CONFIG.storage.version) {
      // Future: transform older versions here instead of discarding them.
      return fresh();
    }
    return {
      ...fresh(),
      ...data,
      visited: Array.isArray(data.visited) ? data.visited : [],
    };
  }
}

import { InputSignal, OutputEmitterRef, Type } from '@angular/core';
import { Church } from '../core/models/church.model';

export type { MiniGameId } from '../core/models/church.model';

export interface MiniGameResult {
  /** false = the player left; no stamp. Every finished game reports true. */
  completed: boolean;
  stars: 1 | 2 | 3;
  score: number;
  durationMs: number;
  detail?: string;
}

/**
 * Every game component implements this; the host owns everything else.
 * Games own their own play state only. They never touch SaveService,
 * GameService or routing, and emit `finished` exactly once.
 */
export interface MiniGame {
  /** host → game: freeze loop, timers and audio scheduling while true. */
  paused: InputSignal<boolean>;
  church: InputSignal<Church>;
  /** game → host */
  finished: OutputEmitterRef<MiniGameResult>;
}

export type MiniGameLoader = () => Promise<Type<MiniGame>>;

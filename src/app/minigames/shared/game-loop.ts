import { GAME_CONFIG } from '../../core/config/game.config';

/**
 * requestAnimationFrame loop with a clamped dt and pause/resume.
 * While paused the tick is not called and time does not accumulate, so a long
 * pause (or a hidden tab) never turns into one big step on resume.
 */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private running = false;
  private paused = false;

  constructor(private readonly tick: (dtSeconds: number) => void) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, GAME_CONFIG.maxFrameDelta) : 0;
    this.last = now;
    if (!this.paused) this.tick(dt);
    this.raf = requestAnimationFrame(this.frame);
  };
}

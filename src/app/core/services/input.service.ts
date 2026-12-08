import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

export type GameAction = 'interact' | 'back';

const MOVE_KEYS: Record<string, [number, number]> = {
  w: [0, -1], arrowup: [0, -1],
  s: [0, 1], arrowdown: [0, 1],
  a: [-1, 0], arrowleft: [-1, 0],
  d: [1, 0], arrowright: [1, 0],
};

/**
 * Merges keyboard and on-screen joystick into one movement vector.
 * The game loop *pulls* from here each frame — no events, no change detection.
 */
@Injectable({ providedIn: 'root' })
export class InputService {
  private readonly pressed = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private joyActive = false;

  /** Touch-first device? Decided by capability, not by screen width. */
  readonly isTouch = signal(matchMedia('(pointer: coarse)').matches);
  readonly actions$ = new Subject<GameAction>();

  constructor() {
    addEventListener('keydown', (e) => this.onKeyDown(e));
    addEventListener('keyup', (e) => this.pressed.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.clear());
    // Hybrid devices (touch laptops): follow whatever was used last.
    addEventListener('pointerdown', (e) => this.isTouch.set(e.pointerType === 'touch'), {
      capture: true,
      passive: true,
    });
  }

  setJoystick(x: number, y: number, active: boolean): void {
    this.joyX = x;
    this.joyY = y;
    this.joyActive = active;
  }

  /** Movement direction, magnitude 0..1. */
  readVector(out: { x: number; y: number }): void {
    if (this.joyActive) {
      out.x = this.joyX;
      out.y = this.joyY;
      return;
    }
    let x = 0, y = 0;
    for (const k of this.pressed) {
      const dir = MOVE_KEYS[k];
      if (dir) { x += dir[0]; y += dir[1]; }
    }
    const len = Math.hypot(x, y);
    out.x = len ? x / len : 0;
    out.y = len ? y / len : 0;
  }

  clear(): void {
    this.pressed.clear();
    this.setJoystick(0, 0, false);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable]')) return;

    const key = e.key.toLowerCase();
    // Holding Esc / E must not toggle layers or re-fire interact.
    if (e.repeat && (key === 'escape' || key === 'e' || key === 'enter')) return;
    if (MOVE_KEYS[key]) {
      e.preventDefault();
      this.pressed.add(key);
      this.isTouch.set(false);
    } else if (key === 'e' || key === 'enter') {
      // Let Enter activate focused buttons normally.
      if (key === 'enter' && target?.closest('button')) return;
      this.actions$.next('interact');
    } else if (key === 'escape') {
      this.actions$.next('back');
    }
  }
}

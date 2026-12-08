import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { GAME_CONFIG } from '../../core/config/game.config';
import { GameService } from '../../core/services/game.service';
import { InputService } from '../../core/services/input.service';
import { TAP_MAX_MOVE_PX, isTap } from './tap';

/**
 * Floating joystick: press anywhere on the map and drag.
 * Works in portrait and landscape, with touch, pen or mouse.
 *
 * A short press that barely moves is a TAP (emitted, spec §9.3), never a walk:
 * the joystick only engages once the finger has moved past the tap slop.
 *
 * Uses pointer events + pointer capture (tracks one pointerId, so a second
 * finger can't hijack it) and writes styles directly — listeners are added
 * by hand so moves never trigger change detection.
 */
@Component({
  selector: 'app-joystick',
  template: `<div #base class="base" aria-hidden="true"><div #knob class="knob"></div></div>`,
  styleUrl: './joystick.component.scss',
  host: { '[class.is-locked]': 'game.movementLocked()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JoystickComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly input = inject(InputService);
  private readonly game = inject(GameService);
  private readonly base = viewChild.required<ElementRef<HTMLElement>>('base');
  private readonly knob = viewChild.required<ElementRef<HTMLElement>>('knob');

  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private rect?: DOMRect;
  private downAt = 0;
  private downX = 0;
  private downY = 0;
  private maxMove = 0;
  private engaged = false;

  /** A tap (client px) — the map decides what it hit. Never starts walking. */
  readonly tapped = output<{ x: number; y: number }>();

  ngAfterViewInit(): void {
    const el = this.host.nativeElement;
    el.style.setProperty('--r', `${GAME_CONFIG.joystickRadius}px`);
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('lostpointercapture', this.onUp);
  }

  ngOnDestroy(): void {
    const el = this.host.nativeElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    el.removeEventListener('lostpointercapture', this.onUp);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (this.pointerId !== null || this.game.movementLocked()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    const el = this.host.nativeElement;
    el.setPointerCapture(e.pointerId);
    this.pointerId = e.pointerId;
    this.rect = el.getBoundingClientRect();
    this.originX = e.clientX - this.rect.left;
    this.originY = e.clientY - this.rect.top;

    this.downAt = performance.now();
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.maxMove = 0;
    this.engaged = false; // the stick appears and engages only after the tap slop
  };

  private engage(): void {
    this.engaged = true;
    const base = this.base().nativeElement;
    base.style.transform = `translate3d(${this.originX}px, ${this.originY}px, 0)`;
    base.classList.add('on');
    this.knob().nativeElement.style.transform = 'translate3d(0,0,0)';
    this.input.setJoystick(0, 0, true);
  }

  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId || !this.rect) return;
    this.maxMove = Math.max(this.maxMove, Math.hypot(e.clientX - this.downX, e.clientY - this.downY));
    if (!this.engaged) {
      if (this.maxMove < TAP_MAX_MOVE_PX) return; // still within tap slop: no walking
      this.engage();
    }
    const R = GAME_CONFIG.joystickRadius;
    const dx = e.clientX - this.rect.left - this.originX;
    const dy = e.clientY - this.rect.top - this.originY;
    const len = Math.hypot(dx, dy);
    const clamped = Math.min(len, R);
    const ux = len ? dx / len : 0;
    const uy = len ? dy / len : 0;

    this.knob().nativeElement.style.transform = `translate3d(${ux * clamped}px, ${uy * clamped}px, 0)`;

    const dz = GAME_CONFIG.joystickDeadZone;
    const norm = clamped / R;
    const strength = norm < dz ? 0 : (norm - dz) / (1 - dz);
    this.input.setJoystick(ux * strength, uy * strength, true);
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.base().nativeElement.classList.remove('on');
    this.input.setJoystick(0, 0, false);
    const wasEngaged = this.engaged;
    this.engaged = false;
    if (e.type === 'pointerup' && !wasEngaged && isTap(performance.now() - this.downAt, this.maxMove)) {
      this.tapped.emit({ x: e.clientX, y: e.clientY });
    }
  };
}

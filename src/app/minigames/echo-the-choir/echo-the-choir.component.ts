import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService, Voice } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { vibrate, vibrateError } from '../shared/haptics';
import { mulberry32 } from '../shared/rng';
import { ECHO } from './echo.config';

type Phase = 'lead' | 'playback' | 'input' | 'wrong' | 'next' | 'finale' | 'done';

const PADS: { voice: Voice; name: string; key: string }[] = [
  { voice: 'cymbals', name: 'Cymbals', key: 'A' },
  { voice: 'triangle', name: 'Triangle', key: 'S' },
  { voice: 'drum', name: 'Drum', key: 'D' },
];

/**
 * Echo the Choir (St. Mark): a memory game. Three pads play a phrase, the
 * player echoes it; five rounds add one beat each. All timing is dt-based, so
 * pausing freezes everything. Signals change only on discrete events (a note,
 * a tap), never per frame.
 */
@Component({
  selector: 'app-echo-the-choir',
  templateUrl: './echo-the-choir.component.html',
  styleUrl: './echo-the-choir.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-phase]': 'phase()',
    '[attr.data-round]': 'round()',
    '[attr.data-mistakes]': 'mistakes()',
  },
})
export class EchoTheChoirComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pads = PADS;
  protected readonly dots = Array.from({ length: ECHO.rounds }, (_, i) => i + 1);
  protected readonly round = signal(1);
  protected readonly phase = signal<Phase>('lead');
  protected readonly lit = signal(-1);
  protected readonly shake = signal(-1);
  protected readonly hint = signal(-1);
  protected readonly mistakes = signal(0);
  protected readonly label = computed(() => {
    switch (this.phase()) {
      case 'input': return 'Your turn';
      case 'wrong': return 'Not quite. Listen again';
      case 'next': return 'Well played!';
      case 'finale':
      case 'done': return 'The full choir phrase!';
      default: return 'Listen…';
    }
  });

  private readonly rand = mulberry32((Math.random() * 2 ** 32) >>> 0);
  private readonly seq: number[] = [];
  private readonly loop = new GameLoop((dt) => this.tick(dt * 1000));
  private t = 0;
  private elapsed = 0;
  private noteIdx = 0;
  private inputIdx = 0;
  private roundMistakes = 0;
  private litTimer = 0;
  private shakeTimer = 0;
  private emitted = false;

  constructor() {
    effect(() => this.loop.setPaused(this.paused()));
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const pad = ECHO.keys[e.key.toLowerCase()];
      if (pad !== undefined) this.tap(pad);
    };
    addEventListener('keydown', onKey);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      this.loop.stop();
    });
  }

  ngOnInit(): void {
    for (let i = 0; i < ECHO.startLength; i++) this.seq.push(this.randomPad());
    this.loop.start();
  }

  // ---- Input -----------------------------------------------------------------

  protected onPointer(pad: number, e: PointerEvent): void {
    e.preventDefault();
    this.tap(pad);
  }

  /** Enter / Space on a focused pad (a real click has detail > 0 and was already handled). */
  protected onClick(pad: number, e: MouseEvent): void {
    if (e.detail === 0) this.tap(pad);
  }

  private tap(pad: number): void {
    if (this.paused() || this.phase() !== 'input') return;
    this.flash(pad, ECHO.tapLitMs);
    if (pad === this.seq[this.inputIdx]) {
      vibrate(ECHO.hapticMs);
      this.inputIdx++;
      if (this.inputIdx === this.seq.length) {
        this.hint.set(-1);
        this.go(this.round() < ECHO.rounds ? 'next' : 'finale');
        this.noteIdx = 0;
      } else {
        this.updateHint();
      }
      return;
    }
    // Wrong pad: a gentle buzz, the pad shakes, the same phrase plays again.
    this.mistakes.update((n) => n + 1);
    this.roundMistakes++;
    this.audio.play('buzz');
    vibrateError();
    this.shake.set(pad);
    this.shakeTimer = ECHO.shakeMs;
    this.hint.set(-1);
    this.go('wrong');
  }

  // ---- Loop ------------------------------------------------------------------

  private tick(ms: number): void {
    this.elapsed += ms;
    this.t += ms;
    if (this.litTimer > 0 && (this.litTimer -= ms) <= 0) this.lit.set(-1);
    if (this.shakeTimer > 0 && (this.shakeTimer -= ms) <= 0) this.shake.set(-1);

    switch (this.phase()) {
      case 'lead':
        if (this.t >= ECHO.leadInMs) {
          this.go('playback');
          this.noteIdx = 0;
        }
        break;
      case 'playback': {
        const gap = this.noteGap();
        while (this.noteIdx < this.seq.length && this.t >= this.noteIdx * gap) {
          this.flash(this.seq[this.noteIdx], Math.min(gap * ECHO.litFraction, ECHO.litMaxMs));
          this.noteIdx++;
        }
        if (this.noteIdx >= this.seq.length && this.t >= this.seq.length * gap) {
          this.inputIdx = 0;
          this.go('input');
          this.updateHint();
        }
        break;
      }
      case 'wrong':
        if (this.t >= ECHO.wrongReplayMs) this.go('lead');
        break;
      case 'next':
        if (this.t >= ECHO.betweenRoundsMs) {
          this.round.update((r) => r + 1);
          this.seq.push(this.randomPad());
          this.roundMistakes = 0;
          this.go('lead');
        }
        break;
      case 'finale': {
        while (this.noteIdx < this.seq.length && this.t >= this.noteIdx * ECHO.finaleNoteMs) {
          this.playFinaleNote(this.noteIdx++);
        }
        if (this.noteIdx >= this.seq.length && this.t >= this.seq.length * ECHO.finaleNoteMs + ECHO.finaleEndMs) {
          this.go('done');
          this.finish();
        }
        break;
      }
    }
  }

  private go(phase: Phase): void {
    this.t = 0;
    this.phase.set(phase);
  }

  private flash(pad: number, ms: number): void {
    this.lit.set(pad);
    this.litTimer = ms;
    this.audio.play(PADS[pad].voice);
  }

  /** The finale: all three pads ring together, the triangle climbing a scale. */
  private playFinaleNote(i: number): void {
    this.lit.set(this.seq[i]);
    this.litTimer = ECHO.finaleNoteMs * 0.8;
    this.audio.play('cymbals');
    this.audio.play('drum');
    this.audio.play('triangle', ECHO.finaleSemitones[i % ECHO.finaleSemitones.length]);
  }

  private noteGap(): number {
    const base = ECHO.noteMs[this.round() - 1];
    return this.assist() ? base * ECHO.assistSlow : base;
  }

  private assist(): boolean {
    return this.roundMistakes >= ECHO.assistMistakes;
  }

  /** Assist: after 3 mistakes in a round the next pad glows faintly while you input. */
  private updateHint(): void {
    this.hint.set(this.assist() ? this.seq[this.inputIdx] : -1);
  }

  private randomPad(): number {
    return Math.floor(this.rand() * PADS.length);
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.loop.stop();
    const m = this.mistakes();
    this.finished.emit({
      completed: true,
      stars: m === 0 ? 3 : m <= ECHO.twoStarMaxMistakes ? 2 : 1,
      score: Math.max(0, ECHO.rounds * ECHO.scorePerRound - m * ECHO.scorePerMistake),
      durationMs: Math.round(this.elapsed),
      detail: `${m} mistake${m === 1 ? '' : 's'}`,
    });
  }
}

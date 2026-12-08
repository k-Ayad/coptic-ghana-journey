import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { Church } from '../../core/models/church.model';
import { AudioService } from '../../core/services/audio.service';
import { MiniGame, MiniGameResult } from '../minigame.types';
import { GameLoop } from '../shared/game-loop';
import { vibrate, vibrateError } from '../shared/haptics';
import { mulberry32 } from '../shared/rng';
import { MATTHEW } from './matthew.config';
import { Order, hintFor, isLocked, shuffle, solved, starsFor, swap } from './matthew.engine';

type Phase = 'play' | 'swap' | 'scroll' | 'done';

/** "peacemakers:" is too wide for a 72 px coin at 13 px, so it may break after "peace". */
const SOFT = (w: string) => w.replace('peacemakers', 'peace­makers');

/**
 * Matthew's Table (St. Mathew): swap the coins until the verse is in order.
 * Rules are pure functions in matthew.engine.ts. Timers (swap arc, word
 * highlights) run on the dt loop, so pausing freezes them; speech is paused too.
 */
@Component({
  selector: 'app-matthews-table',
  templateUrl: './matthews-table.component.html',
  styleUrl: './matthews-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.paused]': 'paused()',
    '[attr.data-phase]': 'phase()',
    '[attr.data-moves]': 'moves()',
    '[attr.data-order]': 'order().join(",")',
  },
})
export class MatthewsTableComponent implements MiniGame, OnInit {
  readonly paused = input.required<boolean>();
  readonly church = input.required<Church>();
  readonly finished = output<MiniGameResult>();

  private readonly audio = inject(AudioService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly words = MATTHEW.coins;
  protected readonly reference = MATTHEW.reference;
  protected readonly verseWords = MATTHEW.coins.join(' ').split(' ');
  protected readonly slots = Array.from({ length: MATTHEW.coins.length }, (_, i) => i);
  protected readonly soft = SOFT;
  /** order()[slot] = coin in that slot. */
  protected readonly order = signal<Order>([]);
  protected readonly selected = signal(-1);
  protected readonly focus = signal(0);
  protected readonly kbd = signal(false);
  protected readonly moves = signal(0);
  protected readonly phase = signal<Phase>('play');
  protected readonly shake = signal(-1);
  protected readonly lit = signal(-1);
  protected readonly swapping = signal<[number, number] | null>(null);
  /** Assist hint: the coin to move and the slot it belongs in. */
  protected readonly hint = computed(() =>
    this.moves() >= MATTHEW.assistAfterMoves && this.phase() === 'play' ? hintFor(this.order()) : null,
  );
  protected readonly hintArrow = computed(() => {
    const h = this.hint();
    if (!h) return '';
    const dc = (h.target % MATTHEW.cols) - (h.slot % MATTHEW.cols);
    const dr = Math.floor(h.target / MATTHEW.cols) - Math.floor(h.slot / MATTHEW.cols);
    return Math.abs(dc) >= Math.abs(dr) ? (dc > 0 ? '→' : '←') : dr > 0 ? '↓' : '↑';
  });
  protected readonly label = computed(() => {
    switch (this.phase()) {
      case 'scroll':
      case 'done': return 'The verse in order!';
      default: return this.selected() >= 0 ? 'Tap another coin to swap' : 'Tap two coins to swap them';
    }
  });
  protected readonly spoken = signal(false);
  /** slotOf()[coin] = the slot that coin sits in, as grid column and row. */
  protected readonly pos = computed(() => {
    const at: { s: number; c: number; r: number }[] = [];
    this.order().forEach((coin, slot) => (at[coin] = { s: slot, c: slot % MATTHEW.cols, r: Math.floor(slot / MATTHEW.cols) }));
    return at;
  });

  private readonly loop = new GameLoop((dt) => this.tick(dt * 1000));
  private tasks: { t: number; fn: () => void }[] = [];
  private elapsed = 0;
  private emitted = false;
  private utter: SpeechSynthesisUtterance | null = null;

  constructor() {
    effect(() => {
      const p = this.paused();
      this.loop.setPaused(p);
      if (this.utter && typeof speechSynthesis !== 'undefined') {
        if (p) speechSynthesis.pause();
        else speechSynthesis.resume();
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || this.phase() === 'scroll' || this.phase() === 'done') return;
      const k = e.key;
      const cols = MATTHEW.cols;
      const i = this.focus();
      let next = i;
      if (k === 'ArrowLeft') next = i % cols > 0 ? i - 1 : i;
      else if (k === 'ArrowRight') next = i % cols < cols - 1 ? i + 1 : i;
      else if (k === 'ArrowUp') next = i >= cols ? i - cols : i;
      else if (k === 'ArrowDown') next = i + cols < this.slots.length ? i + cols : i;
      else if (k === 'Enter' && !e.repeat) {
        if ((e.target as HTMLElement | null)?.closest?.('button')) return;
        this.kbd.set(true);
        this.pick(i);
        e.preventDefault();
        return;
      } else return;
      this.focus.set(next);
      this.kbd.set(true);
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    this.destroyRef.onDestroy(() => {
      removeEventListener('keydown', onKey);
      this.loop.stop();
      if (this.utter && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    });
  }

  ngOnInit(): void {
    this.order.set(shuffle(MATTHEW.coins.length, mulberry32((Math.random() * 2 ** 32) >>> 0)));
    this.loop.start();
  }

  // ---- Input -------------------------------------------------------------------

  protected onPointer(slot: number, e: PointerEvent): void {
    e.preventDefault();
    this.focus.set(slot);
    this.kbd.set(false);
    this.pick(slot);
  }

  /** Enter / Space on a focused coin (a real click has detail > 0 and was already handled). */
  protected onClick(slot: number, e: MouseEvent): void {
    if (e.detail === 0) {
      this.focus.set(slot);
      this.pick(slot);
    }
  }

  protected isLocked(slot: number): boolean {
    return isLocked(this.order(), slot);
  }

  private pick(slot: number): void {
    if (this.paused() || this.phase() !== 'play') return;
    const o = this.order();
    if (isLocked(o, slot)) {
      // Locked coins can't be selected: a gentle nudge, no penalty.
      this.shake.set(slot);
      this.audio.play('buzz');
      vibrateError();
      this.after(380, () => this.shake() === slot && this.shake.set(-1));
      return;
    }
    const sel = this.selected();
    if (sel < 0) {
      this.selected.set(slot);
      this.audio.blip(520, 0.05);
      return;
    }
    if (sel === slot) {
      this.selected.set(-1);
      return;
    }
    this.doSwap(sel, slot);
  }

  private doSwap(a: number, b: number): void {
    this.phase.set('swap');
    this.selected.set(-1);
    this.moves.update((n) => n + 1);
    this.swapping.set([a, b]);
    this.audio.blip(660, 0.08);
    vibrate(MATTHEW.hapticMs);
    // The order changes at once; the coins glide to their new slots over 240 ms.
    this.order.set(swap(this.order(), a, b));
    this.after(MATTHEW.swapMs, () => {
      this.swapping.set(null);
      const o = this.order();
      if (o[a] === a || o[b] === b) {
        this.audio.play('chime', o[a] === a && o[b] === b ? 4 : 0);
        vibrate(MATTHEW.hapticMs);
      }
      if (solved(o)) this.solve();
      else this.phase.set('play');
    });
  }

  // ---- Solved: the scroll ---------------------------------------------------------

  private solve(): void {
    this.phase.set('scroll');
    this.audio.play('chime', 12);
    const english = this.pickEnglishVoice();
    if (english && this.audio.soundOn()) this.speak(english);
    else this.highlightWords();
  }

  private pickEnglishVoice(): SpeechSynthesisVoice | null {
    try {
      if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return null;
      return speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;
    } catch {
      return null;
    }
  }

  /** Read the verse aloud (rate 0.9). If speech stalls or errors, the highlight fallback takes over. */
  private speak(voice: SpeechSynthesisVoice): void {
    try {
      const u = new SpeechSynthesisUtterance(`${MATTHEW.coins.join(' ')} ${MATTHEW.reference.replace(':', ' verse ')}`);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = MATTHEW.speechRate;
      this.utter = u;
      this.spoken.set(true);
      let ended = false;
      const done = () => {
        if (ended) return;
        ended = true;
        this.utter = null;
        this.after(MATTHEW.holdAfterMs, () => this.finish());
      };
      u.onend = done;
      u.onerror = () => {
        if (ended) return;
        this.utter = null;
        this.spoken.set(false);
        ended = true;
        this.highlightWords();
      };
      // Highlight along as well, so the words are followed even if audio is quiet.
      this.after(MATTHEW.speechMaxMs, done);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      this.highlightWords(false);
    } catch {
      this.spoken.set(false);
      this.highlightWords();
    }
  }

  /** No speech: the words light up one at a time, 350 ms each. */
  private highlightWords(finishAfter = true): void {
    const n = this.verseWords.length;
    for (let i = 0; i < n; i++) this.after(MATTHEW.wordMs * (i + 1), () => this.lit.set(i));
    if (finishAfter) this.after(MATTHEW.wordMs * n + MATTHEW.holdAfterMs, () => this.finish());
  }

  // ---- Loop --------------------------------------------------------------------

  private after(ms: number, fn: () => void): void {
    this.tasks.push({ t: ms, fn });
  }

  private tick(ms: number): void {
    this.elapsed += ms;
    if (this.tasks.length === 0) return;
    const due: { t: number; fn: () => void }[] = [];
    this.tasks = this.tasks.filter((k) => {
      k.t -= ms;
      if (k.t > 0) return true;
      due.push(k);
      return false;
    });
    due.sort((a, b) => a.t - b.t).forEach((k) => k.fn());
  }

  private finish(): void {
    if (this.emitted) return;
    this.emitted = true;
    this.phase.set('done');
    this.loop.stop();
    if (this.utter && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.utter = null;
    const m = this.moves();
    this.finished.emit({
      completed: true,
      stars: starsFor(m),
      score: Math.max(0, MATTHEW.coins.length * MATTHEW.scorePerCoin - Math.max(0, m - MATTHEW.threeStarMoves) * MATTHEW.scorePerExtraMove),
      durationMs: Math.round(this.elapsed),
      detail: `${m} move${m === 1 ? '' : 's'}`,
    });
  }

}

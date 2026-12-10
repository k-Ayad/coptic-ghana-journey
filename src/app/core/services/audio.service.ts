import { Injectable, computed, inject } from '@angular/core';
import { SaveService } from './save.service';

export type Voice = 'cymbals' | 'triangle' | 'drum' | 'buzz' | 'thud' | 'chime';

/**
 * Shared by the map and (later) the games. One AudioContext, created lazily on
 * the first user gesture. Respects settings.sound. If audio is blocked or
 * fails, everything continues silently with no errors.
 */
@Injectable({ providedIn: 'root' })
export class AudioService {
  private readonly save = inject(SaveService);
  private ctx: AudioContext | null = null;
  private unlocked = false;
  /** Held while the video viewer is open: nothing else may resume the context. */
  private videoHold = false;

  readonly soundOn = computed(() => this.save.data().settings.sound);

  constructor() {
    const unlock = () => this.unlock();
    addEventListener('pointerdown', unlock, { capture: true, passive: true });
    addEventListener('keydown', unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') this.safe(() => this.ctx?.suspend());
      else if (this.soundOn() && !this.videoHold) this.safe(() => this.ctx?.resume());
    });
  }

  /** Video viewer opened: silence game sound. Resume only via resumeAfterVideo(). */
  suspendForVideo(): void {
    this.videoHold = true;
    this.safe(() => this.ctx?.suspend());
  }

  /** Video viewer closed (its close path only): resume if sound is on. */
  resumeAfterVideo(): void {
    this.videoHold = false;
    if (this.soundOn() && document.visibilityState === 'visible') this.safe(() => this.ctx?.resume());
  }

  /** Create / resume the context. Must run inside a user gesture. */
  unlock(): void {
    this.safe(() => {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended' && !this.videoHold) void this.ctx.resume().catch(() => undefined);
      this.unlocked = true;
    });
  }

  setSound(on: boolean): void {
    this.save.setSound(on);
    if (on) {
      this.unlock();
      this.blip(660, 0.12);
    } else {
      this.safe(() => this.ctx?.suspend());
    }
  }

  /** Short synthesized tone (UI feedback). No-op when muted or not yet unlocked. */
  blip(freq = 660, seconds = 0.12): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.soundOn()) return;
    this.safe(() => {
      void ctx.resume().catch(() => undefined);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    });
  }

  /**
   * Synthesized voices (no audio files, nothing copyrighted). `semitones`
   * shifts the pitched voices. No-op when muted or not yet unlocked.
   */
  play(voice: Voice, semitones = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.soundOn()) return;
    this.safe(() => {
      void ctx.resume().catch(() => undefined);
      const t = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      const env = (peak: number, seconds: number) => {
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(peak, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      };
      const osc = (type: OscillatorType, from: number, to: number, seconds: number) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(from, t);
        if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + seconds);
        o.connect(gain);
        o.start(t);
        o.stop(t + seconds + 0.03);
      };
      const k = 2 ** (semitones / 12);
      switch (voice) {
        case 'cymbals': {
          // Short filtered noise burst.
          const len = Math.floor(ctx.sampleRate * 0.25);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 6000;
          src.connect(hp).connect(gain);
          env(0.22, 0.25);
          src.start(t);
          break;
        }
        case 'triangle': env(0.2, 0.8); osc('sine', 2100 * k, 2100 * k, 0.8); break;
        case 'drum': env(0.4, 0.3); osc('sine', 110, 70, 0.3); break;
        case 'buzz': env(0.12, 0.25); osc('sawtooth', 90, 80, 0.25); break;
        case 'thud': env(0.45, 0.22); osc('sine', 80, 40, 0.22); break;
        case 'chime': env(0.18, 0.5); osc('sine', 880 * k, 880 * k, 0.5); break;
      }
    });
  }

  /** Tro-tro engine hum for fast travel (spec §9.5): a low rumble that rises and fades. No-op when muted. */
  engineHum(seconds = 0.9): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.soundOn()) return;
    this.safe(() => {
      void ctx.resume().catch(() => undefined);
      const t = ctx.currentTime;
      const gain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.15);
      gain.gain.setValueAtTime(0.09, t + seconds - 0.25);
      gain.gain.linearRampToValueAtTime(0.0001, t + seconds);
      lp.connect(gain).connect(ctx.destination);
      const wobble = ctx.createOscillator(); // engine "put-put"
      const wobbleGain = ctx.createGain();
      wobble.frequency.value = 17;
      wobbleGain.gain.value = 0.04;
      wobble.connect(wobbleGain).connect(gain.gain);
      wobble.start(t);
      wobble.stop(t + seconds + 0.05);
      for (const [f0, f1, type] of [[62, 80, 'sawtooth'], [93, 118, 'square']] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.linearRampToValueAtTime(f1, t + seconds);
        o.connect(lp);
        o.start(t);
        o.stop(t + seconds + 0.05);
      }
    });
  }

  /**
   * Time source for rhythm games: AudioContext.currentTime (ms) while the context is
   * running, otherwise performance.now() (locked, suspended, muted or unsupported).
   */
  clockReading(): { ms: number; audio: boolean } {
    const ctx = this.ctx;
    if (ctx && this.unlocked && ctx.state === 'running') return { ms: ctx.currentTime * 1000, audio: true };
    return { ms: performance.now(), audio: false };
  }

  /** Soft woodblock click. atMs is on the audio timeline (see clockReading); omitted = now. */
  woodblock(atMs?: number, accent = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.soundOn() || ctx.state !== 'running') return;
    this.safe(() => {
      const t = Math.max(ctx.currentTime, atMs === undefined ? 0 : atMs / 1000);
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.34 : 0.26, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(accent ? 1100 : 880, t);
      o.frequency.exponentialRampToValueAtTime(accent ? 700 : 560, t + 0.06);
      o.connect(gain);
      o.start(t);
      o.stop(t + 0.09);
    });
  }

  /** Play an optional recorded file from public/ — only on tap, never automatically. */
  playFile(path: string, onPlayed?: () => void): void {
    if (!this.soundOn()) return;
    this.safe(() => {
      const el = new Audio(path);
      el.addEventListener('error', () => undefined);
      void el.play().then(onPlayed, () => undefined);
    });
  }

  /** Play a word's recording (if the file is set) and remember it was heard. */
  playWord(word: { id: string; audio?: string }): void {
    if (!word.audio) return;
    this.playFile(word.audio, () => this.save.markWordHeard(word.id));
  }

  private safe(fn: () => unknown): void {
    try {
      const r = fn();
      if (r instanceof Promise) r.catch(() => undefined);
    } catch {
      /* blocked or unsupported: carry on silently */
    }
  }
}

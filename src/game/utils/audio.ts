import type { GameSoundId } from '../../types/game';

/**
 * Lightweight Web Audio synthesizer for crisp RTS feedback.
 * Zero external audio assets needed. Respects browser autoplay unlock and mute state.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed = new Map<GameSoundId, number>();

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(sound: GameSoundId): void {
    const nowMs = performance.now();
    const minInterval = sound === 'hit' ? 95 : sound === 'deposit' ? 140 : sound === 'unit_death' ? 110 : 50;
    const prev = this.lastPlayed.get(sound) ?? 0;
    if (nowMs - prev < minInterval) return;
    this.lastPlayed.set(sound, nowMs);

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;

    switch (sound) {
      case 'select':
        this.tone(ctx, 'triangle', 520, 680, 0.055, 0.06, t);
        break;
      case 'command':
        this.tone(ctx, 'sine', 420, 560, 0.075, 0.055, t);
        break;
      case 'hit':
        this.tone(ctx, 'sawtooth', 165, 72, 0.06, 0.045, t);
        break;
      case 'deposit':
        this.tone(ctx, 'sine', 640, 860, 0.07, 0.035, t);
        break;
      case 'build_start':
        this.tone(ctx, 'triangle', 260, 390, 0.1, 0.06, t);
        break;
      case 'build_complete':
        this.tone(ctx, 'triangle', 392, 523, 0.1, 0.07, t);
        this.tone(ctx, 'triangle', 523, 659, 0.14, 0.07, t + 0.09);
        break;
      case 'train_complete':
        this.tone(ctx, 'sine', 480, 640, 0.08, 0.05, t);
        this.tone(ctx, 'sine', 640, 760, 0.09, 0.05, t + 0.07);
        break;
      case 'raid_alert':
        this.tone(ctx, 'sawtooth', 220, 185, 0.18, 0.07, t);
        this.tone(ctx, 'sawtooth', 220, 165, 0.24, 0.08, t + 0.2);
        break;
      case 'unit_death':
        this.tone(ctx, 'triangle', 240, 85, 0.12, 0.05, t);
        break;
      case 'victory':
        this.tone(ctx, 'triangle', 392, 392, 0.14, 0.09, t);
        this.tone(ctx, 'triangle', 523, 523, 0.14, 0.09, t + 0.13);
        this.tone(ctx, 'triangle', 659, 659, 0.18, 0.09, t + 0.26);
        this.tone(ctx, 'triangle', 784, 784, 0.32, 0.1, t + 0.42);
        break;
      case 'defeat':
        this.tone(ctx, 'sawtooth', 280, 240, 0.2, 0.07, t);
        this.tone(ctx, 'sawtooth', 220, 175, 0.24, 0.07, t + 0.2);
        this.tone(ctx, 'sawtooth', 165, 110, 0.38, 0.08, t + 0.42);
        break;
      case 'error':
        this.tone(ctx, 'square', 175, 140, 0.09, 0.04, t);
        break;
      case 'web':
        this.tone(ctx, 'sine', 620, 290, 0.14, 0.04, t);
        break;
      case 'acid':
        this.tone(ctx, 'triangle', 540, 210, 0.11, 0.04, t);
        break;
      case 'tech_complete':
        this.tone(ctx, 'sine', 523, 659, 0.11, 0.07, t);
        this.tone(ctx, 'sine', 659, 784, 0.12, 0.07, t + 0.09);
        this.tone(ctx, 'triangle', 784, 1046, 0.22, 0.08, t + 0.19);
        break;
      case 'weather':
        this.tone(ctx, 'sine', 290, 370, 0.24, 0.035, t);
        break;
      case 'under_attack':
        this.tone(ctx, 'sawtooth', 330, 220, 0.13, 0.06, t);
        this.tone(ctx, 'sawtooth', 330, 220, 0.16, 0.065, t + 0.15);
        break;
      case 'cleave':
        this.tone(ctx, 'sawtooth', 260, 95, 0.14, 0.085, t);
        this.tone(ctx, 'triangle', 480, 180, 0.08, 0.06, t + 0.02);
        break;
      case 'warcry':
        this.tone(ctx, 'triangle', 330, 495, 0.22, 0.085, t);
        this.tone(ctx, 'triangle', 495, 660, 0.28, 0.08, t + 0.12);
        break;
      case 'levelup':
        this.tone(ctx, 'triangle', 440, 554, 0.12, 0.075, t);
        this.tone(ctx, 'triangle', 554, 659, 0.12, 0.075, t + 0.1);
        this.tone(ctx, 'triangle', 659, 880, 0.26, 0.09, t + 0.2);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const soundManager = new SoundManager();

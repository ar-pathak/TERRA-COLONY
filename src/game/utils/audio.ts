import type { GameSoundId, UserSettings, WeatherId } from '../../types/game';
import { DEFAULT_SETTINGS } from '../systems/SaveLoadSystem';

/**
 * 4-Channel Web Audio Synthesizer & Ambient Soundscape Engine:
 * - Separate Master, Music, Ambient (wind/rain/biome drone), and SFX volumes
 * - Respects browser autoplay unlock policies cleanly
 * - Zero external audio files needed; guaranteed offline reliability
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private settings: UserSettings = { ...DEFAULT_SETTINGS };
  private lastPlayed = new Map<GameSoundId, number>();
  private ambientGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private activeWeather: WeatherId = 'clear';

  getSettings(): UserSettings {
    return { ...this.settings };
  }

  applySettings(next: UserSettings): void {
    this.settings = { ...next };
    this.syncAmbientGain();
  }

  isMuted(): boolean {
    return this.settings.muted;
  }

  setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.syncAmbientGain();
  }

  toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    this.syncAmbientGain();
    return this.settings.muted;
  }

  setWeather(weather: WeatherId): void {
    this.activeWeather = weather;
    this.syncAmbientGain();
  }

  private ensureContext(): AudioContext | null {
    if (this.settings.muted || this.settings.masterVolume <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.startAmbientLoop(this.ctx);
      this.startMusicPulse();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  private startAmbientLoop(ctx: AudioContext): void {
    try {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 2.4;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 480;

      const gain = ctx.createGain();
      gain.gain.value = 0.015;
      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      whiteNoise.start(0);
      this.ambientGain = gain;
      this.syncAmbientGain();
    } catch {
      // Ignore Web Audio init issues in restricted environments
    }
  }

  private syncAmbientGain(): void {
    if (!this.ambientGain || !this.ctx) return;
    const base = this.activeWeather === 'rain' ? 0.14 : this.activeWeather === 'night' ? 0.04 : 0.05;
    const target = this.settings.muted
      ? 0.0001
      : Math.max(0.0001, base * this.settings.masterVolume * this.settings.ambientVolume);
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  private startMusicPulse(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    // Gentle warm D-minor / pentatonic colony pad notes every ~2.8s
    const notes = [146.83, 174.61, 196.0, 220.0, 261.63, 220.0, 196.0, 164.81];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.settings.muted || this.ctx.state !== 'running') return;
      const vol = 0.045 * this.settings.masterVolume * this.settings.musicVolume;
      if (vol <= 0.002) return;
      const freq = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 2.7);
    }, 2800);
  }

  play(sound: GameSoundId): void {
    const nowMs = performance.now();
    const minInterval = sound === 'hit' ? 95 : sound === 'deposit' ? 140 : sound === 'unit_death' ? 110 : 50;
    const prev = this.lastPlayed.get(sound) ?? 0;
    if (nowMs - prev < minInterval) return;
    this.lastPlayed.set(sound, nowMs);

    const ctx = this.ensureContext();
    if (!ctx) return;

    const scale = this.settings.masterVolume * this.settings.sfxVolume;
    if (scale <= 0.002) return;
    const t = ctx.currentTime;

    switch (sound) {
      case 'select':
        this.tone(ctx, 'triangle', 520, 680, 0.055, 0.06 * scale, t);
        break;
      case 'command':
        this.tone(ctx, 'sine', 420, 560, 0.075, 0.055 * scale, t);
        break;
      case 'hit':
        this.tone(ctx, 'sawtooth', 165, 72, 0.06, 0.045 * scale, t);
        break;
      case 'deposit':
        this.tone(ctx, 'sine', 640, 860, 0.07, 0.035 * scale, t);
        break;
      case 'build_start':
        this.tone(ctx, 'triangle', 260, 390, 0.1, 0.06 * scale, t);
        break;
      case 'build_complete':
        this.tone(ctx, 'triangle', 392, 523, 0.1, 0.07 * scale, t);
        this.tone(ctx, 'triangle', 523, 659, 0.14, 0.07 * scale, t + 0.09);
        break;
      case 'train_complete':
        this.tone(ctx, 'sine', 480, 640, 0.08, 0.05 * scale, t);
        this.tone(ctx, 'sine', 640, 760, 0.09, 0.05 * scale, t + 0.07);
        break;
      case 'raid_alert':
        this.tone(ctx, 'sawtooth', 220, 185, 0.18, 0.07 * scale, t);
        this.tone(ctx, 'sawtooth', 220, 165, 0.24, 0.08 * scale, t + 0.2);
        break;
      case 'unit_death':
        this.tone(ctx, 'triangle', 240, 85, 0.12, 0.05 * scale, t);
        break;
      case 'victory':
        this.tone(ctx, 'triangle', 392, 392, 0.14, 0.09 * scale, t);
        this.tone(ctx, 'triangle', 523, 523, 0.14, 0.09 * scale, t + 0.13);
        this.tone(ctx, 'triangle', 659, 659, 0.18, 0.09 * scale, t + 0.26);
        this.tone(ctx, 'triangle', 784, 784, 0.32, 0.1 * scale, t + 0.42);
        break;
      case 'defeat':
        this.tone(ctx, 'sawtooth', 280, 240, 0.2, 0.07 * scale, t);
        this.tone(ctx, 'sawtooth', 220, 175, 0.24, 0.07 * scale, t + 0.2);
        this.tone(ctx, 'sawtooth', 165, 110, 0.38, 0.08 * scale, t + 0.42);
        break;
      case 'error':
        this.tone(ctx, 'square', 175, 140, 0.09, 0.04 * scale, t);
        break;
      case 'web':
        this.tone(ctx, 'sine', 620, 290, 0.14, 0.04 * scale, t);
        break;
      case 'acid':
        this.tone(ctx, 'triangle', 540, 210, 0.11, 0.04 * scale, t);
        break;
      case 'tech_complete':
        this.tone(ctx, 'sine', 523, 659, 0.11, 0.07 * scale, t);
        this.tone(ctx, 'sine', 659, 784, 0.12, 0.07 * scale, t + 0.09);
        this.tone(ctx, 'triangle', 784, 1046, 0.22, 0.08 * scale, t + 0.19);
        break;
      case 'weather':
        this.tone(ctx, 'sine', 290, 370, 0.24, 0.035 * scale, t);
        break;
      case 'under_attack':
        this.tone(ctx, 'sawtooth', 330, 220, 0.13, 0.06 * scale, t);
        this.tone(ctx, 'sawtooth', 330, 220, 0.16, 0.065 * scale, t + 0.15);
        break;
      case 'cleave':
        this.tone(ctx, 'sawtooth', 260, 95, 0.14, 0.085 * scale, t);
        this.tone(ctx, 'triangle', 480, 180, 0.08, 0.06 * scale, t + 0.02);
        break;
      case 'warcry':
        this.tone(ctx, 'triangle', 330, 495, 0.22, 0.085 * scale, t);
        this.tone(ctx, 'triangle', 495, 660, 0.28, 0.08 * scale, t + 0.12);
        break;
      case 'levelup':
        this.tone(ctx, 'triangle', 440, 554, 0.12, 0.075 * scale, t);
        this.tone(ctx, 'triangle', 554, 659, 0.12, 0.075 * scale, t + 0.1);
        this.tone(ctx, 'triangle', 659, 880, 0.26, 0.09 * scale, t + 0.2);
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
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, volume), startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const soundManager = new SoundManager();

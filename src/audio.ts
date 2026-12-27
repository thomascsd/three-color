import type { ColorId } from './types';

const MATRIX_FREQS = [262, 294, 330, 392, 440, 523, 587, 659, 784] as const;

const COLOR_FREQS: Record<ColorId, number> = {
  red: 330,
  green: 440,
  blue: 554.37,
};

// Upbeat 16-step retro chiptune pattern (MIDI-inspired frequencies, 0 = rest)
const LEAD_PATTERN = [
  523.25, 0, 659.25, 0, 783.99, 0, 659.25, 587.33,
  523.25, 0, 392.0, 0, 440.0, 523.25, 587.33, 0,
  659.25, 0, 783.99, 0, 880.0, 0, 783.99, 659.25,
  587.33, 0, 523.25, 0, 493.88, 440.0, 392.0, 0,
];

const BASS_PATTERN = [
  130.81, 0, 196.0, 0, 130.81, 0, 196.0, 0,
  110.0, 0, 164.81, 0, 110.0, 0, 164.81, 0,
  174.61, 0, 261.63, 0, 174.61, 0, 261.63, 0,
  196.0, 0, 246.94, 0, 196.0, 146.83, 196.0, 0,
];

export class RetroAudio {
  private static readonly MASTER_BOOST = 3.0; // +200% volume boost (3x gain)

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxEnabled = true;
  private bgmEnabled = true;
  private volume = 80;
  private muted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmWanted = false;
  private bgmTempoScale = 1;
  private boundVisibility: () => void;

  constructor(sfx: boolean, bgm: boolean, volume = 80, muted = false) {
    this.sfxEnabled = sfx;
    this.bgmEnabled = bgm;
    this.volume = Math.max(0, Math.min(100, volume));
    this.muted = muted;
    this.boundVisibility = () => {
      if (document.hidden) {
        this.clearBgmTimer();
      } else if (this.bgmWanted && this.bgmEnabled) {
        this.scheduleBgmTick();
      }
    };
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  public destroy(): void {
    this.stopBgm();
    document.removeEventListener('visibilitychange', this.boundVisibility);
    if (this.compressor) {
      this.compressor.disconnect();
      this.compressor = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public setSfx(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(100, volume));
    this.applyMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const effective = this.muted ? 0 : (this.volume / 100) * RetroAudio.MASTER_BOOST;
    this.masterGain.gain.setValueAtTime(effective, this.ctx.currentTime);
  }

  public setBgm(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.clearBgmTimer();
    } else if (this.bgmWanted && !document.hidden) {
      this.unlock();
      this.scheduleBgmTick();
    }
  }

  public setTempo(scale: number): void {
    this.bgmTempoScale = Math.max(0.75, Math.min(1.6, scale));
  }

  public startBgm(tempoScale = 1): void {
    this.bgmTempoScale = Math.max(0.75, Math.min(1.6, tempoScale));
    this.bgmWanted = true;
    this.bgmStep = 0;
    this.clearBgmTimer();
    if (this.bgmEnabled && !document.hidden) {
      this.unlock();
      this.scheduleBgmTick();
    }
  }

  public stopBgm(): void {
    this.bgmWanted = false;
    this.clearBgmTimer();
  }

  private clearBgmTimer(): void {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmTick(): void {
    this.clearBgmTimer();
    if (!this.bgmWanted || !this.bgmEnabled || document.hidden) return;
    const baseStepMs = (60000 / 132) / 2; // eighth-note pulse at ~132 BPM
    const stepMs = Math.max(105, Math.round(baseStepMs / this.bgmTempoScale));

    this.playBgmNote(this.bgmStep, stepMs / 1000);
    this.bgmStep = (this.bgmStep + 1) % LEAD_PATTERN.length;

    this.bgmTimer = window.setTimeout(() => this.scheduleBgmTick(), stepMs);
  }

  private playBgmNote(step: number, durSec: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const leadFreq = LEAD_PATTERN[step];
    const bassFreq = BASS_PATTERN[step];

    if (leadFreq > 0) {
      this.tone(leadFreq, now, durSec * 0.72, 'square', 0.028);
    }
    if (bassFreq > 0) {
      this.tone(bassFreq, now, durSec * 0.88, 'triangle', 0.055);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-6, this.ctx.currentTime);
        comp.knee.setValueAtTime(12, this.ctx.currentTime);
        comp.ratio.setValueAtTime(8, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
        comp.release.setValueAtTime(0.12, this.ctx.currentTime);
        this.masterGain.connect(comp);
        comp.connect(this.ctx.destination);
        this.compressor = comp;
      } else {
        this.masterGain.connect(this.ctx.destination);
      }
      this.applyMasterGain();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain ?? ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private canSfx(): AudioContext | null {
    if (!this.sfxEnabled) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  }

  public playUiClick(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(660, ctx.currentTime, 0.055, 'square', 0.06, 880);
  }

  public playColorTone(color: ColorId): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(COLOR_FREQS[color], ctx.currentTime, 0.09, 'square', 0.065);
  }

  public playMatrixTone(index: number): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const freq = MATRIX_FREQS[Math.max(0, Math.min(8, index))];
    this.tone(freq, ctx.currentTime, 0.16, 'square', 0.075);
    this.tone(freq * 0.5, ctx.currentTime, 0.14, 'triangle', 0.05);
  }

  public playCorrect(combo = 1): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const boost = Math.min(12, combo) * 18;
    this.tone(523 + boost, now, 0.07, 'square', 0.075);
    this.tone(784 + boost, now + 0.06, 0.11, 'square', 0.08);
  }

  public playPerfect(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(659, now, 0.06, 'square', 0.08);
    this.tone(988, now + 0.05, 0.11, 'square', 0.085);
  }

  public playGood(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(523, now, 0.08, 'triangle', 0.095);
    this.tone(659, now + 0.045, 0.08, 'square', 0.055);
  }

  public playWrong(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(190, now, 0.13, 'sawtooth', 0.085, 110);
    this.tone(140, now + 0.08, 0.15, 'square', 0.06, 85);
  }

  public playDamage(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(240, now, 0.11, 'sawtooth', 0.11, 90);
    this.tone(160, now + 0.09, 0.2, 'sawtooth', 0.1, 55);
  }

  public playRuleFlip(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(440, now, 0.055, 'square', 0.08);
    this.tone(660, now + 0.055, 0.055, 'square', 0.085);
    this.tone(880, now + 0.11, 0.12, 'triangle', 0.1);
  }

  public playCartridgeSwap(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(262, now, 0.07, 'square', 0.075);
    this.tone(330, now + 0.07, 0.07, 'square', 0.075);
    this.tone(392, now + 0.14, 0.07, 'square', 0.075);
    this.tone(523, now + 0.21, 0.16, 'square', 0.085);
  }

  public playStageClear(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) => {
      this.tone(freq, now + i * 0.07, 0.14, 'square', 0.075);
    });
  }

  public playGameOver(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392, 349, 311, 262];
    notes.forEach((freq, i) => {
      this.tone(freq, now + i * 0.11, 0.18, 'triangle', 0.1, freq * 0.9);
    });
  }

  public playMove(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(360, ctx.currentTime, 0.032, 'square', 0.045, 420);
  }

  public playHardDrop(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(180, ctx.currentTime, 0.09, 'triangle', 0.11, 75);
  }

  public playFuse(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(440, now, 0.065, 'square', 0.065, 587);
    this.tone(660, now + 0.05, 0.09, 'triangle', 0.075, 880);
  }

  public playWhiteLaser(chain = 1): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const shift = Math.pow(1.12, Math.max(0, Math.min(6, chain - 1)));
    this.tone(523 * shift, now, 0.075, 'square', 0.075, 784 * shift);
    this.tone(784 * shift, now + 0.065, 0.09, 'square', 0.08, 1046 * shift);
    this.tone(1046 * shift, now + 0.13, 0.16, 'triangle', 0.095, 1318 * shift);
  }
}

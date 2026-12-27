import { BGM_TRACKS } from './tracks';
import type { BgmTrackId, ColorId } from './types';

const MATRIX_FREQS = [262, 294, 330, 392, 440, 523, 587, 659, 784] as const;

const COLOR_FREQS: Record<ColorId, number> = {
  red: 330,
  green: 440,
  blue: 554.37,
};

export class RetroAudio {
  private static readonly MASTER_BOOST = 3.0; // +200% volume boost (3x gain)

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private sfxEnabled = true;
  private bgmEnabled = true;
  private drumsEnabled = true;
  private volume = 80;
  private muted = false;

  private ducks: Record<'settings' | 'game', number> = {
    settings: 1,
    game: 1,
  };

  private currentTrackId: BgmTrackId = 'menu';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmWanted = false;
  private bgmTempoScale = 1;
  private trackChangeListener: (() => void) | null = null;
  private boundVisibility: () => void;

  constructor(
    sfx: boolean,
    bgm: boolean,
    volume = 80,
    muted = false,
    drums = true,
  ) {
    this.sfxEnabled = sfx;
    this.bgmEnabled = bgm;
    this.volume = Math.max(0, Math.min(100, volume));
    this.muted = muted;
    this.drumsEnabled = drums;

    this.boundVisibility = () => {
      if (document.hidden) {
        this.clearBgmTimer();
      } else if (this.bgmWanted && this.bgmEnabled && this.ctx?.state === 'running') {
        this.scheduleBgmTick();
      }
    };
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  public destroy(): void {
    this.stopBgm();
    document.removeEventListener('visibilitychange', this.boundVisibility);
    if (this.bgmGain) {
      this.bgmGain.disconnect();
      this.bgmGain = null;
    }
    if (this.compressor) {
      this.compressor.disconnect();
      this.compressor = null;
    }
    this.noiseBuffer = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }

  public setTrackChangeListener(cb: (() => void) | null): void {
    this.trackChangeListener = cb;
  }

  private emitTrackChange(): void {
    this.trackChangeListener?.();
  }

  public getActiveTrackTitle(): string | null {
    if (!this.bgmWanted || !this.bgmEnabled || this.muted || this.volume <= 0) {
      return null;
    }
    return BGM_TRACKS[this.currentTrackId].title;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.bgmWanted && this.bgmEnabled && this.bgmTimer === null && !document.hidden) {
          this.scheduleBgmTick();
        }
      });
    } else if (this.bgmWanted && this.bgmEnabled && this.bgmTimer === null && !document.hidden) {
      this.scheduleBgmTick();
    }
  }

  public setSfx(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public setDrums(enabled: boolean): void {
    this.drumsEnabled = enabled;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(100, volume));
    this.applyMasterGain();
    this.emitTrackChange();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
    this.emitTrackChange();
  }

  public setDuck(source: 'settings' | 'game', factor: number): void {
    this.ducks[source] = Math.max(0, Math.min(1, factor));
    this.applyBgmDuck();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const effective = this.muted ? 0 : (this.volume / 100) * RetroAudio.MASTER_BOOST;
    this.masterGain.gain.setValueAtTime(effective, this.ctx.currentTime);
  }

  private applyBgmDuck(): void {
    if (!this.ctx || !this.bgmGain) return;
    const effective = Math.min(this.ducks.settings, this.ducks.game);
    this.bgmGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.04);
  }

  public setBgm(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.clearBgmTimer();
    } else if (this.bgmWanted && !document.hidden) {
      this.unlock();
      if (this.ctx?.state === 'running') {
        this.scheduleBgmTick();
      }
    }
    this.emitTrackChange();
  }

  public setTempo(scale: number): void {
    this.bgmTempoScale = Math.max(0.75, Math.min(1.6, scale));
  }

  public startBgm(trackId: BgmTrackId, tempoScale = 1): void {
    this.currentTrackId = trackId;
    this.bgmTempoScale = Math.max(0.75, Math.min(1.6, tempoScale));
    this.bgmWanted = true;
    this.bgmStep = 0;
    this.clearBgmTimer();
    if (this.bgmEnabled && !document.hidden && this.ctx?.state === 'running') {
      this.scheduleBgmTick();
    }
    this.emitTrackChange();
  }

  public stopBgm(): void {
    this.bgmWanted = false;
    this.clearBgmTimer();
    this.emitTrackChange();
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
    const track = BGM_TRACKS[this.currentTrackId];
    const baseStepMs = 60000 / track.bpm / 2; // eighth-note grid
    const stepMs = Math.max(85, Math.round(baseStepMs / this.bgmTempoScale));

    this.playBgmStep(track, this.bgmStep, stepMs / 1000);
    this.bgmStep = (this.bgmStep + 1) % track.lead.length;

    this.bgmTimer = window.setTimeout(() => this.scheduleBgmTick(), stepMs);
  }

  private playBgmStep(
    track: (typeof BGM_TRACKS)[BgmTrackId],
    step: number,
    durSec: number,
  ): void {
    const ctx = this.ctx;
    const dest = this.bgmGain ?? this.masterGain ?? ctx?.destination;
    if (!ctx || !dest || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const leadFreq = track.lead[step];
    const arpFreq = track.arp[step];
    const bassFreq = track.bass[step];
    const drumChar = track.drums[step] ?? '.';

    if (leadFreq > 0) {
      this.toneTo(dest, leadFreq, now, durSec * 0.74, track.leadWave, track.leadVol);
    }
    if (arpFreq > 0) {
      this.toneTo(dest, arpFreq, now, durSec * 0.56, track.arpWave, track.arpVol);
    }
    if (bassFreq > 0) {
      this.toneTo(dest, bassFreq, now, durSec * 0.86, track.bassWave, track.bassVol);
    }

    if (this.drumsEnabled && drumChar !== '.') {
      if (drumChar === 'K' || drumChar === 'B') {
        this.playKick(ctx, dest, now);
      }
      if (drumChar === 'S') {
        this.playSnare(ctx, dest, now);
      }
      if (drumChar === 'H' || drumChar === 'B') {
        this.playHiHat(ctx, dest, now, drumChar === 'B' ? 0.015 : 0.022);
      }
    }
  }

  private playKick(ctx: AudioContext, dest: AudioNode, now: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private playSnare(ctx: AudioContext, dest: AudioNode, now: number): void {
    // Crisp filtered noise burst
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.setValueAtTime(0.9, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(now);
      src.stop(now + 0.075);
    }
    // Soft body pop
    this.toneTo(dest, 180, now, 0.04, 'triangle', 0.04, 100);
  }

  private playHiHat(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    volume: number,
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6800, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.03);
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
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.connect(this.masterGain);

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

      // Reusable 0.15s mono white-noise buffer for zero-GC pixel drums
      const len = Math.floor(this.ctx.sampleRate * 0.15);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      this.applyMasterGain();
      this.applyBgmDuck();
    }
    return this.ctx;
  }

  private toneTo(
    dest: AudioNode,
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
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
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
    this.toneTo(
      this.masterGain ?? ctx.destination,
      freq,
      startTime,
      duration,
      type,
      volume,
      endFreq,
    );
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

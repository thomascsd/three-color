import { BGM_TRACKS } from './tracks';
import type { BgmTrackId, ColorId } from './types';

// 3x3 記憶矩陣 9 個格子的對應音效頻率（Hz）
const MATRIX_FREQS = [262, 294, 330, 392, 440, 523, 587, 659, 784] as const;

// 紅、綠、藍三原色對應的提示音頻率（Hz）
const COLOR_FREQS: Record<ColorId, number> = {
  red: 330,
  green: 440,
  blue: 554.37,
};

/**
 * 復古晶片風格音訊引擎（基於 Web Audio API 即時合成 BGM 與遊戲音效）
 */
export class RetroAudio {
  /** 主音量增益倍率：+200%（3 倍增益），搭配壓縮器避免破音 */
  private static readonly MASTER_BOOST = 3.0;

  // Web Audio 核心節點與快取資源
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private echoGain: GainNode | null = null;
  private echoFeedback: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // 音訊開關與音量設定
  private sfxEnabled = true;
  private bgmEnabled = true;
  private drumsEnabled = true;
  private echoEnabled = true;
  private volume = 80;
  private muted = false;

  // BGM 自動壓低音量（ducking）係數：設定介面與遊戲情境各自獨立控制，取較小值生效
  private ducks: Record<'settings' | 'game', number> = {
    settings: 1,
    game: 1,
  };

  // BGM 播放與節拍排程狀態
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
    echo = true,
  ) {
    this.sfxEnabled = sfx;
    this.bgmEnabled = bgm;
    this.volume = Math.max(0, Math.min(100, volume));
    this.muted = muted;
    this.drumsEnabled = drums;
    this.echoEnabled = echo;

    // 監聽瀏覽器分頁可見狀態：切到背景時暫停 BGM 排程，切回前景時自動恢復
    this.boundVisibility = () => {
      if (document.hidden) {
        this.clearBgmTimer();
      } else if (this.bgmWanted && this.bgmEnabled && this.ctx?.state === 'running') {
        this.scheduleBgmTick();
      }
    };
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  /** 釋放所有音訊資源與事件監聽 */
  public destroy(): void {
    this.stopBgm();
    document.removeEventListener('visibilitychange', this.boundVisibility);
    if (this.echoDelay) {
      this.echoDelay.disconnect();
      this.echoDelay = null;
    }
    if (this.echoFilter) {
      this.echoFilter.disconnect();
      this.echoFilter = null;
    }
    if (this.echoGain) {
      this.echoGain.disconnect();
      this.echoGain = null;
    }
    if (this.echoFeedback) {
      this.echoFeedback.disconnect();
      this.echoFeedback = null;
    }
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

  /** 註冊曲目或播放狀態變更時的回呼（供 UI 更新目前播放曲名） */
  public setTrackChangeListener(cb: (() => void) | null): void {
    this.trackChangeListener = cb;
  }

  private emitTrackChange(): void {
    this.trackChangeListener?.();
  }

  /** 取得目前實際播放中的 BGM 曲名；若未播放或靜音則回傳 null */
  public getActiveTrackTitle(): string | null {
    if (!this.bgmWanted || !this.bgmEnabled || this.muted || this.volume <= 0) {
      return null;
    }
    return BGM_TRACKS[this.currentTrackId].title;
  }

  /** 於使用者互動時解鎖瀏覽器 AudioContext 自動播放限制，並啟動待播放的 BGM */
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

  /** 開關遊戲音效（SFX） */
  public setSfx(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  /** 開關 BGM 鼓組聲部 */
  public setDrums(enabled: boolean): void {
    this.drumsEnabled = enabled;
  }

  /** 開關 BGM 回音（Echo）效果 */
  public setEcho(enabled: boolean): void {
    this.echoEnabled = enabled;
    this.applyEchoSettings();
  }

  /** 依目前曲目與開關狀態平滑更新 Echo 濕聲比例與回饋量（回饋嚴格低於 1 以防發散） */
  private applyEchoSettings(): void {
    if (!this.ctx || !this.echoGain || !this.echoFeedback) return;
    const now = this.ctx.currentTime;
    if (!this.echoEnabled) {
      this.echoGain.gain.setTargetAtTime(0, now, 0.03);
      this.echoFeedback.gain.setTargetAtTime(0, now, 0.03);
      return;
    }
    const isMemory = this.currentTrackId === 'memory';
    const wetGain = isMemory ? 0.48 : 0.4;
    const feedback = isMemory ? 0.36 : 0.3;
    this.echoGain.gain.setTargetAtTime(wetGain, now, 0.03);
    this.echoFeedback.gain.setTargetAtTime(feedback, now, 0.03);
  }

  /** 依目前曲目 BPM 與播放速度同步 Echo 延遲時間（附點八分音符） */
  private syncEchoDelayTime(): void {
    if (!this.ctx || !this.echoDelay) return;
    const track = BGM_TRACKS[this.currentTrackId];
    const delaySec = Math.max(
      0.16,
      Math.min(0.55, (60 / track.bpm / this.bgmTempoScale) * 0.75),
    );
    this.echoDelay.delayTime.setTargetAtTime(delaySec, this.ctx.currentTime, 0.05);
  }

  /** 設定主音量（0～100） */
  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(100, volume));
    this.applyMasterGain();
    this.emitTrackChange();
  }

  /** 設定靜音狀態 */
  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
    this.emitTrackChange();
  }

  /** 設定 BGM 音量壓低係數（0～1），用於開啟設定視窗或特定遊戲事件時降低背景音 */
  public setDuck(source: 'settings' | 'game', factor: number): void {
    this.ducks[source] = Math.max(0, Math.min(1, factor));
    this.applyBgmDuck();
  }

  /** 將目前的音量與靜音狀態套用到 masterGain 節點 */
  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const effective = this.muted ? 0 : (this.volume / 100) * RetroAudio.MASTER_BOOST;
    this.masterGain.gain.setValueAtTime(effective, this.ctx.currentTime);
  }

  /** 平滑過渡 BGM 的 ducking 音量係數 */
  private applyBgmDuck(): void {
    if (!this.ctx || !this.bgmGain) return;
    const effective = Math.min(this.ducks.settings, this.ducks.game);
    this.bgmGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.04);
  }

  /** 開關背景音樂 */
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

  /** 動態調整 BGM 播放速度倍率（限制在 0.75x～1.6x） */
  public setTempo(scale: number): void {
    this.bgmTempoScale = Math.max(0.75, Math.min(1.6, scale));
    this.syncEchoDelayTime();
  }

  /** 切換並開始播放指定的 BGM 曲目 */
  public startBgm(trackId: BgmTrackId, tempoScale = 1): void {
    this.currentTrackId = trackId;
    this.bgmTempoScale = Math.max(0.75, Math.min(1.6, tempoScale));
    this.bgmWanted = true;
    this.bgmStep = 0;
    this.clearBgmTimer();
    this.syncEchoDelayTime();
    this.applyEchoSettings();
    if (this.bgmEnabled && !document.hidden && this.ctx?.state === 'running') {
      this.scheduleBgmTick();
    }
    this.emitTrackChange();
  }

  /** 停止播放 BGM */
  public stopBgm(): void {
    this.bgmWanted = false;
    this.clearBgmTimer();
    this.emitTrackChange();
  }

  /** 清除目前的節拍計時器 */
  private clearBgmTimer(): void {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  /** 依目前曲目的 BPM 與速度倍率，逐拍排程下一個八分音符步進 */
  private scheduleBgmTick(): void {
    this.clearBgmTimer();
    if (!this.bgmWanted || !this.bgmEnabled || document.hidden) return;
    const track = BGM_TRACKS[this.currentTrackId];
    const baseStepMs = 60000 / track.bpm / 2; // 八分音符時間網格（毫秒）
    const stepMs = Math.max(85, Math.round(baseStepMs / this.bgmTempoScale));

    this.playBgmStep(track, this.bgmStep, stepMs / 1000);
    this.bgmStep = (this.bgmStep + 1) % track.lead.length;

    this.bgmTimer = window.setTimeout(() => this.scheduleBgmTick(), stepMs);
  }

  /** 播放單一步進中的所有聲部（主旋律、琶音、貝斯、鼓組） */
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
      this.toneTo(
        dest,
        leadFreq,
        now,
        durSec * 0.74,
        track.leadWave,
        track.leadVol,
        undefined,
        this.echoDelay,
      );
    }
    if (arpFreq > 0) {
      this.toneTo(
        dest,
        arpFreq,
        now,
        durSec * 0.56,
        track.arpWave,
        track.arpVol,
        undefined,
        this.echoDelay,
      );
    }
    if (bassFreq > 0) {
      this.toneTo(dest, bassFreq, now, durSec * 0.86, track.bassWave, track.bassVol);
    }

    // 依鼓組字元觸發對應打擊音色（K: 大鼓、S: 小鼓、H: 腳踏鈸、B: 大鼓+腳踏鈸）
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

  /** 合成復古大鼓（Kick）：正弦波頻率從 145Hz 快速滑降至 42Hz */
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

  /** 合成復古小鼓（Snare）：帶通濾波白噪音搭配短促三角波鼓身 */
  private playSnare(ctx: AudioContext, dest: AudioNode, now: number): void {
    // 清脆的濾波噪音爆發聲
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
    // 柔和的低頻鼓身共鳴
    this.toneTo(dest, 180, now, 0.04, 'triangle', 0.04, 100);
  }

  /** 合成復古腳踏鈸（Hi-Hat）：高通濾波白噪音做極短促衰減 */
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

  /** 延遲初始化 AudioContext 與混音管線（bgmGain → masterGain → compressor → destination） */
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

      // 建立 BGM 專用 Echo 延遲回饋迴路（echoDelay → lowpass → echoGain → bgmGain，並回送回饋）
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoFilter = this.ctx.createBiquadFilter();
      this.echoFilter.type = 'lowpass';
      this.echoFilter.frequency.setValueAtTime(2800, this.ctx.currentTime);
      this.echoGain = this.ctx.createGain();
      this.echoFeedback = this.ctx.createGain();

      this.echoDelay.connect(this.echoFilter);
      this.echoFilter.connect(this.echoGain);
      this.echoGain.connect(this.bgmGain);
      this.echoFilter.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);

      // 串接動態壓縮器以防止多聲部疊加或增益放大時產生破音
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

      // 預先產生 0.15 秒單聲道白噪音緩衝區，供像素鼓組重複使用以減少 GC 負擔
      const len = Math.floor(this.ctx.sampleRate * 0.15);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      this.applyMasterGain();
      this.applyBgmDuck();
      this.syncEchoDelayTime();
      this.applyEchoSettings();
    }
    return this.ctx;
  }

  /** 產生單一合成音符並輸出至指定節點（支援起始/結束頻率滑音、包絡線衰減與額外分流如 Echo） */
  private toneTo(
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
    extraDest?: AudioNode | null,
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
    if (extraDest) {
      gain.connect(extraDest);
    }
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  /** 產生音效並直接輸出至主音量節點（供 SFX 使用） */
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

  /** 檢查 SFX 是否啟用並確保 AudioContext 處於可播放狀態 */
  private canSfx(): AudioContext | null {
    if (!this.sfxEnabled) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  }

  /** 介面按鈕點擊音效 */
  public playUiClick(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(660, ctx.currentTime, 0.055, 'square', 0.06, 880);
  }

  /** 三原色按鍵提示音 */
  public playColorTone(color: ColorId): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(COLOR_FREQS[color], ctx.currentTime, 0.09, 'square', 0.065);
  }

  /** 3x3 記憶矩陣格子音階提示音 */
  public playMatrixTone(index: number): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const freq = MATRIX_FREQS[Math.max(0, Math.min(8, index))];
    this.tone(freq, ctx.currentTime, 0.16, 'square', 0.075);
    this.tone(freq * 0.5, ctx.currentTime, 0.14, 'triangle', 0.05);
  }

  /** 答對音效（音高會隨連擊數 combo 逐步升高） */
  public playCorrect(combo = 1): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const boost = Math.min(12, combo) * 18;
    this.tone(523 + boost, now, 0.07, 'square', 0.075);
    this.tone(784 + boost, now + 0.06, 0.11, 'square', 0.08);
  }

  /** Perfect 判定音效 */
  public playPerfect(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(659, now, 0.06, 'square', 0.08);
    this.tone(988, now + 0.05, 0.11, 'square', 0.085);
  }

  /** Good 判定音效 */
  public playGood(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(523, now, 0.08, 'triangle', 0.095);
    this.tone(659, now + 0.045, 0.08, 'square', 0.055);
  }

  /** 答錯音效 */
  public playWrong(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(190, now, 0.13, 'sawtooth', 0.085, 110);
    this.tone(140, now + 0.08, 0.15, 'square', 0.06, 85);
  }

  /** 受傷／扣血音效 */
  public playDamage(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(240, now, 0.11, 'sawtooth', 0.11, 90);
    this.tone(160, now + 0.09, 0.2, 'sawtooth', 0.1, 55);
  }

  /** 規則反轉提示音效 */
  public playRuleFlip(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(440, now, 0.055, 'square', 0.08);
    this.tone(660, now + 0.055, 0.055, 'square', 0.085);
    this.tone(880, now + 0.11, 0.12, 'triangle', 0.1);
  }

  /** 切換卡匣／模式音效 */
  public playCartridgeSwap(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(262, now, 0.07, 'square', 0.075);
    this.tone(330, now + 0.07, 0.07, 'square', 0.075);
    this.tone(392, now + 0.14, 0.07, 'square', 0.075);
    this.tone(523, now + 0.21, 0.16, 'square', 0.085);
  }

  /** 過關慶祝音效 */
  public playStageClear(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) => {
      this.tone(freq, now + i * 0.07, 0.14, 'square', 0.075);
    });
  }

  /** 遊戲結束下行音效 */
  public playGameOver(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392, 349, 311, 262];
    notes.forEach((freq, i) => {
      this.tone(freq, now + i * 0.11, 0.18, 'triangle', 0.1, freq * 0.9);
    });
  }

  /** 方塊左右移動音效 */
  public playMove(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(360, ctx.currentTime, 0.032, 'square', 0.045, 420);
  }

  /** 方塊快速落下（Hard Drop）音效 */
  public playHardDrop(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    this.tone(180, ctx.currentTime, 0.09, 'triangle', 0.11, 75);
  }

  /** 顏色融合音效 */
  public playFuse(): void {
    const ctx = this.canSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(440, now, 0.065, 'square', 0.065, 587);
    this.tone(660, now + 0.05, 0.09, 'triangle', 0.075, 880);
  }

  /** 白光雷射消除音效（音高隨連鎖段數 chain 遞增） */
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

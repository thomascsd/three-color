import type { BgmTrackId } from './types';

/** 背景音樂曲目定義 */
export interface BgmTrack {
  /** 曲目識別 ID */
  id: BgmTrackId;
  /** 顯示於介面上的曲目名稱 */
  title: string;
  /** 每分鐘拍數（決定播放速度） */
  bpm: number;
  /** 主旋律波形（如 square、triangle、sine、sawtooth） */
  leadWave: OscillatorType;
  /** 主旋律音量 */
  leadVol: number;
  /** 主旋律音符頻率陣列（Hz，0 代表休止符） */
  lead: readonly number[];
  /** 琶音伴奏波形 */
  arpWave: OscillatorType;
  /** 琶音伴奏音量 */
  arpVol: number;
  /** 琶音伴奏音符頻率陣列（Hz） */
  arp: readonly number[];
  /** 貝斯聲部波形 */
  bassWave: OscillatorType;
  /** 貝斯聲部音量 */
  bassVol: number;
  /** 貝斯聲部音符頻率陣列（Hz） */
  bass: readonly number[];
  /** 逐拍鼓組編碼：'.' 休止、'K' 大鼓、'S' 小鼓、'H' 腳踏鈸、'B' 大鼓+腳踏鈸 */
  drums: string;
}

// 音符頻率對照表（單位：Hz）
const _ = 0; // 休止符

// 第 2～3 八度（低音／貝斯音域）
const A2 = 110.0;
const Bb2 = 116.54;
const B2 = 123.47;
const C3 = 130.81;
const Cs3 = 138.59;
const D3 = 146.83;
const E3 = 164.81;
const F3 = 174.61;
const Fs3 = 185.0;
const G3 = 196.0;
const A3 = 220.0;
const Bb3 = 233.08;
const B3 = 246.94;

// 第 4 八度（和聲／中音主旋律音域）
const C4 = 261.63;
const Cs4 = 277.18;
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const Fs4 = 369.99;
const G4 = 392.0;
const A4 = 440.0;
const Bb4 = 466.16;
const B4 = 493.88;

// 第 5 八度（高音主旋律／亮色琶音音域）
const C5 = 523.25;
const Cs5 = 554.37;
const D5 = 587.33;
const E5 = 659.25;
const F5 = 698.46;
const Fs5 = 739.99;
const G5 = 783.99;
const A5 = 880.0;
const B5 = 987.77;

// 1) MENU — 溫暖放鬆的掌機大廳節奏（C 大調，112 BPM，32 步循環）
const MENU_TRACK: BgmTrack = {
  id: 'menu',
  title: 'POCKET LOUNGE',
  bpm: 112,
  leadWave: 'triangle',
  leadVol: 0.036,
  lead: [
    E5, _, G5, _, B4, _, C5, _,
    E5, _, _, D5, C5, _, _, _,
    A4, _, C5, _, E5, _, C5, _,
    B4, _, D5, _, G4, _, _, _,
  ],
  arpWave: 'sine',
  arpVol: 0.017,
  arp: [
    C4, E4, G4, B4, C4, E4, G4, B4,
    A3, C4, E4, G4, A3, C4, E4, G4,
    F3, A3, C4, E4, F3, A3, C4, E4,
    G3, B3, D4, F4, G3, B3, D4, _,
  ],
  bassWave: 'triangle',
  bassVol: 0.044,
  bass: [
    C3, _, _, G3, C3, _, _, _,
    A2, _, _, E3, A2, _, _, _,
    F3, _, _, C3, F3, _, _, _,
    G3, _, _, D3, G3, _, B3, _,
  ],
  drums: 'K..H..H.K..H..H.K..H..H.K..H.SH.',
};

// 2) STROOP — 輕快跳躍的搶答衝刺節奏（G 大調，144 BPM，32 步循環）
const STROOP_TRACK: BgmTrack = {
  id: 'stroop',
  title: 'COLOR CLASH',
  bpm: 144,
  leadWave: 'square',
  leadVol: 0.025,
  lead: [
    G5, _, D5, B4, _, D5, G5, _,
    E5, _, C5, G4, _, C5, E5, _,
    Fs5, _, D5, A4, _, D5, Fs5, _,
    G5, Fs5, E5, D5, B4, _, G4, _,
  ],
  arpWave: 'triangle',
  arpVol: 0.018,
  arp: [
    B4, G4, D5, G4, B4, G4, D5, G4,
    C5, G4, E5, G4, C5, G4, E5, G4,
    A4, Fs4, D5, Fs4, A4, Fs4, D5, Fs4,
    B4, G4, D5, B4, G4, _, _, _,
  ],
  bassWave: 'triangle',
  bassVol: 0.046,
  bass: [
    G3, _, D3, _, G3, _, D3, _,
    C3, _, G3, _, C3, _, G3, _,
    D3, _, A3, _, D3, _, A3, _,
    G3, _, D3, B2, G3, _, _, _,
  ],
  drums: 'BHHSBHHSBHHSBHHSBHHSBHHSBHHSBSSS',
};

// 3) DEFENSE — 高張力 4/4 拍街機動作主題曲（D 小調，136 BPM，32 步循環）
const DEFENSE_TRACK: BgmTrack = {
  id: 'defense',
  title: 'NEON GUARD',
  bpm: 136,
  leadWave: 'square',
  leadVol: 0.027,
  lead: [
    D5, _, D5, F5, A5, _, G5, F5,
    Bb4, _, D5, G5, F5, _, E5, D5,
    C5, _, E5, G5, A5, _, G5, E5,
    Cs5, _, E5, A5, G5, F5, E5, _,
  ],
  arpWave: 'sawtooth',
  arpVol: 0.011,
  arp: [
    D4, A4, F4, A4, D4, A4, F4, A4,
    Bb3, F4, D4, F4, Bb3, F4, D4, F4,
    C4, G4, E4, G4, C4, G4, E4, G4,
    A3, E4, Cs4, E4, A3, E4, Cs4, E4,
  ],
  bassWave: 'triangle',
  bassVol: 0.052,
  bass: [
    D3, D3, A3, D3, D3, D3, A3, D3,
    Bb2, Bb2, F3, Bb2, Bb2, Bb2, F3, Bb2,
    C3, C3, G3, C3, C3, C3, G3, C3,
    A2, A2, E3, A2, A2, Cs4, E3, _,
  ],
  drums: 'BHSKBHSBBHSKBHSBBHSKBHSBBHSKBSSS',
};

// 4) MEMORY — 空靈極簡的星空脈動（F 利底亞調式，98 BPM，32 步循環）
const MEMORY_TRACK: BgmTrack = {
  id: 'memory',
  title: 'STARLIGHT 3x3',
  bpm: 98,
  leadWave: 'sine',
  leadVol: 0.032,
  lead: [
    C5, _, _, _, G5, _, _, _,
    E5, _, _, _, _, _, B4, _,
    A4, _, _, _, E5, _, _, _,
    D5, _, _, _, _, _, _, _,
  ],
  arpWave: 'triangle',
  arpVol: 0.013,
  arp: [
    F4, _, C5, _, _, _, A4, _,
    G4, _, D5, _, _, _, B4, _,
    A4, _, E5, _, _, _, C5, _,
    E4, _, B4, _, _, _, G4, _,
  ],
  bassWave: 'sine',
  bassVol: 0.036,
  bass: [
    F3, _, _, _, _, _, _, _,
    G3, _, _, _, _, _, _, _,
    A3, _, _, _, _, _, _, _,
    E3, _, _, _, _, _, _, _,
  ],
  drums: '....H.......H.......H.......H...',
};

// 5) FUSION — 明快閃耀的稜鏡合成流行益智主題曲（D 大調，124 BPM，128 步循環）
const FUSION_TRACK: BgmTrack = {
  id: 'fusion',
  title: 'PRISM DROP',
  bpm: 124,
  leadWave: 'square',
  leadVol: 0.025,
  lead: [
    // A 段主旋律（64 步）
    Fs5, _, D5, B4, _, D5, E5, Fs5,
    E5, _, Cs5, _, A4, _, B4, Cs5,
    E5, _, Cs5, A4, _, Cs5, D5, E5,
    D5, _, B4, _, Fs4, _, _, _,
    G4, _, B4, D5, _, E5, G5, _,
    Fs5, _, E5, D5, _, Cs5, B4, A4,
    D5, _, Fs5, _, A5, _, Fs5, E5,
    D5, _, _, _, _, _, E5, Fs5,
    // B 段主旋律（64 步）
    G5, _, Fs5, D5, _, B4, D5, G5,
    A5, _, G5, Fs5, _, E5, Cs5, E5,
    Fs5, _, D5, B4, _, D5, Fs5, _,
    A5, _, Fs5, E5, _, Cs5, _, _,
    B4, _, D5, E5, _, G5, Fs5, E5,
    Cs5, _, E5, Fs5, _, A5, G5, Fs5,
    G5, _, B5, _, A5, _, G5, Fs5,
    E5, _, Cs5, E5, A5, _, _, _,
  ],
  arpWave: 'triangle',
  arpVol: 0.017,
  arp: [
    // A 段琶音（64 步）
    G4, B4, D5, Fs4, G4, B4, D5, B4,
    A4, Cs5, E5, Cs5, A4, E4, Cs5, E4,
    Fs4, A4, Cs5, E5, Fs4, A4, Cs5, A4,
    B4, D5, Fs5, D5, B4, Fs4, D5, _,
    E4, G4, B4, D5, E4, G4, B4, G4,
    A4, Cs5, E5, G4, A4, Cs5, E5, Cs5,
    D4, Fs4, A4, Cs5, D4, Fs4, A4, Fs4,
    D4, Fs4, A4, Fs4, E4, A4, Cs5, _,
    // B 段琶音（64 步）
    G4, B4, D5, B4, G4, B4, Fs5, D5,
    A4, Cs5, E5, Cs5, A4, Cs5, E5, Cs5,
    B4, D5, Fs5, D5, B4, D5, Fs5, D5,
    A4, Cs5, Fs5, Cs5, A4, Cs5, E5, _,
    G4, B4, E5, B4, G4, B4, D5, B4,
    A4, Cs5, Fs5, Cs5, A4, Cs5, E5, Cs5,
    G4, B4, D5, B4, G4, B4, D5, B4,
    A4, Cs5, E5, G4, A4, Cs5, _, _,
  ],
  bassWave: 'triangle',
  bassVol: 0.048,
  bass: [
    // A 段貝斯（64 步）
    G3, _, D3, _, G3, _, D3, Fs3,
    A2, _, E3, _, A2, _, E3, A3,
    Fs3, _, Cs3, _, Fs3, _, Cs3, E3,
    B2, _, Fs3, _, B2, _, D3, _,
    E3, _, B2, _, E3, _, G3, B3,
    A2, _, E3, _, A3, _, G3, E3,
    D3, _, A2, _, D3, _, A3, Fs3,
    D3, _, A2, D3, Cs3, _, E3, A3,
    // B 段貝斯（64 步）
    G3, _, G3, D3, G3, _, D3, Fs3,
    A2, _, A3, E3, A2, _, E3, A3,
    B2, _, B3, Fs3, B2, _, Fs3, B3,
    Fs3, _, Cs3, Fs3, A3, _, Fs3, _,
    E3, _, B2, E3, G3, _, E3, B2,
    Fs3, _, Cs3, Fs3, A3, _, Fs3, Cs3,
    G3, _, D3, G3, B3, _, G3, D3,
    A2, _, E3, A3, A2, _, _, _,
  ],
  drums:
    // A 段鼓組（64 步）
    'B.H.S.H.B.H.S.H.B.H.S.H.B.H.S.HH' +
    'B.H.S.H.B.H.S.H.B.H.S.H.B.S.H.SS' +
    // B 段鼓組（64 步）
    'BHHSBHHBBHHSBHHBBHHSBHHBBHHSBSHH' +
    'BHHSBHHBBHHSBHHBBHHSBHHBB.S.S.SS',
};

/** 依遊戲模式 ID 對應的所有背景音樂曲目表 */
export const BGM_TRACKS: Record<BgmTrackId, BgmTrack> = {
  menu: MENU_TRACK,
  stroop: STROOP_TRACK,
  defense: DEFENSE_TRACK,
  memory: MEMORY_TRACK,
  fusion: FUSION_TRACK,
};

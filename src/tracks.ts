import type { BgmTrackId } from './types';

export interface BgmTrack {
  id: BgmTrackId;
  title: string;
  bpm: number;
  leadWave: OscillatorType;
  leadVol: number;
  lead: readonly number[];
  arpWave: OscillatorType;
  arpVol: number;
  arp: readonly number[];
  bassWave: OscillatorType;
  bassVol: number;
  bass: readonly number[];
  /** Per-step drum code: '.' rest, 'K' kick, 'S' snare, 'H' hi-hat, 'B' kick+hat */
  drums: string;
}

// Note frequencies (Hz)
const _ = 0;

// Octave 2-3 (Bass)
const A2 = 110.0;
const Bb2 = 116.54;
const B2 = 123.47;
const C3 = 130.81;
const D3 = 146.83;
const E3 = 164.81;
const F3 = 174.61;
const G3 = 196.0;
const Gs3 = 207.65;
const A3 = 220.0;
const Bb3 = 233.08;
const B3 = 246.94;

// Octave 4 (Harmony / Mid Lead)
const C4 = 261.63;
const Cs4 = 277.18;
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const Fs4 = 369.99;
const G4 = 392.0;
const Gs4 = 415.3;
const A4 = 440.0;
const Bb4 = 466.16;
const B4 = 493.88;

// Octave 5 (Lead / Sparkle Arp)
const C5 = 523.25;
const Cs5 = 554.37;
const D5 = 587.33;
const E5 = 659.25;
const F5 = 698.46;
const Fs5 = 739.99;
const G5 = 783.99;
const Gs5 = 830.61;
const A5 = 880.0;
const B5 = 987.77;
const C6 = 1046.5;

// 1) MENU — Warm cozy handheld lounge groove (C major, 112 BPM, 32 steps)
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

// 2) STROOP — Cheeky, bouncy quiz-sprint groove (G major, 144 BPM, 32 steps)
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

// 3) DEFENSE — High-energy 4/4 arcade action anthem (D minor, 136 BPM, 32 steps)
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

// 4) MEMORY — Ethereal minimal space pulse (F Lydian, 98 BPM, 32 steps)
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

// 5) FUSION — Catchy classic falling-block puzzle anthem (A minor, 126 BPM, 64 steps)
const FUSION_TRACK: BgmTrack = {
  id: 'fusion',
  title: 'PRISM DROP',
  bpm: 126,
  leadWave: 'square',
  leadVol: 0.026,
  lead: [
    // Section A (32 steps)
    E5, _, B4, C5, D5, _, C5, B4,
    A4, _, A4, C5, E5, _, D5, C5,
    B4, _, B4, C5, D5, _, E5, _,
    C5, _, A4, _, A4, _, _, _,
    _, D5, _, F5, A5, _, G5, F5,
    E5, _, _, C5, E5, _, D5, C5,
    B4, _, B4, C5, D5, _, E5, _,
    C5, _, A4, _, A4, _, _, _,
    // Section B (32 steps)
    E5, _, _, _, C5, _, _, _,
    D5, _, _, _, B4, _, _, _,
    C5, _, _, _, A4, _, _, _,
    Gs4, _, _, _, B4, _, _, _,
    E5, _, _, _, C5, _, _, _,
    D5, _, _, _, B4, _, _, _,
    C5, _, E5, _, A5, _, _, _,
    Gs5, _, _, _, _, _, B5, C6,
  ],
  arpWave: 'triangle',
  arpVol: 0.016,
  arp: [
    // Section A
    A4, E4, C5, E4, A4, E4, C5, E4,
    A4, E4, C5, E4, A4, E4, C5, E4,
    Gs4, E4, B4, E4, Gs4, E4, B4, E4,
    A4, E4, C5, E4, A4, E4, _, _,
    D5, A4, F4, A4, D5, A4, F4, A4,
    C5, G4, E4, G4, C5, G4, E4, G4,
    B4, Gs4, E4, Gs4, B4, Gs4, E4, Gs4,
    A4, E4, C5, E4, A4, E4, _, _,
    // Section B
    E4, A4, C5, A4, E4, A4, C5, A4,
    E4, Gs4, B4, Gs4, E4, Gs4, B4, Gs4,
    E4, A4, C5, A4, E4, A4, C5, A4,
    E4, Gs4, B4, Gs4, E4, Gs4, B4, Gs4,
    E4, A4, C5, A4, E4, A4, C5, A4,
    E4, Gs4, B4, Gs4, E4, Gs4, B4, Gs4,
    A4, C5, E5, C5, A4, C5, E5, C5,
    Gs4, B4, E5, B4, Gs4, B4, E5, _,
  ],
  bassWave: 'triangle',
  bassVol: 0.048,
  bass: [
    // Section A
    A2, _, E3, _, A2, _, E3, _,
    A2, _, E3, _, A2, _, E3, _,
    E3, _, B3, _, E3, _, B3, _,
    A2, _, E3, _, A2, _, _, _,
    D3, _, A3, _, D3, _, A3, _,
    C3, _, G3, _, C3, _, G3, _,
    E3, _, B3, _, E3, _, B3, _,
    A2, _, E3, _, A2, _, _, _,
    // Section B
    A2, _, E3, A3, A2, _, E3, A3,
    Gs3, _, E3, B3, Gs3, _, E3, B3,
    A2, _, E3, A3, A2, _, E3, A3,
    E3, _, B3, E3, Gs3, _, B3, E3,
    A2, _, E3, A3, A2, _, E3, A3,
    Gs3, _, E3, B3, Gs3, _, E3, B3,
    A2, _, C3, E3, A3, _, E3, C3,
    E3, _, Gs3, B3, E3, _, _, _,
  ],
  drums:
    // Section A (64 steps)
    'B.H.S.H.B.H.S.H.B.H.S.H.B.H.S.H.' +
    'B.H.S.H.B.H.S.H.B.H.S.H.B.H.S.HH' +
    // Section B (64 steps)
    'BHHSBHHSBHHSBHHSBHHSBHHSBHHSBSHH' +
    'BHHSBHHSBHHSBHHSBHHSBHHSB.S.S.SS',
};

export const BGM_TRACKS: Record<BgmTrackId, BgmTrack> = {
  menu: MENU_TRACK,
  stroop: STROOP_TRACK,
  defense: DEFENSE_TRACK,
  memory: MEMORY_TRACK,
  fusion: FUSION_TRACK,
};

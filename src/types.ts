export type ColorId = 'red' | 'green' | 'blue';

export const COLORS: readonly ColorId[] = ['red', 'green', 'blue'] as const;

export interface ColorShade {
  main: string;
  light: string;
  dark: string;
}

export const COLOR_PALETTE: Record<ColorId, ColorShade> = {
  red: { main: '#FF4757', light: '#FF8590', dark: '#A61C2B' },
  green: { main: '#2ED573', light: '#7BED9F', dark: '#157A3F' },
  blue: { main: '#3B82F6', light: '#82B1FF', dark: '#1D4ED8' },
};

export const COLOR_SYMBOLS: Record<ColorId, string> = {
  red: '▲',
  green: '●',
  blue: '■',
};

export type SingleGameId = 'stroop' | 'defense' | 'memory';
export type GameId = SingleGameId | 'medley';

export type Rank = 'S' | 'A' | 'B' | 'C' | '-';
export type Lang = 'zh' | 'en';

export interface Settings {
  lang: Lang;
  sfx: boolean;
  bgm: boolean;
  colorblind: boolean;
  volume: number;
  muted: boolean;
}

export interface GameRecord {
  highScore: number;
  bestCombo: number;
  bestRank: Rank;
  plays: number;
}

export type RecordsMap = Record<GameId, GameRecord>;

export interface GameResult {
  gameId: GameId;
  score: number;
  maxCombo: number;
  rank: Rank;
  detailText: string;
  isNewRecord: boolean;
}

export interface MedleyHooks {
  speedLevel: number;
  targetCount: number;
  onProgress: (current: number, target: number) => void;
  onScore: (delta: number, combo?: number) => void;
  onDamage: () => void;
  onComplete: (bonus: number) => void;
}

export interface GameController {
  readonly id: GameId;
  readonly usesRgbButtons: boolean;
  mount(container: HTMLElement): void;
  unmount(): void;
  handleColorPress(color: ColorId): void;
  handleKeyDown(e: KeyboardEvent): boolean;
  onSettingsChange?(settings: Settings): void;
  setPaused?(paused: boolean): void;
}

export interface GameContext {
  audio: import('./audio').RetroAudio;
  getSettings: () => Settings;
  onFinish: (result: Omit<GameResult, 'rank' | 'isNewRecord'>) => void;
  onButtonModeChange?: (usesRgb: boolean) => void;
  medley?: MedleyHooks;
}

import type { ColorId, GameId, Lang } from './types';

export type I18nKey =
  | 'appTitle'
  | 'appSubtitle'
  | 'menu'
  | 'retry'
  | 'play'
  | 'score'
  | 'highScore'
  | 'combo'
  | 'maxCombo'
  | 'time'
  | 'round'
  | 'hearts'
  | 'stage'
  | 'speed'
  | 'rank'
  | 'newRecord'
  | 'gameOver'
  | 'colorRed'
  | 'colorGreen'
  | 'colorBlue'
  | 'game_stroop_title'
  | 'game_stroop_tag'
  | 'game_defense_title'
  | 'game_defense_tag'
  | 'game_memory_title'
  | 'game_memory_tag'
  | 'game_medley_title'
  | 'game_medley_tag'
  | 'stroop_rule_ink'
  | 'stroop_rule_word'
  | 'stroop_rule_flip'
  | 'stroop_timeout'
  | 'stroop_goal'
  | 'stroop_detail'
  | 'defense_perfect'
  | 'defense_good'
  | 'defense_miss'
  | 'defense_breach'
  | 'defense_goal'
  | 'defense_detail'
  | 'memory_watch'
  | 'memory_repeat'
  | 'memory_clear'
  | 'memory_wrong'
  | 'memory_timeout'
  | 'memory_goal'
  | 'memory_detail'
  | 'memory_hint'
  | 'medley_swap'
  | 'medley_speedup'
  | 'medley_detail'
  | 'keys_rgb_hint'
  | 'keys_memory_hint'
  | 'press_enter_retry'
  | 'mode_select'
  | 'footer_tip'
  | 'volDown'
  | 'volUp'
  | 'mute'
  | 'unmute'
  | 'volumeHint';

const ZH: Record<I18nKey, string> = {
  appTitle: 'RGB POCKET',
  appSubtitle: '三原色像素合輯',
  menu: '選單',
  retry: '再玩一次',
  play: '開始',
  score: '分數',
  highScore: '最高',
  combo: '連擊',
  maxCombo: '最大連擊',
  time: '時間',
  round: '回合',
  hearts: '生命',
  stage: '關卡',
  speed: '速度',
  rank: '評級',
  newRecord: '新紀錄！',
  gameOver: '遊戲結束',
  colorRed: '紅',
  colorGreen: '綠',
  colorBlue: '藍',
  game_stroop_title: '錯色陷阱',
  game_stroop_tag: '文字與顏色衝突反應',
  game_defense_title: 'RGB 像素防線',
  game_defense_tag: '三軌節奏判定攔截',
  game_memory_title: 'RGB 記憶燈陣',
  game_memory_tag: '3×3 位置與顏色記憶',
  game_medley_title: '★ RGB MIX',
  game_medley_tag: '三合一快閃混合連戰',
  stroop_rule_ink: '選「字體顏色」',
  stroop_rule_word: '選「文字意思」',
  stroop_rule_flip: '規則切換！',
  stroop_timeout: '超時！',
  stroop_goal: '答對 {n} 題',
  stroop_detail: '答對 {correct} 題',
  defense_perfect: 'PERFECT',
  defense_good: 'GOOD',
  defense_miss: 'MISS',
  defense_breach: '突破!',
  defense_goal: '攔截 {n} 顆',
  defense_detail: '攔截 {hits} 顆 · P {perfect}',
  memory_watch: '觀察燈陣...',
  memory_repeat: '輪到你了！',
  memory_clear: 'CLEAR!',
  memory_wrong: '按錯了！',
  memory_timeout: '時間到！',
  memory_goal: '記住 {n} 格燈陣',
  memory_detail: '通過 {rounds} 回合',
  memory_hint: '點格或 QWE / ASD / ZXC',
  medley_swap: '換卡帶！',
  medley_speedup: '速度提升！',
  medley_detail: '通關 {stages} 輪',
  keys_rgb_hint: '按鍵 A/S/D · 1/2/3 · ←/↓/→',
  keys_memory_hint: '使用 3×3 燈陣 · QWE / ASD / ZXC',
  press_enter_retry: 'Enter 再戰 · Esc 回選單',
  mode_select: '選擇卡帶',
  footer_tip: '點擊色鍵或鍵盤 · M 靜音 · -/+ 音量',
  volDown: '降低音量 (-)',
  volUp: '提高音量 (+)',
  mute: '靜音 (M)',
  unmute: '取消靜音 (M)',
  volumeHint: 'M 靜音 · -/+ 音量',
};

const EN: Record<I18nKey, string> = {
  appTitle: 'RGB POCKET',
  appSubtitle: '3-Color Pixel Arcade',
  menu: 'MENU',
  retry: 'RETRY',
  play: 'PLAY',
  score: 'SCORE',
  highScore: 'BEST',
  combo: 'COMBO',
  maxCombo: 'MAX COMBO',
  time: 'TIME',
  round: 'ROUND',
  hearts: 'HP',
  stage: 'STAGE',
  speed: 'SPD',
  rank: 'RANK',
  newRecord: 'NEW BEST!',
  gameOver: 'GAME OVER',
  colorRed: 'RED',
  colorGreen: 'GREEN',
  colorBlue: 'BLUE',
  game_stroop_title: 'STROOP TRAP',
  game_stroop_tag: 'Word vs Ink Color Clash',
  game_defense_title: 'PIXEL DEFENSE',
  game_defense_tag: '3-Lane Rhythm Intercept',
  game_memory_title: 'MEMORY MATRIX',
  game_memory_tag: '3x3 Position & Color',
  game_medley_title: '★ RGB MIX',
  game_medley_tag: 'Fast-Swap Medley Rush',
  stroop_rule_ink: 'PICK INK COLOR',
  stroop_rule_word: 'PICK WORD MEANING',
  stroop_rule_flip: 'RULE FLIP!',
  stroop_timeout: 'TIME UP!',
  stroop_goal: 'ANSWER {n}',
  stroop_detail: '{correct} CORRECT',
  defense_perfect: 'PERFECT',
  defense_good: 'GOOD',
  defense_miss: 'MISS',
  defense_breach: 'BREACH!',
  defense_goal: 'HIT {n} BLOCKS',
  defense_detail: '{hits} HITS · P {perfect}',
  memory_watch: 'WATCH...',
  memory_repeat: 'YOUR TURN!',
  memory_clear: 'CLEAR!',
  memory_wrong: 'WRONG!',
  memory_timeout: 'TIME UP!',
  memory_goal: 'REPEAT {n} STEPS',
  memory_detail: '{rounds} ROUNDS CLEAR',
  memory_hint: 'TAP OR QWE / ASD / ZXC',
  medley_swap: 'SWAP CARTRIDGE!',
  medley_speedup: 'SPEED UP!',
  medley_detail: '{stages} STAGES CLEAR',
  keys_rgb_hint: 'KEYS A/S/D · 1/2/3 · ←/↓/→',
  keys_memory_hint: 'USE 3x3 GRID · QWE / ASD / ZXC',
  press_enter_retry: 'Enter Retry · Esc Menu',
  mode_select: 'SELECT CARTRIDGE',
  footer_tip: 'Tap or keys · M Mute · -/+ Vol',
  volDown: 'Volume Down (-)',
  volUp: 'Volume Up (+)',
  mute: 'Mute (M)',
  unmute: 'Unmute (M)',
  volumeHint: 'M Mute · -/+ Vol',
};

const DICTS: Record<Lang, Record<I18nKey, string>> = { zh: ZH, en: EN };

export function t(
  lang: Lang,
  key: I18nKey,
  params?: Record<string, string | number>,
): string {
  let str = DICTS[lang][key] ?? DICTS.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function colorLabel(lang: Lang, color: ColorId): string {
  if (color === 'red') return t(lang, 'colorRed');
  if (color === 'green') return t(lang, 'colorGreen');
  return t(lang, 'colorBlue');
}

export function gameTitleKey(gameId: GameId): I18nKey {
  if (gameId === 'stroop') return 'game_stroop_title';
  if (gameId === 'defense') return 'game_defense_title';
  if (gameId === 'memory') return 'game_memory_title';
  return 'game_medley_title';
}

export function gameTagKey(gameId: GameId): I18nKey {
  if (gameId === 'stroop') return 'game_stroop_tag';
  if (gameId === 'defense') return 'game_defense_tag';
  if (gameId === 'memory') return 'game_memory_tag';
  return 'game_medley_tag';
}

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
  | 'game_fusion_title'
  | 'game_fusion_tag'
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
  | 'volumeHint'
  | 'settings'
  | 'close'
  | 'volume'
  | 'sfxLabel'
  | 'bgmLabel'
  | 'drumsLabel'
  | 'echoLabel'
  | 'language'
  | 'colorblindLabel'
  | 'fullscreen'
  | 'fullscreenEnter'
  | 'fullscreenExit'
  | 'fullscreenUnavailable'
  | 'on'
  | 'off'
  | 'settingsHint'
  | 'fusion_select_mode'
  | 'fusion_endless'
  | 'fusion_endless_desc'
  | 'fusion_timed'
  | 'fusion_timed_desc'
  | 'fusion_next'
  | 'fusion_lines'
  | 'fusion_level'
  | 'fusion_level_up'
  | 'fusion_chain'
  | 'fusion_wipe'
  | 'fusion_topout_pen'
  | 'fusion_goal'
  | 'fusion_detail'
  | 'keys_fusion_hint'
  | 'dpad_left'
  | 'dpad_down'
  | 'dpad_right';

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
  game_fusion_title: 'RGB 融合方塊',
  game_fusion_tag: '集滿 3 顆白塊即消除',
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
  footer_tip: '點 ⚙ 設定音量／語言／全螢幕',
  volDown: '降低音量 (-)',
  volUp: '提高音量 (+)',
  mute: '靜音 (M)',
  unmute: '取消靜音 (M)',
  volumeHint: 'M 靜音 · -/+ 音量',
  settings: '設定',
  close: '完成',
  volume: '主音量',
  sfxLabel: '音效 SFX',
  bgmLabel: '音樂 BGM',
  drumsLabel: '鼓點 DRUMS',
  echoLabel: '回音 ECHO',
  language: '語言',
  colorblindLabel: '色覺輔助 ▲●■',
  fullscreen: '全螢幕',
  fullscreenEnter: '開啟全螢幕',
  fullscreenExit: '退出全螢幕',
  fullscreenUnavailable: '不支援',
  on: '開',
  off: '關',
  settingsHint: 'M 靜音 · -/+ 音量 · F 全螢幕 · Esc 關閉',
  fusion_select_mode: '選擇模式',
  fusion_endless: '無盡模式',
  fusion_endless_desc: '封頂結束 · 每次消除升級加速',
  fusion_timed: '90 秒衝分',
  fusion_timed_desc: '限時衝分 · 觸頂扣300清頂部',
  fusion_next: '下2顆',
  fusion_lines: '消除',
  fusion_level: '等級',
  fusion_level_up: 'LEVEL UP!',
  fusion_chain: 'CHAIN x{n}!',
  fusion_wipe: '白塊 x{n} 消除!',
  fusion_topout_pen: '觸頂 -300',
  fusion_goal: '三白消除 {n} 次',
  fusion_detail: '消除 {lines} 次 · 最高連鎖 x{chain}',
  keys_fusion_hint: 'A/D 或 ←/→ 移動 · S/↓ 加速 · Space/↑ 瞬落',
  dpad_left: '左',
  dpad_down: '加速',
  dpad_right: '右',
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
  game_fusion_title: 'RGB FUSION',
  game_fusion_tag: 'Match 3 White Blocks',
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
  footer_tip: 'Tap ⚙ for Volume / Lang / Fullscreen',
  volDown: 'Volume Down (-)',
  volUp: 'Volume Up (+)',
  mute: 'Mute (M)',
  unmute: 'Unmute (M)',
  volumeHint: 'M Mute · -/+ Vol',
  settings: 'SETTINGS',
  close: 'DONE',
  volume: 'VOLUME',
  sfxLabel: 'SFX',
  bgmLabel: 'BGM',
  drumsLabel: 'DRUMS',
  echoLabel: 'ECHO',
  language: 'LANGUAGE',
  colorblindLabel: 'SYMBOLS ▲●■',
  fullscreen: 'FULLSCREEN',
  fullscreenEnter: 'ENTER',
  fullscreenExit: 'EXIT',
  fullscreenUnavailable: 'N/A',
  on: 'ON',
  off: 'OFF',
  settingsHint: 'M Mute · -/+ Vol · F Fullscreen · Esc Close',
  fusion_select_mode: 'SELECT MODE',
  fusion_endless: 'ENDLESS',
  fusion_endless_desc: 'Top-out ends · Speed rises',
  fusion_timed: '90s RUSH',
  fusion_timed_desc: '90s rush · Top-out -300 & clear',
  fusion_next: 'NEXT',
  fusion_lines: 'CLEARS',
  fusion_level: 'LV',
  fusion_level_up: 'LEVEL UP!',
  fusion_chain: 'CHAIN x{n}!',
  fusion_wipe: 'WHITE x{n}!',
  fusion_topout_pen: 'TOP -300',
  fusion_goal: 'CLEAR {n} MATCH',
  fusion_detail: '{lines} CLEARS · CHAIN x{chain}',
  keys_fusion_hint: 'A/D or ←/→ Move · S/↓ Drop · Space/↑ Slam',
  dpad_left: 'LEFT',
  dpad_down: 'DROP',
  dpad_right: 'RIGHT',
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
  if (gameId === 'fusion') return 'game_fusion_title';
  return 'game_medley_title';
}

export function gameTagKey(gameId: GameId): I18nKey {
  if (gameId === 'stroop') return 'game_stroop_tag';
  if (gameId === 'defense') return 'game_defense_tag';
  if (gameId === 'memory') return 'game_memory_tag';
  if (gameId === 'fusion') return 'game_fusion_tag';
  return 'game_medley_tag';
}

import type { GameRecord, Rank, RecordId, RecordsMap, Settings } from './types';

const SETTINGS_KEY = 'rgb_pocket_settings_v1';
const RECORDS_KEY = 'rgb_pocket_records_v1';

const DEFAULT_SETTINGS: Settings = {
  lang: 'zh',
  sfx: true,
  bgm: true,
  drums: true,
  echo: true,
  colorblind: false,
  volume: 80,
  muted: false,
};

const EMPTY_RECORD: GameRecord = {
  highScore: 0,
  bestCombo: 0,
  bestRank: '-',
  plays: 0,
};

const RANK_ORDER: Record<Rank, number> = {
  '-': 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

const RANK_THRESHOLDS: Record<RecordId, { S: number; A: number; B: number }> = {
  stroop: { S: 2800, A: 1800, B: 1000 },
  defense: { S: 3500, A: 2200, B: 1200 },
  memory: { S: 2200, A: 1300, B: 600 },
  fusion_endless: { S: 4500, A: 2600, B: 1200 },
  fusion_timed: { S: 3800, A: 2200, B: 1000 },
  medley: { S: 4000, A: 2500, B: 1300 },
};

const ALL_RECORD_IDS: readonly RecordId[] = [
  'stroop',
  'defense',
  'memory',
  'fusion_endless',
  'fusion_timed',
  'medley',
];

export function computeRank(recordId: RecordId, score: number): Rank {
  const th = RANK_THRESHOLDS[recordId];
  if (score >= th.S) return 'S';
  if (score >= th.A) return 'A';
  if (score >= th.B) return 'B';
  return 'C';
}

export function getFusionBestSummary(records: RecordsMap): {
  highScore: number;
  bestRank: Rank;
} {
  const e = records.fusion_endless;
  const tm = records.fusion_timed;
  return {
    highScore: Math.max(e.highScore, tm.highScore),
    bestRank: RANK_ORDER[e.bestRank] >= RANK_ORDER[tm.bestRank] ? e.bestRank : tm.bestRank,
  };
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const rawVol = typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
      ? Math.round(parsed.volume / 10) * 10
      : 80;
    const volume = Math.max(0, Math.min(100, rawVol));
    return {
      lang: parsed.lang === 'en' ? 'en' : 'zh',
      sfx: typeof parsed.sfx === 'boolean' ? parsed.sfx : true,
      bgm: typeof parsed.bgm === 'boolean' ? parsed.bgm : true,
      drums: typeof parsed.drums === 'boolean' ? parsed.drums : true,
      echo: typeof parsed.echo === 'boolean' ? parsed.echo : true,
      colorblind: typeof parsed.colorblind === 'boolean' ? parsed.colorblind : false,
      volume,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function defaultRecords(): RecordsMap {
  return {
    stroop: { ...EMPTY_RECORD },
    defense: { ...EMPTY_RECORD },
    memory: { ...EMPTY_RECORD },
    fusion_endless: { ...EMPTY_RECORD },
    fusion_timed: { ...EMPTY_RECORD },
    medley: { ...EMPTY_RECORD },
  };
}

export function loadRecords(): RecordsMap {
  const base = defaultRecords();
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<RecordsMap>;
    for (const id of ALL_RECORD_IDS) {
      const rec = parsed[id];
      if (rec && typeof rec === 'object') {
        base[id] = {
          highScore: Number.isFinite(rec.highScore) ? Math.max(0, Math.floor(rec.highScore)) : 0,
          bestCombo: Number.isFinite(rec.bestCombo) ? Math.max(0, Math.floor(rec.bestCombo)) : 0,
          bestRank:
            rec.bestRank === 'S' ||
            rec.bestRank === 'A' ||
            rec.bestRank === 'B' ||
            rec.bestRank === 'C'
              ? rec.bestRank
              : '-',
          plays: Number.isFinite(rec.plays) ? Math.max(0, Math.floor(rec.plays)) : 0,
        };
      }
    }
    return base;
  } catch {
    return base;
  }
}

export function saveGameResult(
  recordId: RecordId,
  score: number,
  maxCombo: number,
): { rank: Rank; isNewRecord: boolean; records: RecordsMap } {
  const records = loadRecords();
  const prev = records[recordId];
  const safeScore = Math.max(0, Math.floor(score));
  const safeCombo = Math.max(0, Math.floor(maxCombo));
  const rank = computeRank(recordId, safeScore);
  const isNewRecord = safeScore > prev.highScore;

  records[recordId] = {
    highScore: isNewRecord ? safeScore : prev.highScore,
    bestCombo: Math.max(prev.bestCombo, safeCombo),
    bestRank: RANK_ORDER[rank] > RANK_ORDER[prev.bestRank] ? rank : prev.bestRank,
    plays: prev.plays + 1,
  };

  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage failures
  }

  return { rank, isNewRecord, records };
}

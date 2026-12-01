/**
 * Runic 關卡模式獨立本機存檔（`runic.stages.v1`）
 *
 * - 與無盡模式 `runic.saveState.v1` 完全隔離。
 * - 儲存各關最佳紀錄、主線依序解鎖與戰帖跳級標記、以及進行中關卡完整狀態（含 dropRngState 與 actions）供中斷續玩零漂移。
 */
import { GridState, RuneLevel, RuneType } from '../../types';
import { GRID_SIZE, RUNE_TYPES } from '../../constants';
import { createEmptyCounters, RuneCounters } from './saveState';
import {
  compareStageRecords,
  computeStageStars,
  getStageById,
  StageBadgeId,
  StageMetrics,
  STAGES,
} from '../game/stageCatalog';
import { MoveRhythmTier, STAGE_ACTION_COUNT } from '../game/stageEngine';

export const STAGE_STORAGE_KEY = 'runic.stages.v1';
const STAGE_STORAGE_VERSION = 1;

const ALL_LEVELS: readonly RuneLevel[] = [
  RuneLevel.Drop,
  RuneLevel.Gem,
  RuneLevel.Crystal,
  RuneLevel.Tome,
  RuneLevel.Blade,
];

const VALID_RHYTHM_TIERS = new Set<MoveRhythmTier>(['none', 'basic', 'good', 'great', 'epic']);

export interface StageBestRecord {
  stageId: number;
  bestMoves: number;
  bestScore: number;
  bestSingleMoveScore: number;
  bestCombo: number;
  stars: 1 | 2 | 3;
  bestReplayCode: string;
  clearedMainline: boolean;
  clearedViaChallenge: boolean;
  updatedAt: number;
}

export interface StoredRivalChallenge {
  code: string;
  stageId: number;
  clearMoves: number;
  clearScore: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  stars: 0 | 1 | 2 | 3;
  badgeId: StageBadgeId;
  rhythm?: MoveRhythmTier[];
  actions?: number[];
}

export interface ActiveStageRun {
  stageId: number;
  grid: GridState;
  dropRngState: number;
  nextRuneSeq: number;
  metrics: StageMetrics;
  actions: number[];
  rhythm: MoveRhythmTier[];
  viaChallenge: boolean;
  rivalChallenge: StoredRivalChallenge | null;
  savedAt: number;
}

export interface StageStorageData {
  version: number;
  records: Record<number, StageBestRecord>;
  activeRun: ActiveStageRun | null;
  updatedAt: number;
}

export interface RecordStageClearInput {
  stageId: number;
  clearMoves: number;
  clearScore: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  replayCode: string;
  viaChallenge?: boolean;
}

export interface StageProgressSummary {
  clearedCount: number;
  totalStages: number;
  totalStars: number;
  maxStars: number;
}

const storageAvailable = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
};

const readNonNegInt = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;

const readUint32 = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value >>> 0 : null;

const sanitizeCounters = (raw: unknown): RuneCounters => {
  const counters = createEmptyCounters();
  if (!raw || typeof raw !== 'object') return counters;
  for (const type of RUNE_TYPES) {
    const entry = (raw as Record<string, unknown>)[type];
    if (!entry || typeof entry !== 'object') continue;
    for (const lv of ALL_LEVELS) {
      const val = (entry as Record<string, unknown>)[lv];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        counters[type][lv] = Math.floor(val);
      }
    }
  }
  return counters;
};

const sanitizeGrid = (raw: unknown): GridState | null => {
  if (!Array.isArray(raw) || raw.length !== GRID_SIZE * GRID_SIZE) return null;
  const grid: GridState = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const cell = raw[i] as { rune?: unknown } | null | undefined;
    if (!cell || typeof cell !== 'object') return null;
    const position = { id: i, x: i % GRID_SIZE, y: Math.floor(i / GRID_SIZE) };
    const rune = cell.rune;
    if (rune === null || rune === undefined) {
      grid.push({ ...position, rune: null });
      continue;
    }
    if (typeof rune !== 'object') return null;
    const candidate = rune as { id?: unknown; type?: unknown; level?: unknown };
    if (typeof candidate.id !== 'string' || candidate.id.length === 0 || seenIds.has(candidate.id)) {
      return null;
    }
    if (!RUNE_TYPES.includes(candidate.type as RuneType)) return null;
    if (
      typeof candidate.level !== 'number' ||
      !Number.isInteger(candidate.level) ||
      candidate.level < RuneLevel.Drop ||
      candidate.level > RuneLevel.Blade
    ) {
      return null;
    }
    seenIds.add(candidate.id);
    grid.push({
      ...position,
      rune: {
        id: candidate.id,
        type: candidate.type as RuneType,
        level: candidate.level as RuneLevel,
      },
    });
  }
  return grid;
};

const sanitizeRhythm = (raw: unknown): MoveRhythmTier[] => {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is MoveRhythmTier => VALID_RHYTHM_TIERS.has(item as MoveRhythmTier));
};

const sanitizeActions = (raw: unknown): number[] | null => {
  if (!Array.isArray(raw)) return null;
  const actions: number[] = [];
  for (const item of raw) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item >= STAGE_ACTION_COUNT) {
      return null;
    }
    actions.push(item);
  }
  return actions;
};

const sanitizeRival = (raw: unknown): StoredRivalChallenge | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.code !== 'string' || obj.code.length === 0) return null;
  const stageId = readNonNegInt(obj.stageId);
  if (!getStageById(stageId)) return null;
  const clearMoves = readNonNegInt(obj.clearMoves);
  if (clearMoves <= 0) return null;
  const starsRaw = readNonNegInt(obj.stars);
  const stars = (starsRaw >= 1 && starsRaw <= 3 ? starsRaw : 0) as 0 | 1 | 2 | 3;
  const actions = Array.isArray(obj.actions) ? sanitizeActions(obj.actions) ?? undefined : undefined;
  const rhythm = Array.isArray(obj.rhythm) ? sanitizeRhythm(obj.rhythm) : undefined;

  return {
    code: obj.code,
    stageId,
    clearMoves,
    clearScore: readNonNegInt(obj.clearScore),
    maxSingleMoveScore: readNonNegInt(obj.maxSingleMoveScore),
    maxCombo: readNonNegInt(obj.maxCombo),
    stars,
    badgeId: (typeof obj.badgeId === 'string' ? obj.badgeId : 'none') as StageBadgeId,
    rhythm,
    actions,
  };
};

const sanitizeRecord = (raw: unknown): StageBestRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const stageId = readNonNegInt(obj.stageId);
  const stage = getStageById(stageId);
  if (!stage) return null;
  const bestMoves = readNonNegInt(obj.bestMoves);
  if (bestMoves <= 0 || bestMoves > stage.moveLimit) return null;

  const starsVal = computeStageStars(stage, bestMoves);
  if (starsVal === 0) return null;

  return {
    stageId,
    bestMoves,
    bestScore: readNonNegInt(obj.bestScore),
    bestSingleMoveScore: readNonNegInt(obj.bestSingleMoveScore),
    bestCombo: readNonNegInt(obj.bestCombo),
    stars: starsVal,
    bestReplayCode: typeof obj.bestReplayCode === 'string' ? obj.bestReplayCode : '',
    clearedMainline: Boolean(obj.clearedMainline),
    clearedViaChallenge: Boolean(obj.clearedViaChallenge),
    updatedAt: readNonNegInt(obj.updatedAt),
  };
};

const sanitizeActiveRun = (raw: unknown): ActiveStageRun | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const stageId = readNonNegInt(obj.stageId);
  if (!getStageById(stageId)) return null;
  const grid = sanitizeGrid(obj.grid);
  if (!grid) return null;
  const dropRngState = readUint32(obj.dropRngState);
  if (dropRngState === null) return null;
  const actions = sanitizeActions(obj.actions);
  if (!actions) return null;

  const rawMetrics = (obj.metrics && typeof obj.metrics === 'object'
    ? obj.metrics
    : {}) as Record<string, unknown>;

  const metrics: StageMetrics = {
    score: readNonNegInt(rawMetrics.score),
    moves: readNonNegInt(rawMetrics.moves, actions.length),
    maxSingleMoveScore: readNonNegInt(rawMetrics.maxSingleMoveScore),
    maxCombo: readNonNegInt(rawMetrics.maxCombo),
    bigMergeCount: readNonNegInt(rawMetrics.bigMergeCount),
    discardsUsed: readNonNegInt(rawMetrics.discardsUsed),
    lv5Blasts: readNonNegInt(rawMetrics.lv5Blasts),
    runeStats: sanitizeCounters(rawMetrics.runeStats),
  };

  return {
    stageId,
    grid,
    dropRngState,
    nextRuneSeq: readNonNegInt(obj.nextRuneSeq),
    metrics,
    actions,
    rhythm: sanitizeRhythm(obj.rhythm),
    viaChallenge: Boolean(obj.viaChallenge),
    rivalChallenge: sanitizeRival(obj.rivalChallenge),
    savedAt: readNonNegInt(obj.savedAt),
  };
};

/** 建立空白關卡存檔資料。 */
export const createEmptyStageStorage = (): StageStorageData => ({
  version: STAGE_STORAGE_VERSION,
  records: {},
  activeRun: null,
  updatedAt: 0,
});

/** 讀取關卡本機存檔；不存在、損壞或版本不符時回傳空白存檔。 */
export const loadStageStorage = (): StageStorageData => {
  if (!storageAvailable()) return createEmptyStageStorage();
  try {
    const raw = localStorage.getItem(STAGE_STORAGE_KEY);
    if (!raw) return createEmptyStageStorage();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== STAGE_STORAGE_VERSION) {
      return createEmptyStageStorage();
    }

    const records: Record<number, StageBestRecord> = {};
    if (parsed.records && typeof parsed.records === 'object') {
      for (const value of Object.values(parsed.records as Record<string, unknown>)) {
        const rec = sanitizeRecord(value);
        if (rec) {
          records[rec.stageId] = rec;
        }
      }
    }

    return {
      version: STAGE_STORAGE_VERSION,
      records,
      activeRun: sanitizeActiveRun(parsed.activeRun),
      updatedAt: readNonNegInt(parsed.updatedAt),
    };
  } catch (error) {
    console.warn('[stageStorage] 無法讀取關卡存檔，改用空白紀錄。', error);
    return createEmptyStageStorage();
  }
};

/** 寫入完整關卡存檔。 */
export const saveStageStorage = (data: StageStorageData): void => {
  if (!storageAvailable()) return;
  try {
    const payload: StageStorageData = {
      ...data,
      version: STAGE_STORAGE_VERSION,
      updatedAt: Date.now(),
    };
    localStorage.setItem(STAGE_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.warn('[stageStorage] 無法寫入關卡存檔。', error);
  }
};

/** 清除關卡存檔。 */
export const clearStageStorage = (): void => {
  if (!storageAvailable()) return;
  try {
    localStorage.removeItem(STAGE_STORAGE_KEY);
  } catch {
    // 儲存空間不可用時視同已清除
  }
};

/**
 * 判斷關卡是否已在主線依序解鎖：
 * - S1 預設解鎖。
 * - S2..S8 需前一關具備 `clearedMainline === true`（透過好友戰帖跳級通關不解鎖後續主線）。
 */
export const isStageMainlineUnlocked = (stageId: number, store: StageStorageData): boolean => {
  const stage = getStageById(stageId);
  if (!stage) return false;
  if (stageId === 1) return true;
  return Boolean(store.records[stageId - 1]?.clearedMainline);
};

/**
 * 記錄一次通關成績並回傳更新後的存檔物件（不自動覆寫既有 `clearedMainline = true`）：
 * - 勝負排序嚴格依 `compareStageRecords`（步數少勝 > 分數高勝 > 單步最高爆發勝）。
 * - 透過好友戰帖跳級挑戰未解鎖關卡時，保留最佳成績與星級並標記 `clearedViaChallenge = true`，但不設 `clearedMainline = true`。
 */
export const recordStageClear = (
  store: StageStorageData,
  input: RecordStageClearInput,
): { store: StageStorageData; isNewBest: boolean; record: StageBestRecord } => {
  const stage = getStageById(input.stageId);
  if (!stage) {
    throw new RangeError(`Unknown stageId: ${input.stageId}`);
  }
  const stars = computeStageStars(stage, input.clearMoves);
  if (stars === 0) {
    throw new RangeError(`Invalid clearMoves ${input.clearMoves} for stage ${input.stageId}`);
  }

  const prev = store.records[input.stageId];
  const unlockedOnMainline = isStageMainlineUnlocked(input.stageId, store);
  const viaChallenge = Boolean(input.viaChallenge);
  const countsAsMainline = !viaChallenge || unlockedOnMainline;

  const isNewBest =
    !prev ||
    compareStageRecords(
      {
        clearMoves: input.clearMoves,
        clearScore: input.clearScore,
        maxSingleMoveScore: input.maxSingleMoveScore,
      },
      {
        clearMoves: prev.bestMoves,
        clearScore: prev.bestScore,
        maxSingleMoveScore: prev.bestSingleMoveScore,
      },
    ) > 0;

  const now = Date.now();
  const nextRecord: StageBestRecord = isNewBest
    ? {
        stageId: input.stageId,
        bestMoves: input.clearMoves,
        bestScore: input.clearScore,
        bestSingleMoveScore: input.maxSingleMoveScore,
        bestCombo: Math.max(prev?.bestCombo ?? 0, input.maxCombo),
        stars,
        bestReplayCode: input.replayCode,
        clearedMainline: Boolean(prev?.clearedMainline || countsAsMainline),
        clearedViaChallenge: Boolean(prev?.clearedViaChallenge || viaChallenge),
        updatedAt: now,
      }
    : {
        ...prev,
        bestCombo: Math.max(prev.bestCombo, input.maxCombo),
        clearedMainline: Boolean(prev.clearedMainline || countsAsMainline),
        clearedViaChallenge: Boolean(prev.clearedViaChallenge || viaChallenge),
        updatedAt: now,
      };

  const nextStore: StageStorageData = {
    ...store,
    records: {
      ...store.records,
      [input.stageId]: nextRecord,
    },
    activeRun: store.activeRun?.stageId === input.stageId ? null : store.activeRun,
    updatedAt: now,
  };

  return { store: nextStore, isNewBest, record: nextRecord };
};

/** 儲存（或清空）進行中的關卡狀態，並持久化到 localStorage。 */
export const saveActiveStageRun = (run: ActiveStageRun | null): StageStorageData => {
  const current = loadStageStorage();
  const next: StageStorageData = {
    ...current,
    activeRun: run ? { ...run, savedAt: Date.now() } : null,
    updatedAt: Date.now(),
  };
  saveStageStorage(next);
  return next;
};

/** 讀取進行中的關卡狀態（若無或無效回傳 null）。 */
export const loadActiveStageRun = (): ActiveStageRun | null => loadStageStorage().activeRun;

/** 彙總首頁榮譽條所需的通關數與總星數。 */
export const getStageProgressSummary = (store: StageStorageData): StageProgressSummary => {
  let clearedCount = 0;
  let totalStars = 0;
  for (const stage of STAGES) {
    const rec = store.records[stage.id];
    if (rec) {
      clearedCount += 1;
      totalStars += rec.stars;
    }
  }
  return {
    clearedCount,
    totalStages: STAGES.length,
    totalStars,
    maxStars: STAGES.length * 3,
  };
};

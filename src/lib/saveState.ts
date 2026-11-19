/**
 * Runic 本機紀錄（Save State）
 *
 * - 完整關閉遊戲後重開：自動還原上次版面、分數、步數與圖鑑／煉金手札進度。
 * - 儲存於 localStorage（Android WebView 的本機儲存空間），
 *   搭配 AndroidManifest 的備份規則（backup_rules / data_extraction_rules），
 *   讓紀錄在裝置轉移（雲端備份還原 / 裝置對裝置搬移）時一併跟隨。
 * - 唯一的清除途徑：遊戲內的「重新開始（重置）」按鈕（resetGame → clearRunicSave）。
 */
import { GridState, RuneLevel, RuneType } from '../../types';
import { GRID_SIZE, RUNE_TYPES } from '../../constants';

export const SAVE_KEY = 'runic.saveState.v1';
const SAVE_VERSION = 1;

const ALL_LEVELS: RuneLevel[] = [
  RuneLevel.Drop,
  RuneLevel.Gem,
  RuneLevel.Crystal,
  RuneLevel.Tome,
  RuneLevel.Blade,
];

export type RuneCounters = Record<RuneType, Record<RuneLevel, number>>;

export interface RunicSavePayload {
  grid: GridState;
  score: number;
  moves: number;
  runeStats: RuneCounters;
  collection: RuneCounters;
}

export interface RunicSaveState extends RunicSavePayload {
  version: number;
  savedAt: number;
}

const storageAvailable = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
};

export const createEmptyCounters = (): RuneCounters => {
  const counters = {} as RuneCounters;
  RUNE_TYPES.forEach(type => {
    counters[type] = {} as Record<RuneLevel, number>;
    ALL_LEVELS.forEach(level => {
      counters[type][level] = 0;
    });
  });
  return counters;
};

/** 驗證並補齊計數資料（缺的類型／等級補 0，非法值忽略）。 */
const sanitizeCounters = (raw: unknown): RuneCounters => {
  const counters = createEmptyCounters();
  if (!raw || typeof raw !== 'object') return counters;
  RUNE_TYPES.forEach(type => {
    const typeEntry = (raw as Record<string, unknown>)[type];
    if (!typeEntry || typeof typeEntry !== 'object') return;
    ALL_LEVELS.forEach(level => {
      const value = (typeEntry as Record<string, unknown>)[level];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        counters[type][level] = Math.floor(value);
      }
    });
  });
  return counters;
};

/**
 * 驗證棋盤資料：必須是 36 格、座標由索引重建、符文類型／等級合法且 ID 不重複。
 * 還原時捨棄 isNew / justMerged / fallRows / clearFx / isDeleted 等過場動畫旗標。
 */
const sanitizeGrid = (raw: unknown): GridState | null => {
  if (!Array.isArray(raw) || raw.length !== GRID_SIZE * GRID_SIZE) return null;
  const grid: GridState = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const cell = raw[i] as { rune?: unknown } | null | undefined;
    if (!cell || typeof cell !== 'object') return null;
    const position = { id: i, x: i % GRID_SIZE, y: Math.floor(i / GRID_SIZE) };
    const rune = (cell as { rune?: unknown }).rune;
    if (rune === null || rune === undefined) {
      grid.push({ ...position, rune: null });
      continue;
    }
    if (typeof rune !== 'object') return null;
    const candidate = rune as { id?: unknown; type?: unknown; level?: unknown };
    if (typeof candidate.id !== 'string' || candidate.id.length === 0 || seenIds.has(candidate.id)) return null;
    if (!RUNE_TYPES.includes(candidate.type as RuneType)) return null;
    const level = candidate.level;
    if (typeof level !== 'number' || !Number.isInteger(level) || level < RuneLevel.Drop || level > RuneLevel.Blade) return null;
    seenIds.add(candidate.id);
    grid.push({
      ...position,
      rune: { id: candidate.id, type: candidate.type as RuneType, level: level as RuneLevel },
    });
  }
  return grid;
};

const readCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;

/** 讀取本機紀錄；不存在／損壞／版本不符時回傳 null（改用全新棋局）。 */
export const loadRunicSave = (): RunicSaveState | null => {
  if (!storageAvailable()) return null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) return null;
    const grid = sanitizeGrid(parsed.grid);
    if (!grid) return null;
    return {
      version: SAVE_VERSION,
      savedAt: readCount(parsed.savedAt),
      grid,
      score: readCount(parsed.score),
      moves: readCount(parsed.moves),
      runeStats: sanitizeCounters(parsed.runeStats),
      collection: sanitizeCounters(parsed.collection),
    };
  } catch (error) {
    console.warn('[saveState] 無法讀取本機紀錄，改用全新棋局。', error);
    return null;
  }
};

/** 寫入本機紀錄（建議以節流方式呼叫，離開頁面前再補寫一次）。 */
export const saveRunicSave = (payload: RunicSavePayload): void => {
  if (!storageAvailable()) return;
  try {
    const state: RunicSaveState = { ...payload, version: SAVE_VERSION, savedAt: Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('[saveState] 無法寫入本機紀錄。', error);
  }
};

/** 清除本機紀錄（僅由遊戲內「重置」按鈕呼叫）。 */
export const clearRunicSave = (): void => {
  if (!storageAvailable()) return;
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // 儲存空間不可用時視同已清除
  }
};

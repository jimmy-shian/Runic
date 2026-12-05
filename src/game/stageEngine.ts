/**
 * Runic 關卡模式確定性核心引擎（Core v1.1）
 *
 * - 複用 `boardEngine.ts` 的 `findMatches`、`getInnerNeighbors`、`incrementRuneMatrix`、`createInitialStats`。
 * - 純整數定點計分、雙流 Mulberry32、80 種合法動作編解碼、Wordle 步數節奏分類與完整重播驗真。
 */
import { GridState, Rune, RuneLevel, RuneType } from '../../types';
import { GRID_SIZE, RUNE_TYPES } from '../../constants';
import {
  createInitialStats,
  findMatches,
  getInnerNeighbors,
  incrementRuneMatrix,
  MatchCluster,
  RuneMatrixUpdate,
} from './boardEngine';
import { createMulberry32, deriveDropSeed } from './deterministicRng';
import {
  allocateFeedbackPopups,
  collectLv5BlastGeometry,
  computeFixedPointWaveScore,
  computeStageComboMult10,
  computeStageMultiMult10,
  computeStageShapeMult100,
  FeedbackScorePopup,
  pickClusterAnchorCell,
  PopupWeightDraft,
  STAGE_BASE_LEVEL_SCORE as SHARED_STAGE_BASE_LEVEL_SCORE,
  STAGE_SCORING_CONFIG,
} from './scoring';
import {
  computeBadgeId,
  computeStageStars,
  computeStageTotalScore,
  evaluateStageGoals,
  getStageById,
  StageBadgeId,
  StageDefinition,
  StageGoalEvaluation,
  StageMetrics,
} from './stageCatalog';

export const STAGE_CELL_COUNT = GRID_SIZE * GRID_SIZE;
export const STAGE_ACTION_COUNT = 80;

/** 外框 20 格索引表（升序，由 getInnerNeighbors 衍生，對應動作碼 60..79）。 */
export const BORDER_CELL_INDICES: readonly number[] = Array.from(
  { length: STAGE_CELL_COUNT },
  (_, idx) => idx,
).filter(idx => getInnerNeighbors(idx).length > 0);

const BORDER_INDEX_TO_OFFSET = new Map<number, number>(
  BORDER_CELL_INDICES.map((cellIdx, offset) => [cellIdx, offset]),
);

const RUNE_TYPE_TO_INDEX: Record<RuneType, number> = {
  [RuneType.Fire]: 0,
  [RuneType.Water]: 1,
  [RuneType.Wood]: 2,
  [RuneType.Earth]: 3,
  [RuneType.Lightning]: 4,
};

export const STAGE_BASE_LEVEL_SCORE: Record<number, number> = {
  ...SHARED_STAGE_BASE_LEVEL_SCORE,
};

export const STAGE_LV5_BLAST_BASE = STAGE_SCORING_CONFIG.lv5BlastBase;
export const STAGE_LV5_BLAST_PER_CELL = STAGE_SCORING_CONFIG.lv5BlastPerCell;
export const STAGE_LV5_DISCARD_BONUS = STAGE_SCORING_CONFIG.lv5DiscardBonus;

export type StageAction =
  | { readonly kind: 'swap'; readonly from: number; readonly to: number }
  | { readonly kind: 'discard'; readonly index: number };

export type MoveRhythmTier = 'none' | 'basic' | 'good' | 'great' | 'epic';

export const RHYTHM_EMOJI: Record<MoveRhythmTier, string> = {
  none: '⬜',
  basic: '🟦',
  good: '🟩',
  great: '🟨',
  epic: '🟪',
};

export interface StageStepSummary {
  stepScore: number;
  stepCombo: number;
  maxClusterCount: number;
  maxMulti: number;
  maxProducedLevel: number;
  lv5Blasts: number;
}

export interface StageInitialGridResult {
  grid: GridState;
  dropRngState: number;
  nextRuneSeq: number;
  hasInitialMatch: boolean;
}

export interface StageGravityResult {
  grid: GridState;
  applied: boolean;
  spawned: Rune[];
  dropRngState: number;
  nextRuneSeq: number;
}

export interface StageWaveResult {
  grid: GridState;
  waveScore: number;
  multiMult10: number;
  comboMult10: number;
  multiCount: number;
  statsUpdates: RuneMatrixUpdate[];
  bigShapeCount: number;
  maxClusterCount: number;
  maxProducedLevel: number;
  lv5BlastCount: number;
  hasHighLevelUpgrade: boolean;
  hasLv5Blast: boolean;
  lv5ProducedCells: number[];
  blastRows: number[];
  blastCols: number[];
  blastCells: number[];
  popups: FeedbackScorePopup[];
  nextRuneSeq: number;
}

export interface StageRuntimeState {
  stageId: number;
  grid: GridState;
  dropRngState: number;
  nextRuneSeq: number;
  metrics: StageMetrics;
  actions: number[];
  rhythm: MoveRhythmTier[];
  cleared: boolean;
  failed: boolean;
}

export type StageMoveErrorReason =
  | 'unknown_stage'
  | 'invalid_action_id'
  | 'empty_cell'
  | 'identical_swap'
  | 'already_ended';

export interface StageMoveResult {
  valid: boolean;
  errorReason?: StageMoveErrorReason;
  actionId: number;
  state: StageRuntimeState;
  stepSummary: StageStepSummary;
  rhythmTier: MoveRhythmTier;
  waves: StageWaveResult[];
  evaluation: StageGoalEvaluation;
  clearedThisMove: boolean;
}

export type StageReplayErrorReason =
  | 'unknown_stage'
  | 'invalid_action_id'
  | 'invalid_move';

export interface StageReplayResult {
  valid: boolean;
  errorReason?: StageReplayErrorReason;
  failedMoveIndex?: number;
  stage?: StageDefinition;
  cleared: boolean;
  clearedExactlyOnLastMove: boolean;
  firstClearMoveIndex: number | null;
  metrics: StageMetrics;
  rhythm: MoveRhythmTier[];
  rhythmBar: string;
  stars: 0 | 1 | 2 | 3;
  totalScore: number;
  badgeId: StageBadgeId;
  finalState?: StageRuntimeState;
}

export const computeShapeMult100 = computeStageShapeMult100;

export const computeMultiMult10 = computeStageMultiMult10;

export const computeComboMult10 = computeStageComboMult10;

/** 將合法動作編碼為 0..79；若非合法動作回傳 -1。 */
export const encodeStageAction = (action: StageAction): number => {
  if (action.kind === 'swap') {
    const a = Math.min(action.from, action.to);
    const b = Math.max(action.from, action.to);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b >= STAGE_CELL_COUNT || a === b) {
      return -1;
    }
    const ax = a % GRID_SIZE;
    const ay = Math.floor(a / GRID_SIZE);
    const bx = b % GRID_SIZE;
    const by = Math.floor(b / GRID_SIZE);

    // 水平交換：0..29
    if (ay === by && bx === ax + 1) {
      return ay * (GRID_SIZE - 1) + ax;
    }
    // 垂直交換：30..59
    if (ax === bx && by === ay + 1) {
      return 30 + ay * GRID_SIZE + ax;
    }
    return -1;
  }

  // 外框 20 格銷毀：60..79
  if (!Number.isInteger(action.index)) return -1;
  const offset = BORDER_INDEX_TO_OFFSET.get(action.index);
  return offset === undefined ? -1 : 60 + offset;
};

/** 將動作碼 0..79 解碼為結構化動作；超出範圍回傳 null。 */
export const decodeStageAction = (actionId: number): StageAction | null => {
  if (!Number.isInteger(actionId) || actionId < 0 || actionId >= STAGE_ACTION_COUNT) {
    return null;
  }
  if (actionId < 30) {
    const y = Math.floor(actionId / (GRID_SIZE - 1));
    const x = actionId % (GRID_SIZE - 1);
    const from = y * GRID_SIZE + x;
    return { kind: 'swap', from, to: from + 1 };
  }
  if (actionId < 60) {
    const offset = actionId - 30;
    const y = Math.floor(offset / GRID_SIZE);
    const x = offset % GRID_SIZE;
    const from = y * GRID_SIZE + x;
    return { kind: 'swap', from, to: from + GRID_SIZE };
  }
  const borderIdx = BORDER_CELL_INDICES[actionId - 60];
  return borderIdx === undefined ? null : { kind: 'discard', index: borderIdx };
};

/** 驗證指定動作於目前盤面是否合法（同色同級交換或空格皆判無效）。 */
export const validateStageActionOnGrid = (
  grid: GridState,
  actionId: number,
): { valid: true; action: StageAction } | { valid: false; reason: StageMoveErrorReason } => {
  const action = decodeStageAction(actionId);
  if (!action) return { valid: false, reason: 'invalid_action_id' };

  if (action.kind === 'swap') {
    const ra = grid[action.from]?.rune;
    const rb = grid[action.to]?.rune;
    if (!ra || !rb) return { valid: false, reason: 'empty_cell' };
    if (ra.type === rb.type && ra.level === rb.level) {
      return { valid: false, reason: 'identical_swap' };
    }
    return { valid: true, action };
  }

  const target = grid[action.index]?.rune;
  if (!target) return { valid: false, reason: 'empty_cell' };
  return { valid: true, action };
};

const makeStageRuneId = (stageId: number, seq: number): string => `st-${stageId}-${seq}`;

/** 建立關卡初始指標。 */
export const createInitialStageMetrics = (): StageMetrics => ({
  score: 0,
  moves: 0,
  maxSingleMoveScore: 0,
  maxCombo: 0,
  bigMergeCount: 0,
  discardsUsed: 0,
  lv5Blasts: 0,
  runeStats: createInitialStats(),
});

/**
 * 依雙流 Mulberry32 生成關卡開局 36 格（Core v1.1）：
 * 1. `initRng(seed)` 依序生成 0..35 格（排除左二、上二同 `(type, level)`）。
 * 2. 36 格全數抽完後才覆寫 `presetCells`。
 * 3. `dropRngState` 初始化為 `(seed ^ 0x9E3779B9) >>> 0`。
 */
export const createStageInitialGrid = (stage: StageDefinition): StageInitialGridResult => {
  const initRng = createMulberry32(stage.seed);
  const dropRngState = deriveDropSeed(stage.seed);
  const grid: GridState = new Array(STAGE_CELL_COUNT);
  let nextRuneSeq = 0;

  for (let i = 0; i < STAGE_CELL_COUNT; i++) {
    const x = i % GRID_SIZE;
    const y = Math.floor(i / GRID_SIZE);

    let level: RuneLevel = RuneLevel.Drop;
    if (stage.initialLv2Permille > 0 && initRng.nextUint32() % 1000 < stage.initialLv2Permille) {
      level = RuneLevel.Gem;
    }

    let forbiddenMask = 0;
    if (x >= 2) {
      const r1 = grid[i - 1]?.rune;
      const r2 = grid[i - 2]?.rune;
      if (r1 && r2 && r1.type === r2.type && r1.level === r2.level && r1.level === level) {
        forbiddenMask |= 1 << RUNE_TYPE_TO_INDEX[r1.type];
      }
    }
    if (y >= 2) {
      const r1 = grid[i - GRID_SIZE]?.rune;
      const r2 = grid[i - 2 * GRID_SIZE]?.rune;
      if (r1 && r2 && r1.type === r2.type && r1.level === r2.level && r1.level === level) {
        forbiddenMask |= 1 << RUNE_TYPE_TO_INDEX[r1.type];
      }
    }

    const typeIndex = initRng.pickWeightedIndex(stage.elementWeights, forbiddenMask);
    grid[i] = {
      id: i,
      x,
      y,
      rune: {
        id: makeStageRuneId(stage.id, nextRuneSeq++),
        type: RUNE_TYPES[typeIndex],
        level,
      },
    };
  }

  for (const preset of stage.presetCells) {
    if (preset.index >= 0 && preset.index < STAGE_CELL_COUNT) {
      const cell = grid[preset.index];
      grid[preset.index] = {
        ...cell,
        rune: {
          id: makeStageRuneId(stage.id, nextRuneSeq++),
          type: preset.type,
          level: preset.level,
        },
      };
    }
  }

  const hasInitialMatch = findMatches(grid).length > 0;
  return {
    grid,
    dropRngState,
    nextRuneSeq,
    hasInitialMatch,
  };
};

/** 建立全新關卡執行期狀態。 */
export const createStageState = (stage: StageDefinition): StageRuntimeState => {
  const initial = createStageInitialGrid(stage);
  return {
    stageId: stage.id,
    grid: initial.grid,
    dropRngState: initial.dropRngState,
    nextRuneSeq: initial.nextRuneSeq,
    metrics: createInitialStageMetrics(),
    actions: [],
    rhythm: [],
    cleared: false,
    failed: false,
  };
};

/**
 * 單輪確定性重力下落與頂部補齊（Core v1.1）：
 * 固定 `col 0..5` 由上往下 `row 0..emptyCount-1` 補純 Lv1 符文。
 */
export const applyStageGravity = (
  activeGrid: GridState,
  stage: StageDefinition,
  dropRngState: number,
  nextRuneSeq: number,
): StageGravityResult => {
  const gridAfterGravity = [...activeGrid];
  const dropRng = createMulberry32(dropRngState);
  let seq = nextRuneSeq;
  let applied = false;
  const spawned: Rune[] = [];

  for (let col = 0; col < GRID_SIZE; col++) {
    const runesInColumn: { rune: Rune; prevRow: number }[] = [];
    for (let row = 0; row < GRID_SIZE; row++) {
      const idx = row * GRID_SIZE + col;
      const r = gridAfterGravity[idx].rune;
      if (r !== null) {
        runesInColumn.push({ rune: r, prevRow: row });
      }
    }

    const emptyCount = GRID_SIZE - runesInColumn.length;
    if (emptyCount === 0) continue;

    applied = true;

    const newRunes: Rune[] = [];
    for (let k = 0; k < emptyCount; k++) {
      const typeIndex = dropRng.pickWeightedIndex(stage.elementWeights);
      const created: Rune = {
        id: makeStageRuneId(stage.id, seq++),
        type: RUNE_TYPES[typeIndex],
        level: RuneLevel.Drop,
        isNew: true,
      };
      spawned.push(created);
      newRunes.push(created);
    }

    for (let row = 0; row < emptyCount; row++) {
      const idx = row * GRID_SIZE + col;
      gridAfterGravity[idx] = {
        ...gridAfterGravity[idx],
        rune: { ...newRunes[row], fallRows: row + 1 },
      };
    }

    for (let j = 0; j < runesInColumn.length; j++) {
      const row = emptyCount + j;
      const idx = row * GRID_SIZE + col;
      const { rune, prevRow } = runesInColumn[j];
      gridAfterGravity[idx] = {
        ...gridAfterGravity[idx],
        rune: { ...rune, isNew: false, fallRows: row - prevRow },
      };
    }
  }

  return {
    grid: gridAfterGravity,
    applied,
    spawned,
    dropRngState: dropRng.getState(),
    nextRuneSeq: seq,
  };
};

/**
 * 單波純整數定點結算（Core v1.1）：
 * - clusters 依 min(indices) 升序排序
 * - 階段 A：全部 Lv1~4 合成計分、產出計次與升階寫盤
 * - 階段 B：全部 Lv5 爆破計分（ShapeMult100 = 100）並統一清空爆破格
 */
export const resolveStageWave = (
  activeGrid: GridState,
  clusters: readonly MatchCluster[],
  combo: number,
  nextRuneSeq = 0,
  stageId = 0,
): StageWaveResult => {
  const nextGrid = [...activeGrid];
  let seq = nextRuneSeq;

  const sortedClusters = clusters
    .map(cluster => ({
      ...cluster,
      indices: [...cluster.indices].sort((a, b) => a - b),
    }))
    .sort((a, b) => a.indices[0] - b.indices[0]);

  const multiCount = sortedClusters.length;
  const multiMult10 = computeMultiMult10(multiCount);
  const comboMult10 = computeComboMult10(combo);

  let waveWeightedSum = 0;
  let bigShapeCount = 0;
  let maxClusterCount = 0;
  let maxProducedLevel = 0;
  let lv5BlastCount = 0;
  let hasHighLevelUpgrade = false;
  let hasLv5Blast = false;
  const statsUpdates: RuneMatrixUpdate[] = [];
  const blastedAll = new Set<number>();
  const blastRowSet = new Set<number>();
  const blastColSet = new Set<number>();
  const lv5ProducedSet = new Set<number>();
  const popupDrafts: PopupWeightDraft[] = [];

  for (const cluster of sortedClusters) {
    if (cluster.level === RuneLevel.Blade) continue;

    const count = cluster.indices.length;
    if (count > maxClusterCount) maxClusterCount = count;
    if (count >= 4) bigShapeCount += 1;

    const base = (STAGE_BASE_LEVEL_SCORE[cluster.level] ?? 0) * count;
    const shapeMult100 = computeShapeMult100(count);
    const clusterWeight = base * shapeMult100;
    waveWeightedSum += clusterWeight;

    const nextLevel = Math.min(cluster.level + 1, RuneLevel.Blade) as RuneLevel;
    if (nextLevel > maxProducedLevel) maxProducedLevel = nextLevel;
    if (nextLevel >= RuneLevel.Tome) hasHighLevelUpgrade = true;
    const producesLv5 = nextLevel === RuneLevel.Blade;

    const upgradeIndices = cluster.indices.slice(1, count - 1);
    for (const idx of upgradeIndices) {
      statsUpdates.push({ type: cluster.type, level: nextLevel });
      if (producesLv5) lv5ProducedSet.add(idx);
      nextGrid[idx] = {
        ...nextGrid[idx],
        rune: {
          id: makeStageRuneId(stageId, seq++),
          type: cluster.type,
          level: nextLevel,
          justMerged: true,
        },
      };
    }

    const firstIdx = cluster.indices[0];
    const lastIdx = cluster.indices[count - 1];
    nextGrid[firstIdx] = { ...nextGrid[firstIdx], rune: null };
    nextGrid[lastIdx] = { ...nextGrid[lastIdx], rune: null };

    popupDrafts.push({
      cellIndex: pickClusterAnchorCell(cluster.indices),
      weight: clusterWeight,
      isLv5Blast: false,
      isLv5Produce: producesLv5,
      runeType: cluster.type,
    });
  }

  for (const cluster of sortedClusters) {
    if (cluster.level !== RuneLevel.Blade) continue;

    hasLv5Blast = true;
    hasHighLevelUpgrade = true;
    lv5BlastCount += 1;

    const geometry = collectLv5BlastGeometry(cluster.indices, GRID_SIZE);
    geometry.rows.forEach(r => blastRowSet.add(r));
    geometry.cols.forEach(c => blastColSet.add(c));

    const blastBase = STAGE_LV5_BLAST_BASE + STAGE_LV5_BLAST_PER_CELL * geometry.cells.size;
    const clusterWeight = blastBase * 100;
    waveWeightedSum += clusterWeight;
    geometry.cells.forEach(idx => blastedAll.add(idx));

    popupDrafts.push({
      cellIndex: pickClusterAnchorCell(cluster.indices),
      weight: clusterWeight,
      isLv5Blast: true,
      isLv5Produce: false,
      runeType: cluster.type,
    });
  }

  blastedAll.forEach(idx => {
    lv5ProducedSet.delete(idx);
    nextGrid[idx] = { ...nextGrid[idx], rune: null };
  });

  const waveScore = computeFixedPointWaveScore(
    waveWeightedSum,
    multiMult10 * 10,
    comboMult10 * 10,
  );
  const popups = allocateFeedbackPopups(popupDrafts, waveScore);

  return {
    grid: nextGrid,
    waveScore,
    multiMult10,
    comboMult10,
    multiCount,
    statsUpdates,
    bigShapeCount,
    maxClusterCount,
    maxProducedLevel,
    lv5BlastCount,
    hasHighLevelUpgrade,
    hasLv5Blast,
    lv5ProducedCells: Array.from(lv5ProducedSet).sort((a, b) => a - b),
    blastRows: Array.from(blastRowSet).sort((a, b) => a - b),
    blastCols: Array.from(blastColSet).sort((a, b) => a - b),
    blastCells: Array.from(blastedAll).sort((a, b) => a - b),
    popups,
    nextRuneSeq: seq,
  };
};

/** 依單步結算摘要分類 Wordle 節奏色塊（嚴格對齊 Social v1.2）。 */
export const classifyMoveRhythm = (summary: StageStepSummary): MoveRhythmTier => {
  if (summary.maxProducedLevel >= RuneLevel.Tome || summary.lv5Blasts > 0 || summary.stepScore >= 350) {
    return 'epic';
  }
  if (summary.maxClusterCount >= 5 || summary.stepCombo >= 3 || summary.stepScore >= 200) {
    return 'great';
  }
  if (summary.maxClusterCount >= 4 || summary.maxMulti >= 2 || summary.stepCombo === 2) {
    return 'good';
  }
  if (summary.stepCombo >= 1) {
    return 'basic';
  }
  return 'none';
};

/** 將節奏陣列格式化為 Wordle Emoji 字串。 */
export const formatRhythmBar = (rhythm: readonly MoveRhythmTier[]): string =>
  rhythm.map(tier => RHYTHM_EMOJI[tier]).join('');

/** 同步完整結算單步動作（交換或邊界銷毀 + 重力與所有連鎖波次）。 */
export const simulateStageMove = (
  state: StageRuntimeState,
  actionId: number,
  stageOverride?: StageDefinition,
): StageMoveResult => {
  const stage = stageOverride ?? getStageById(state.stageId);
  const emptySummary: StageStepSummary = {
    stepScore: 0,
    stepCombo: 0,
    maxClusterCount: 0,
    maxMulti: 0,
    maxProducedLevel: 0,
    lv5Blasts: 0,
  };

  if (!stage) {
    return {
      valid: false,
      errorReason: 'unknown_stage',
      actionId,
      state,
      stepSummary: emptySummary,
      rhythmTier: 'none',
      waves: [],
      evaluation: { allMet: false, goals: [] },
      clearedThisMove: false,
    };
  }

  if (state.cleared || state.failed) {
    return {
      valid: false,
      errorReason: 'already_ended',
      actionId,
      state,
      stepSummary: emptySummary,
      rhythmTier: 'none',
      waves: [],
      evaluation: evaluateStageGoals(stage, state.metrics),
      clearedThisMove: false,
    };
  }

  const check = validateStageActionOnGrid(state.grid, actionId);
  if ('reason' in check) {
    return {
      valid: false,
      errorReason: check.reason,
      actionId,
      state,
      stepSummary: emptySummary,
      rhythmTier: 'none',
      waves: [],
      evaluation: evaluateStageGoals(stage, state.metrics),
      clearedThisMove: false,
    };
  }

  let workingGrid = [...state.grid];
  let stepScore = 0;
  let discardsUsed = state.metrics.discardsUsed;

  if (check.action.kind === 'swap') {
    const { from, to } = check.action;
    const runeA = workingGrid[from].rune;
    const runeB = workingGrid[to].rune;
    workingGrid[from] = { ...workingGrid[from], rune: runeB };
    workingGrid[to] = { ...workingGrid[to], rune: runeA };
  } else {
    const { index } = check.action;
    const targetRune = workingGrid[index].rune;
    if (targetRune?.level === RuneLevel.Blade) {
      stepScore += STAGE_LV5_DISCARD_BONUS;
    }
    workingGrid[index] = { ...workingGrid[index], rune: null };
    discardsUsed += 1;
  }

  let dropRngState = state.dropRngState;
  let nextRuneSeq = state.nextRuneSeq;
  let runeStats = state.metrics.runeStats;
  let bigMergeCount = state.metrics.bigMergeCount;
  let totalLv5Blasts = state.metrics.lv5Blasts;

  let combo = 0;
  let maxClusterCount = 0;
  let maxMulti = 0;
  let maxProducedLevel = 0;
  let stepLv5Blasts = 0;
  const waves: StageWaveResult[] = [];

  while (true) {
    const gravity = applyStageGravity(workingGrid, stage, dropRngState, nextRuneSeq);
    workingGrid = gravity.grid;
    dropRngState = gravity.dropRngState;
    nextRuneSeq = gravity.nextRuneSeq;

    const clusters = findMatches(workingGrid);
    if (clusters.length === 0) break;

    combo += 1;
    if (clusters.length > maxMulti) maxMulti = clusters.length;

    const wave = resolveStageWave(workingGrid, clusters, combo, nextRuneSeq, stage.id);
    waves.push(wave);

    workingGrid = wave.grid;
    nextRuneSeq = wave.nextRuneSeq;
    stepScore += wave.waveScore;
    bigMergeCount += wave.bigShapeCount;
    stepLv5Blasts += wave.lv5BlastCount;
    totalLv5Blasts += wave.lv5BlastCount;
    if (wave.maxClusterCount > maxClusterCount) maxClusterCount = wave.maxClusterCount;
    if (wave.maxProducedLevel > maxProducedLevel) maxProducedLevel = wave.maxProducedLevel;
    if (wave.statsUpdates.length > 0) {
      runeStats = incrementRuneMatrix(runeStats, wave.statsUpdates);
    }
  }

  const nextMetrics: StageMetrics = {
    score: state.metrics.score + stepScore,
    moves: state.metrics.moves + 1,
    maxSingleMoveScore: Math.max(state.metrics.maxSingleMoveScore, stepScore),
    maxCombo: Math.max(state.metrics.maxCombo, combo),
    bigMergeCount,
    discardsUsed,
    lv5Blasts: totalLv5Blasts,
    runeStats,
  };

  const stepSummary: StageStepSummary = {
    stepScore,
    stepCombo: combo,
    maxClusterCount,
    maxMulti,
    maxProducedLevel,
    lv5Blasts: stepLv5Blasts,
  };
  const rhythmTier = classifyMoveRhythm(stepSummary);
  const evaluation = evaluateStageGoals(stage, nextMetrics);
  const cleared = evaluation.allMet && nextMetrics.moves <= stage.moveLimit;
  const failed = !cleared && nextMetrics.moves >= stage.moveLimit;

  const nextState: StageRuntimeState = {
    stageId: stage.id,
    grid: workingGrid,
    dropRngState,
    nextRuneSeq,
    metrics: nextMetrics,
    actions: [...state.actions, actionId],
    rhythm: [...state.rhythm, rhythmTier],
    cleared,
    failed,
  };

  return {
    valid: true,
    actionId,
    state: nextState,
    stepSummary,
    rhythmTier,
    waves,
    evaluation,
    clearedThisMove: cleared,
  };
};

/**
 * 依序重播整段動作軌跡（供 L2 驗真與對手重播使用）。
 * 不因中途達標而提早中斷，以便回報 `clearedExactlyOnLastMove` 與 `firstClearMoveIndex`。
 */
export const replayStageActions = (
  stageId: number,
  actions: readonly number[],
  stageOverride?: StageDefinition,
): StageReplayResult => {
  const stage = stageOverride ?? getStageById(stageId);
  if (!stage) {
    return {
      valid: false,
      errorReason: 'unknown_stage',
      cleared: false,
      clearedExactlyOnLastMove: false,
      firstClearMoveIndex: null,
      metrics: createInitialStageMetrics(),
      rhythm: [],
      rhythmBar: '',
      stars: 0,
      totalScore: 0,
      badgeId: 'none',
    };
  }

  let current = createStageState(stage);
  let firstClearMoveIndex: number | null = null;

  for (let i = 0; i < actions.length; i++) {
    const actionId = actions[i];
    if (!Number.isInteger(actionId) || actionId < 0 || actionId >= STAGE_ACTION_COUNT) {
      return {
        valid: false,
        errorReason: 'invalid_action_id',
        failedMoveIndex: i,
        stage,
        cleared: firstClearMoveIndex !== null,
        clearedExactlyOnLastMove: false,
        firstClearMoveIndex,
        metrics: current.metrics,
        rhythm: current.rhythm,
        rhythmBar: formatRhythmBar(current.rhythm),
        stars: 0,
        totalScore: 0,
        badgeId: 'none',
        finalState: current,
      };
    }

    // 重播檢核時允許繼續跑完以偵測尾端塞步（先暫時解除 cleared/failed 鎖）
    const step = simulateStageMove(
      { ...current, cleared: false, failed: false },
      actionId,
      stage,
    );
    if (!step.valid) {
      return {
        valid: false,
        errorReason: 'invalid_move',
        failedMoveIndex: i,
        stage,
        cleared: firstClearMoveIndex !== null,
        clearedExactlyOnLastMove: false,
        firstClearMoveIndex,
        metrics: current.metrics,
        rhythm: current.rhythm,
        rhythmBar: formatRhythmBar(current.rhythm),
        stars: 0,
        totalScore: 0,
        badgeId: 'none',
        finalState: current,
      };
    }

    current = step.state;
    if (firstClearMoveIndex === null && step.evaluation.allMet && current.metrics.moves <= stage.moveLimit) {
      firstClearMoveIndex = i;
    }
  }

  const cleared = firstClearMoveIndex !== null;
  const clearedExactlyOnLastMove =
    actions.length > 0 && firstClearMoveIndex === actions.length - 1;
  const clearMoves = cleared ? current.metrics.moves : 0;
  const stars = cleared ? computeStageStars(stage, clearMoves) : 0;
  const totalScore = cleared ? computeStageTotalScore(stage, clearMoves, current.metrics.score) : current.metrics.score;
  const badgeId = cleared
    ? computeBadgeId({
        stars,
        maxSingleMoveScore: current.metrics.maxSingleMoveScore,
        maxCombo: current.metrics.maxCombo,
        bigMergeCount: current.metrics.bigMergeCount,
        discardsUsed: current.metrics.discardsUsed,
      })
    : 'none';

  return {
    valid: true,
    stage,
    cleared,
    clearedExactlyOnLastMove,
    firstClearMoveIndex,
    metrics: current.metrics,
    rhythm: current.rhythm,
    rhythmBar: formatRhythmBar(current.rhythm),
    stars,
    totalScore,
    badgeId,
    finalState: current,
  };
};

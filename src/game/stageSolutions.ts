/**
 * Runic 八關試煉官方 3★ 正解資料與步驟拆解工具。
 * 所有動作序列均經 stageEngine.ts 確定性引擎重播驗真，保證達成 3★（clearMoves <= goldMoves）。
 */
import { GRID_SIZE } from '../../constants';
import { RuneLevel, RuneType } from '../../types';
import { getStageById } from './stageCatalog';
import {
  createStageState,
  decodeStageAction,
  MoveRhythmTier,
  replayStageActions,
  simulateStageMove,
} from './stageEngine';

export interface StageSolutionEntry {
  readonly stageId: number;
  readonly replayCode: string;
  readonly actions: readonly number[];
}

export interface SolutionStepCell {
  readonly index: number;
  /** 1-based 列號（上到下 1..6） */
  readonly row: number;
  /** 1-based 欄號（左到右 1..6） */
  readonly col: number;
  readonly runeType: RuneType;
  readonly runeLevel: RuneLevel;
}

export interface SolutionStepDetail {
  readonly stepNumber: number;
  readonly actionId: number;
  readonly kind: 'swap' | 'discard';
  readonly from: SolutionStepCell;
  readonly to?: SolutionStepCell;
  readonly direction?: 'right' | 'down';
  readonly stepScore: number;
  readonly stepCombo: number;
  readonly rhythmTier: MoveRhythmTier;
}

export interface StageSolutionGuide {
  readonly stageId: number;
  readonly replayCode: string;
  readonly actions: readonly number[];
  readonly clearMoves: number;
  readonly clearScore: number;
  readonly totalScore: number;
  readonly maxSingleMoveScore: number;
  readonly maxCombo: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly rhythm: readonly MoveRhythmTier[];
  readonly steps: readonly SolutionStepDetail[];
}

export const OFFICIAL_STAGE_SOLUTIONS: readonly StageSolutionEntry[] = [
  {
    stageId: 1,
    replayCode: 'RN1-R-648G-G734-W46D-G',
    actions: [16, 28, 50, 56],
  },
  {
    stageId: 2,
    replayCode: 'RN1-R-688R-EK8N-614J-N9E0',
    actions: [14, 77, 10, 76, 9, 18],
  },
  {
    stageId: 3,
    replayCode: 'RN1-R-6C8J-B61F-6QQT-R',
    actions: [75, 24, 23, 77],
  },
  {
    stageId: 4,
    replayCode: 'RN1-R-6G8C-9H8W-KV8',
    actions: [9, 69, 14],
  },
  {
    stageId: 5,
    replayCode: 'RN1-R-6M8R-7323-5PC8-69G0',
    actions: [7, 12, 33, 75, 51, 8],
  },
  {
    stageId: 6,
    replayCode: 'RN1-R-6R8R-K30W-M1D6-578G',
    actions: [19, 12, 14, 40, 11, 38],
  },
  {
    stageId: 7,
    replayCode: 'RN1-R-6W8P-29WR-BQ75-F4',
    actions: [66, 39, 76, 23, 57],
  },
  {
    stageId: 8,
    replayCode: 'RN1-R-7095-EEB6-ASMC-E4JD-228G',
    actions: [46, 57, 51, 21, 77, 12, 56, 73, 26],
  },
];

const SOLUTIONS_BY_STAGE_ID = new Map<number, StageSolutionEntry>(
  OFFICIAL_STAGE_SOLUTIONS.map(entry => [entry.stageId, entry]),
);

const GUIDE_CACHE = new Map<number, StageSolutionGuide>();

export const getStageSolution = (stageId: number): StageSolutionEntry | undefined =>
  SOLUTIONS_BY_STAGE_ID.get(stageId);

/**
 * 依據 stageEngine.ts 即時模擬並快取指定關卡的 3★ 正解每步座標、元素與得分拆解。
 */
export const getStageSolutionGuide = (stageId: number): StageSolutionGuide | null => {
  const cached = GUIDE_CACHE.get(stageId);
  if (cached) return cached;

  const entry = SOLUTIONS_BY_STAGE_ID.get(stageId);
  const stage = getStageById(stageId);
  if (!entry || !stage) return null;

  const replay = replayStageActions(stageId, entry.actions, stage);
  if (!replay.valid || !replay.cleared) return null;

  let state = createStageState(stage);
  const steps: SolutionStepDetail[] = [];

  for (let i = 0; i < entry.actions.length; i++) {
    const actionId = entry.actions[i];
    const decoded = decodeStageAction(actionId);
    if (!decoded) return null;

    if (decoded.kind === 'swap') {
      const fromRune = state.grid[decoded.from]?.rune;
      const toRune = state.grid[decoded.to]?.rune;
      if (!fromRune || !toRune) return null;

      const moveRes = simulateStageMove(state, actionId, stage);
      if (!moveRes.valid) return null;

      const fromRow = Math.floor(decoded.from / GRID_SIZE) + 1;
      const fromCol = (decoded.from % GRID_SIZE) + 1;
      const toRow = Math.floor(decoded.to / GRID_SIZE) + 1;
      const toCol = (decoded.to % GRID_SIZE) + 1;

      steps.push({
        stepNumber: i + 1,
        actionId,
        kind: 'swap',
        from: {
          index: decoded.from,
          row: fromRow,
          col: fromCol,
          runeType: fromRune.type,
          runeLevel: fromRune.level,
        },
        to: {
          index: decoded.to,
          row: toRow,
          col: toCol,
          runeType: toRune.type,
          runeLevel: toRune.level,
        },
        direction: toRow === fromRow ? 'right' : 'down',
        stepScore: moveRes.stepSummary.stepScore,
        stepCombo: moveRes.stepSummary.stepCombo,
        rhythmTier: moveRes.rhythmTier,
      });
      state = moveRes.state;
    } else {
      const targetRune = state.grid[decoded.index]?.rune;
      if (!targetRune) return null;

      const moveRes = simulateStageMove(state, actionId, stage);
      if (!moveRes.valid) return null;

      steps.push({
        stepNumber: i + 1,
        actionId,
        kind: 'discard',
        from: {
          index: decoded.index,
          row: Math.floor(decoded.index / GRID_SIZE) + 1,
          col: (decoded.index % GRID_SIZE) + 1,
          runeType: targetRune.type,
          runeLevel: targetRune.level,
        },
        stepScore: moveRes.stepSummary.stepScore,
        stepCombo: moveRes.stepSummary.stepCombo,
        rhythmTier: moveRes.rhythmTier,
      });
      state = moveRes.state;
    }
  }

  const guide: StageSolutionGuide = {
    stageId,
    replayCode: entry.replayCode,
    actions: entry.actions,
    clearMoves: replay.metrics.moves,
    clearScore: replay.metrics.score,
    totalScore: replay.totalScore,
    maxSingleMoveScore: replay.metrics.maxSingleMoveScore,
    maxCombo: replay.metrics.maxCombo,
    stars: replay.stars,
    rhythm: replay.rhythm,
    steps,
  };

  GUIDE_CACHE.set(stageId, guide);
  return guide;
};

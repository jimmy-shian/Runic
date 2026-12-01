/**
 * Runic 八關試煉（Stage v3）關卡目錄、目標判定、星級、勝負比較與稱號計算。
 */
import { RuneLevel, RuneType } from '../../types';
import { RUNE_TYPES } from '../../constants';
import { RuneCounters } from '../lib/saveState';

/** 元素權重順序固定為 [Fire, Water, Wood, Earth, Lightning]。 */
export type ElementWeights = readonly [number, number, number, number, number];

export interface PresetCell {
  readonly index: number;
  readonly type: RuneType;
  readonly level: RuneLevel;
}

export type StageGoal =
  | { readonly kind: 'score'; readonly target: number }
  | { readonly kind: 'mergesByMinLevel'; readonly minLevel: RuneLevel; readonly target: number }
  | {
      readonly kind: 'mergesByTypeAndLevel';
      readonly runeType: RuneType;
      readonly level: RuneLevel;
      readonly target: number;
    }
  | { readonly kind: 'singleMoveScore'; readonly target: number };

export type StageHighlightMetric =
  | 'clearMoves'
  | 'bigMergeCount'
  | 'maxSingleMoveScore'
  | 'avgScorePerMove'
  | 'maxCombo';

export interface StageDefinition {
  readonly id: number;
  readonly code: string;
  readonly seed: number;
  readonly elementWeights: ElementWeights;
  readonly initialLv2Permille: number;
  readonly presetCells: readonly PresetCell[];
  readonly goals: readonly StageGoal[];
  readonly moveLimit: number;
  readonly parMoves: number;
  readonly goldMoves: number;
  readonly difficulty: 1 | 2 | 3 | 4 | 5;
  readonly highlightMetric: StageHighlightMetric;
  readonly nameKey: string;
  readonly descKey: string;
  readonly defaultName: string;
}

export interface StageMetrics {
  score: number;
  moves: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  bigMergeCount: number;
  discardsUsed: number;
  lv5Blasts: number;
  runeStats: RuneCounters;
}

export interface StageGoalProgress {
  goal: StageGoal;
  current: number;
  target: number;
  completed: boolean;
}

export interface StageGoalEvaluation {
  allMet: boolean;
  goals: StageGoalProgress[];
}

export interface StageComparableRecord {
  clearMoves: number;
  clearScore: number;
  maxSingleMoveScore: number;
}

export type StageBadgeId =
  | 'rival_breaker'
  | 'step_master'
  | 'alchemy_burst'
  | 'over_300'
  | 'chain_mage'
  | 'multi_expert'
  | 'zero_discard'
  | 'none';

export interface StageBadgeInput {
  stars: 0 | 1 | 2 | 3;
  maxSingleMoveScore: number;
  maxCombo: number;
  bigMergeCount: number;
  discardsUsed: number;
}

export interface StageBadgeMeta {
  readonly id: StageBadgeId;
  readonly code: number;
  readonly labelKey: string;
  readonly defaultLabel: string;
  readonly emoji: string;
}

export const STAGE_MOVE_BONUS_PER_LEFT = 50;

export const BADGE_META: Record<StageBadgeId, StageBadgeMeta> = {
  none: { id: 'none', code: 0, labelKey: 'stage.badge.none', defaultLabel: '試煉通關', emoji: '✨' },
  rival_breaker: { id: 'rival_breaker', code: 1, labelKey: 'stage.badge.rivalBreaker', defaultLabel: '踢館成功', emoji: '⚔️' },
  step_master: { id: 'step_master', code: 2, labelKey: 'stage.badge.stepMaster', defaultLabel: '省步大師', emoji: '👑' },
  alchemy_burst: { id: 'alchemy_burst', code: 3, labelKey: 'stage.badge.alchemyBurst', defaultLabel: '煉金大爆發', emoji: '💥' },
  over_300: { id: 'over_300', code: 4, labelKey: 'stage.badge.over300', defaultLabel: '單步破三百', emoji: '🔥' },
  chain_mage: { id: 'chain_mage', code: 5, labelKey: 'stage.badge.chainMage', defaultLabel: '連鎖魔導', emoji: '⚡' },
  multi_expert: { id: 'multi_expert', code: 6, labelKey: 'stage.badge.multiExpert', defaultLabel: '多消專家', emoji: '💎' },
  zero_discard: { id: 'zero_discard', code: 7, labelKey: 'stage.badge.zeroDiscard', defaultLabel: '零棄石通關', emoji: '🛡️' },
};

export const BADGE_CODE_TO_ID: Record<number, StageBadgeId> = {
  0: 'none',
  1: 'rival_breaker',
  2: 'step_master',
  3: 'alchemy_burst',
  4: 'over_300',
  5: 'chain_mage',
  6: 'multi_expert',
  7: 'zero_discard',
};

const ALL_LEVELS: readonly RuneLevel[] = [
  RuneLevel.Drop,
  RuneLevel.Gem,
  RuneLevel.Crystal,
  RuneLevel.Tome,
  RuneLevel.Blade,
];

/** 官方 8 關最終定案（Stage v3）。 */
export const STAGES: readonly StageDefinition[] = [
  {
    id: 1,
    code: 'S1',
    seed: 101012,
    elementWeights: [25, 25, 25, 25, 0],
    initialLv2Permille: 0,
    presetCells: [],
    goals: [{ kind: 'score', target: 1200 }],
    moveLimit: 18,
    parMoves: 12,
    goldMoves: 7,
    difficulty: 1,
    highlightMetric: 'clearMoves',
    nameKey: 'stage.s1.name',
    descKey: 'stage.s1.desc',
    defaultName: '初試煉金',
  },
  {
    id: 2,
    code: 'S2',
    seed: 202028,
    elementWeights: [30, 30, 20, 20, 0],
    initialLv2Permille: 0,
    presetCells: [],
    goals: [{ kind: 'mergesByMinLevel', minLevel: RuneLevel.Gem, target: 24 }],
    moveLimit: 20,
    parMoves: 14,
    goldMoves: 8,
    difficulty: 2,
    highlightMetric: 'bigMergeCount',
    nameKey: 'stage.s2.name',
    descKey: 'stage.s2.desc',
    defaultName: '寶石工坊',
  },
  {
    id: 3,
    code: 'S3',
    seed: 303020,
    elementWeights: [28, 28, 28, 8, 8],
    initialLv2Permille: 0,
    presetCells: [],
    goals: [{ kind: 'mergesByMinLevel', minLevel: RuneLevel.Crystal, target: 3 }],
    moveLimit: 20,
    parMoves: 13,
    goldMoves: 7,
    difficulty: 2,
    highlightMetric: 'maxSingleMoveScore',
    nameKey: 'stage.s3.name',
    descKey: 'stage.s3.desc',
    defaultName: '五連共鳴',
  },
  {
    id: 4,
    code: 'S4',
    seed: 404020,
    elementWeights: [35, 17, 16, 16, 16],
    initialLv2Permille: 0,
    presetCells: [
      { index: 31, type: RuneType.Fire, level: RuneLevel.Gem },
      { index: 34, type: RuneType.Fire, level: RuneLevel.Gem },
    ],
    goals: [
      { kind: 'mergesByTypeAndLevel', runeType: RuneType.Fire, level: RuneLevel.Crystal, target: 2 },
      { kind: 'score', target: 800 },
    ],
    moveLimit: 22,
    parMoves: 15,
    goldMoves: 8,
    difficulty: 3,
    highlightMetric: 'clearMoves',
    nameKey: 'stage.s4.name',
    descKey: 'stage.s4.desc',
    defaultName: '烈焰鍛造',
  },
  {
    id: 5,
    code: 'S5',
    seed: 505066,
    elementWeights: [13, 30, 30, 14, 13],
    initialLv2Permille: 0,
    presetCells: [],
    goals: [
      { kind: 'score', target: 1200 },
      { kind: 'singleMoveScore', target: 235 },
    ],
    moveLimit: 22,
    parMoves: 15,
    goldMoves: 8,
    difficulty: 3,
    highlightMetric: 'maxSingleMoveScore',
    nameKey: 'stage.s5.name',
    descKey: 'stage.s5.desc',
    defaultName: '連鎖風暴',
  },
  {
    id: 6,
    code: 'S6',
    seed: 606055,
    elementWeights: [15, 28, 28, 15, 14],
    initialLv2Permille: 0,
    presetCells: [
      { index: 30, type: RuneType.Wood, level: RuneLevel.Crystal },
      { index: 35, type: RuneType.Wood, level: RuneLevel.Crystal },
      { index: 31, type: RuneType.Water, level: RuneLevel.Crystal },
      { index: 34, type: RuneType.Water, level: RuneLevel.Crystal },
    ],
    goals: [{ kind: 'mergesByMinLevel', minLevel: RuneLevel.Tome, target: 1 }],
    moveLimit: 24,
    parMoves: 16,
    goldMoves: 9,
    difficulty: 4,
    highlightMetric: 'clearMoves',
    nameKey: 'stage.s6.name',
    descKey: 'stage.s6.desc',
    defaultName: '魔典覺醒',
  },
  {
    id: 7,
    code: 'S7',
    seed: 707022,
    elementWeights: [20, 20, 20, 20, 20],
    initialLv2Permille: 0,
    presetCells: [],
    goals: [
      { kind: 'score', target: 1000 },
      { kind: 'mergesByMinLevel', minLevel: RuneLevel.Crystal, target: 2 },
    ],
    moveLimit: 25,
    parMoves: 17,
    goldMoves: 10,
    difficulty: 4,
    highlightMetric: 'avgScorePerMove',
    nameKey: 'stage.s7.name',
    descKey: 'stage.s7.desc',
    defaultName: '雙極試煉',
  },
  {
    id: 8,
    code: 'S8',
    seed: 808097,
    elementWeights: [18, 18, 18, 18, 28],
    initialLv2Permille: 0,
    presetCells: [
      { index: 31, type: RuneType.Lightning, level: RuneLevel.Tome },
      { index: 34, type: RuneType.Lightning, level: RuneLevel.Tome },
      { index: 25, type: RuneType.Lightning, level: RuneLevel.Crystal },
      { index: 28, type: RuneType.Lightning, level: RuneLevel.Crystal },
      { index: 20, type: RuneType.Lightning, level: RuneLevel.Gem },
    ],
    goals: [
      { kind: 'mergesByMinLevel', minLevel: RuneLevel.Blade, target: 1 },
      { kind: 'score', target: 1500 },
    ],
    moveLimit: 30,
    parMoves: 21,
    goldMoves: 13,
    difficulty: 5,
    highlightMetric: 'maxCombo',
    nameKey: 'stage.s8.name',
    descKey: 'stage.s8.desc',
    defaultName: '魂刃終章',
  },
];

const STAGES_BY_ID = new Map<number, StageDefinition>(STAGES.map(stage => [stage.id, stage]));

export const getStageById = (id: number): StageDefinition | undefined => STAGES_BY_ID.get(id);

/** 計算指定最低等級以上（含）的總合成產出顆數。 */
export const countMergesByMinLevel = (runeStats: RuneCounters, minLevel: RuneLevel): number => {
  let total = 0;
  for (const type of RUNE_TYPES) {
    for (const lv of ALL_LEVELS) {
      if (lv >= minLevel) {
        total += runeStats[type][lv] ?? 0;
      }
    }
  }
  return total;
};

/** 評估關卡所有目標的目前進度與是否全數達標。 */
export const evaluateStageGoals = (
  stage: StageDefinition,
  metrics: StageMetrics,
): StageGoalEvaluation => {
  const goals: StageGoalProgress[] = stage.goals.map(goal => {
    let current = 0;
    switch (goal.kind) {
      case 'score':
        current = metrics.score;
        break;
      case 'mergesByMinLevel':
        current = countMergesByMinLevel(metrics.runeStats, goal.minLevel);
        break;
      case 'mergesByTypeAndLevel':
        current = metrics.runeStats[goal.runeType]?.[goal.level] ?? 0;
        break;
      case 'singleMoveScore':
        current = metrics.maxSingleMoveScore;
        break;
    }
    return {
      goal,
      current,
      target: goal.target,
      completed: current >= goal.target,
    };
  });

  return {
    allMet: goals.every(item => item.completed),
    goals,
  };
};

/** 依通關步數計算星級：1★ 步數上限內達標 / 2★ ≤ Par / 3★ ≤ 少步金牌線。 */
export const computeStageStars = (stage: StageDefinition, clearMoves: number): 0 | 1 | 2 | 3 => {
  if (!Number.isInteger(clearMoves) || clearMoves <= 0 || clearMoves > stage.moveLimit) {
    return 0;
  }
  if (clearMoves <= stage.goldMoves) return 3;
  if (clearMoves <= stage.parMoves) return 2;
  return 1;
};

/** 計算含省步獎勵的總展示分：`clearScore + (moveLimit - clearMoves) * 50`。 */
export const computeStageTotalScore = (
  stage: StageDefinition,
  clearMoves: number,
  clearScore: number,
): number => clearScore + Math.max(0, stage.moveLimit - clearMoves) * STAGE_MOVE_BONUS_PER_LEFT;

/**
 * 比較兩筆關卡成績：
 * `clearMoves` 少勝 > `clearScore` 高勝 > `maxSingleMoveScore` 高勝。
 * 回傳 `1` 表示 `a` 勝過 `b`，`-1` 表示 `b` 勝過 `a`，`0` 表示完全平手。
 */
export const compareStageRecords = (
  a: StageComparableRecord,
  b: StageComparableRecord,
): -1 | 0 | 1 => {
  if (a.clearMoves !== b.clearMoves) {
    return a.clearMoves < b.clearMoves ? 1 : -1;
  }
  if (a.clearScore !== b.clearScore) {
    return a.clearScore > b.clearScore ? 1 : -1;
  }
  if (a.maxSingleMoveScore !== b.maxSingleMoveScore) {
    return a.maxSingleMoveScore > b.maxSingleMoveScore ? 1 : -1;
  }
  return 0;
};

/**
 * 依七階優先序計算主稱號（Social v1.2）：
 * 踢館成功 > 省步大師(3★) > 煉金大爆發(單步≥500) > 單步破三百(≥300) > 連鎖魔導(MaxC≥3) > 多消專家(BigM≥3) > 零棄石通關
 */
export const computeBadgeId = (result: StageBadgeInput, beatRival = false): StageBadgeId => {
  if (beatRival) return 'rival_breaker';
  if (result.stars >= 3) return 'step_master';
  if (result.maxSingleMoveScore >= 500) return 'alchemy_burst';
  if (result.maxSingleMoveScore >= 300) return 'over_300';
  if (result.maxCombo >= 3) return 'chain_mage';
  if (result.bigMergeCount >= 3) return 'multi_expert';
  if (result.discardsUsed === 0) return 'zero_discard';
  return 'none';
};

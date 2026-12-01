import {
  BADGE_META,
  computeBadgeId,
  computeStageStars,
  StageBadgeId,
  StageDefinition,
  StageMetrics,
} from '../game/stageCatalog';

export interface StageStarCriterion {
  readonly stars: 1 | 2 | 3;
  readonly kind: 'goal' | 'par' | 'gold';
  readonly thresholdMoves?: number;
  readonly achieved: boolean;
  readonly overMoves: number;
}

export interface StageHonorFeat {
  readonly id: StageBadgeId;
  readonly labelKey: string;
  readonly defaultLabel: string;
  readonly isPrimary: boolean;
}

export interface StageAchievementChecklist {
  readonly stars: 0 | 1 | 2 | 3;
  readonly primaryBadgeId: StageBadgeId;
  readonly starCriteria: readonly StageStarCriterion[];
  readonly unlockedHonors: readonly StageHonorFeat[];
}

export interface StageAchievementInput {
  readonly stage: StageDefinition;
  readonly metrics: StageMetrics;
  readonly clearMoves: number;
  readonly isCleared: boolean;
  readonly beatRival: boolean;
}

export const buildStageAchievementChecklist = (
  input: StageAchievementInput,
): StageAchievementChecklist => {
  const { stage, metrics, clearMoves, isCleared, beatRival } = input;
  const stars = isCleared ? computeStageStars(stage, clearMoves) : 0;

  const primaryBadgeId = isCleared
    ? computeBadgeId(
        {
          stars,
          maxSingleMoveScore: metrics.maxSingleMoveScore,
          maxCombo: metrics.maxCombo,
          bigMergeCount: metrics.bigMergeCount,
          discardsUsed: metrics.discardsUsed,
        },
        beatRival,
      )
    : 'none';

  const starCriteria: StageStarCriterion[] = [
    {
      stars: 1,
      kind: 'goal',
      achieved: isCleared && stars >= 1,
      overMoves: 0,
    },
    {
      stars: 2,
      kind: 'par',
      thresholdMoves: stage.parMoves,
      achieved: isCleared && stars >= 2,
      overMoves: Math.max(0, clearMoves - stage.parMoves),
    },
    {
      stars: 3,
      kind: 'gold',
      thresholdMoves: stage.goldMoves,
      achieved: isCleared && stars >= 3,
      overMoves: Math.max(0, clearMoves - stage.goldMoves),
    },
  ];

  const unlockedIds: StageBadgeId[] = [];
  if (isCleared) {
    if (beatRival) unlockedIds.push('rival_breaker');
    if (stars >= 3) unlockedIds.push('step_master');
    if (metrics.maxSingleMoveScore >= 500) {
      unlockedIds.push('alchemy_burst');
    } else if (metrics.maxSingleMoveScore >= 300) {
      unlockedIds.push('over_300');
    }
    if (metrics.maxCombo >= 3) unlockedIds.push('chain_mage');
    if (metrics.bigMergeCount >= 3) unlockedIds.push('multi_expert');
    if (metrics.discardsUsed === 0) unlockedIds.push('zero_discard');
    if (unlockedIds.length === 0) unlockedIds.push('none');
  }

  const unlockedHonors: StageHonorFeat[] = unlockedIds.map(id => {
    const meta = BADGE_META[id] ?? BADGE_META.none;
    return {
      id,
      labelKey: meta.labelKey,
      defaultLabel: meta.defaultLabel,
      isPrimary: id === primaryBadgeId,
    };
  });

  return {
    stars,
    primaryBadgeId,
    starCriteria,
    unlockedHonors,
  };
};

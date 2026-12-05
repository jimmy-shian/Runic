import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  BADGE_META,
  compareStageRecords,
  computeStageTotalScore,
  evaluateStageGoals,
  STAGE_MOVE_BONUS_PER_LEFT,
  StageDefinition,
  StageGoal,
  StageMetrics,
} from '../src/game/stageCatalog';
import { buildStageAchievementChecklist } from '../src/lib/stageAchievements';
import { MoveRhythmTier } from '../src/game/stageEngine';
import { buildShareText, DEFAULT_SHARE_BASE_URL, VerifiedChallenge } from '../src/game/shareCode';
import {
  downloadShareCard,
  prepareShareCardAssets,
  renderShareCardDataUrlAsync,
  ShareActionOutcome,
  ShareCardData,
  shareOrCopyResult,
  shareTextResult,
} from '../src/lib/shareCardCanvas';

export interface StageResultModalProps {
  isOpen: boolean;
  outcome: 'cleared' | 'failed' | null;
  stage: StageDefinition;
  metrics: StageMetrics;
  moves: number;
  rhythm: MoveRhythmTier[];
  replayCode: string | null;
  isNewRecord: boolean;
  rivalChallenge: VerifiedChallenge | null;
  onRetry: () => void;
  onNextStage?: () => void;
  onGoHome: () => void;
  onWatchRivalReplay?: () => void;
}

/** 動態依 StageGoal 產出本地化目標描述 */
export const formatStageGoalLabel = (goal: StageGoal, t: TFunction): string => {
  switch (goal.kind) {
    case 'score':
      return t('stage.goal.score', { target: goal.target.toLocaleString() });
    case 'mergesByMinLevel':
      return t('stage.goal.mergesByMinLevel', {
        target: goal.target,
        level: goal.minLevel,
      });
    case 'mergesByTypeAndLevel': {
      const typeKey = goal.runeType.toLowerCase();
      const typeLabel = t(`collection.types.${typeKey}`, { defaultValue: goal.runeType });
      return t('stage.goal.mergesByTypeAndLevel', {
        target: goal.target,
        type: typeLabel,
        level: goal.level,
      });
    }
    case 'singleMoveScore':
      return t('stage.goal.singleMoveScore', { target: goal.target.toLocaleString() });
  }
};

export const StarRating: React.FC<{
  stars: number;
  max?: number;
  sizeClassName?: string;
  gapClassName?: string;
}> = ({ stars, max = 3, sizeClassName = 'w-4 h-4 text-sm', gapClassName = 'gap-1' }) => (
  <div className={`inline-flex items-center ${gapClassName}`} aria-label={`${stars}/${max} stars`}>
    {Array.from({ length: max }, (_, idx) => (
      <span
        key={idx}
        className={`${sizeClassName} inline-flex items-center justify-center font-bold leading-none ${
          idx < stars ? 'text-[#E6C272]' : 'text-[#5E4B38]'
        }`}
      >
        ★
      </span>
    ))}
  </div>
);

/**
 * 參照 redesign/result.svg 規範：
 * A07 有機極簡 + B05 單色調階層 + C01–C10 規範
 * 結算總分 140px 英雄字級、純文字三指標、純文字得分明細、
 * 雙層操作按鈕（下一關為主，同盤面重來與分享戰報為次，徹底單行無折行）。
 * 符文元素嚴格使用使用者專案真實 PNG 圖片素材。
 */
export const StageResultModal: React.FC<StageResultModalProps> = ({
  isOpen,
  outcome,
  stage,
  metrics,
  moves,
  rhythm,
  replayCode,
  isNewRecord,
  rivalChallenge,
  onRetry,
  onNextStage,
  onGoHome,
  onWatchRivalReplay,
}) => {
  const { t } = useTranslation();
  const [feedback, setFeedback] = useState<{
    kind: ShareActionOutcome;
    text: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<'share' | 'shareText' | 'download' | null>(null);
  const [previewCardUrl, setPreviewCardUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFeedback(null);
      setBusyAction(null);
      setPreviewCardUrl(null);
      return;
    }
    if (outcome === 'cleared') {
      void prepareShareCardAssets(stage.id);
    }
  }, [isOpen, outcome, stage.id, replayCode]);

  useEffect(() => {
    if (!feedback) return;
    const duration = feedback.actionLabel ? 6000 : 2600;
    const timer = window.setTimeout(() => setFeedback(null), duration);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const effectiveMoves = moves > 0 ? moves : metrics.moves;
  const isCleared = outcome === 'cleared';
  const stageName = t(stage.nameKey, { defaultValue: stage.defaultName });

  const movesLeft = Math.max(0, stage.moveLimit - effectiveMoves);
  const moveBonus = movesLeft * STAGE_MOVE_BONUS_PER_LEFT;
  const totalScore = useMemo(
    () => computeStageTotalScore(stage, effectiveMoves, metrics.score),
    [stage, effectiveMoves, metrics.score],
  );

  const matchingRival =
    rivalChallenge && rivalChallenge.stageId === stage.id ? rivalChallenge : null;

  const rivalComparison = useMemo(() => {
    if (!isCleared || !matchingRival) return null;
    return compareStageRecords(
      {
        clearMoves: effectiveMoves,
        clearScore: metrics.score,
        maxSingleMoveScore: metrics.maxSingleMoveScore,
      },
      {
        clearMoves: matchingRival.clearMoves,
        clearScore: matchingRival.clearScore,
        maxSingleMoveScore: matchingRival.maxSingleMoveScore,
      },
    );
  }, [isCleared, matchingRival, effectiveMoves, metrics.score, metrics.maxSingleMoveScore]);

  const beatRival = rivalComparison === 1;

  const checklist = useMemo(
    () =>
      buildStageAchievementChecklist({
        stage,
        metrics,
        clearMoves: effectiveMoves,
        isCleared,
        beatRival,
      }),
    [stage, metrics, effectiveMoves, isCleared, beatRival],
  );

  const stars = checklist.stars;
  const badgeId = checklist.primaryBadgeId;

  const badgeMeta = BADGE_META[badgeId] ?? BADGE_META.none;
  const badgeLabel = t(badgeMeta.labelKey, { defaultValue: badgeMeta.defaultLabel });

  const goalEvaluation = useMemo(() => evaluateStageGoals(stage, metrics), [stage, metrics]);
  const stageGoalSummary = useMemo(
    () => stage.goals.map(g => formatStageGoalLabel(g, t)).join(' · '),
    [stage.goals, t],
  );

  const cardData = useMemo<ShareCardData | null>(() => {
    if (!isCleared || !replayCode) return null;
    return {
      stage,
      stageName,
      clearMoves: effectiveMoves,
      clearScore: metrics.score,
      totalScore,
      maxSingleMoveScore: metrics.maxSingleMoveScore,
      maxCombo: metrics.maxCombo,
      bigMergeCount: metrics.bigMergeCount,
      stars,
      badgeId,
      badgeLabel,
      rhythm,
      shareCode: replayCode,
      beatRival,
    };
  }, [
    isCleared,
    replayCode,
    stage,
    stageName,
    effectiveMoves,
    metrics.score,
    totalScore,
    metrics.maxSingleMoveScore,
    metrics.maxCombo,
    metrics.bigMergeCount,
    stars,
    badgeId,
    badgeLabel,
    rhythm,
    beatRival,
  ]);

  const buildCurrentShareText = () => {
    if (!replayCode) return '';
    const rawTaunts = t('challenge.taunts', { returnObjects: true });
    const tauntLines = Array.isArray(rawTaunts)
      ? rawTaunts.filter((item): item is string => typeof item === 'string')
      : undefined;
    return buildShareText({
      stage,
      stageName,
      clearMoves: effectiveMoves,
      clearScore: metrics.score,
      maxSingleMoveScore: metrics.maxSingleMoveScore,
      maxCombo: metrics.maxCombo,
      stars,
      badgeId,
      badgeLabel,
      rhythm,
      shareCode: replayCode,
      shareUrl: DEFAULT_SHARE_BASE_URL,
      tauntLines,
      beatRival,
    });
  };

  const handleShareText = async () => {
    if (!replayCode || busyAction) return;
    setBusyAction('shareText');
    try {
      const shareText = buildCurrentShareText();
      const result = await shareTextResult({
        shareText,
        title: `Runic ${stage.code} ${stageName}`,
      });
      setFeedback({
        kind: result,
        text:
          result === 'shared'
            ? t('result.sharedFeedback', { defaultValue: '已開啟分享' })
            : result === 'copied'
              ? t('result.copiedFeedback', { defaultValue: '已複製戰報與戰帖碼' })
              : t('result.shareFailedFeedback', { defaultValue: '操作未完成' }),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    if (!replayCode || !cardData || busyAction) return;
    setBusyAction('share');
    try {
      const shareText = buildCurrentShareText();
      const shareTitle = `Runic ${stage.code} ${stageName}`;
      const result = await shareOrCopyResult({
        shareText,
        cardData,
        title: shareTitle,
      });
      const messageMap: Record<ShareActionOutcome, string> = {
        shared: t('result.sharedFeedback', { defaultValue: '已開啟分享' }),
        copied: t('result.copiedFeedback', { defaultValue: '已複製戰報與戰帖碼' }),
        copied_and_downloaded: t('result.copiedWithCardFeedback', { defaultValue: '已複製戰報並下載戰績圖卡' }),
        downloaded: t('result.downloadedFeedback', { defaultValue: '戰績圖卡已下載' }),
        failed: t('result.shareFailedFeedback', { defaultValue: '操作未完成' }),
      };
      setFeedback({
        kind: result,
        text: messageMap[result],
        actionLabel:
          result === 'shared'
            ? t('result.sendTextButton', { defaultValue: '發送文字' })
            : undefined,
        onAction:
          result === 'shared'
            ? () => {
                void shareTextResult({ shareText, title: shareTitle });
              }
            : undefined,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePreviewCard = async () => {
    if (!cardData) return;
    const dataUrl = await renderShareCardDataUrlAsync(cardData);
    if (dataUrl) {
      setPreviewCardUrl(dataUrl);
    }
  };

  const handleDownloadCard = async () => {
    if (!cardData || busyAction) return;
    setBusyAction('download');
    try {
      const ok = await downloadShareCard(cardData);
      setFeedback({
        kind: ok ? 'downloaded' : 'failed',
        text: ok
          ? t('result.downloadedFeedback', { defaultValue: '戰績圖卡已下載' })
          : t('result.shareFailedFeedback', { defaultValue: '操作未完成' }),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const canWatchRivalReplay = Boolean(
    matchingRival && matchingRival.mode === 'L2' && onWatchRivalReplay,
  );

  return (
    <AnimatePresence>
      {isOpen && outcome && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 select-none"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 8, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-[390px] max-h-[92vh] overflow-y-auto overflow-x-hidden no-scrollbar rounded-xl bg-[#14110E] border border-[#3D3126] shadow-2xl p-4 sm:p-5 text-[#F3EAD8] flex flex-col justify-between"
          >
            {isCleared ? (
              <div className="flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs pb-2.5 border-b border-[#3D3126]">
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide shrink-0 whitespace-nowrap"
                  >
                    {t('common.backShort', { defaultValue: '返回' })}
                  </button>
                  <span className="font-gameSerif text-sm font-semibold text-[#F3EAD8] text-center leading-tight min-w-0">
                    {stage.code} {stageName}
                  </span>
                  <span
                    className={`text-xs shrink-0 whitespace-nowrap ${
                      isNewRecord ? 'text-[#E6C272] font-semibold' : 'text-[#CBBFA9]'
                    }`}
                  >
                    {isNewRecord
                      ? t('result.newRecord', { defaultValue: '新紀錄' })
                      : t('result.record', { defaultValue: '紀錄' })}
                  </span>
                </div>

                <div className="mt-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl sm:text-3xl font-gameSerif font-bold text-[#F3EAD8] tracking-tight leading-none">
                      {t('result.clearedTitle', { defaultValue: '試煉通關！' })}
                    </h2>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#D4B475] font-medium">
                      <span className="text-[10px]">❖</span>
                      <span>{badgeLabel}</span>
                    </div>
                  </div>

                  <div className="shrink-0 pt-0.5 flex flex-col items-end">
                    <StarRating stars={stars} sizeClassName="w-6 h-6 text-xl" gapClassName="gap-1" />
                    <span className="text-[10px] text-[#9B8D7A] font-mono-num mt-0.5">
                      {stars} / 3 ★
                    </span>
                  </div>
                </div>

                {matchingRival && rivalComparison !== null && (
                  <div className="mt-2.5 pt-2 border-t border-[#27211B] text-[11px] leading-snug">
                    <div className="font-semibold text-[#EBD5A7]">
                      {rivalComparison === 1
                        ? t('result.rivalWinTitle', { defaultValue: '踢館成功・反下戰帖！' })
                        : rivalComparison === 0
                          ? t('result.rivalTieTitle', { defaultValue: '勢均力敵・完全平手！' })
                          : effectiveMoves > matchingRival.clearMoves
                            ? t('result.rivalLoseMovesTitle', {
                                diff: effectiveMoves - matchingRival.clearMoves,
                                defaultValue: `只差 ${effectiveMoves - matchingRival.clearMoves} 步！同盤面立即重來`,
                              })
                            : t('result.rivalLoseScoreTitle', {
                                defaultValue: '步數打平，只差分數！同盤面立即重來',
                              })}
                    </div>
                    <div className="text-[#9B8D7A] mt-0.5">
                      {t('result.rivalLoseDesc', {
                        rivalMoves: matchingRival.clearMoves,
                        rivalScore: matchingRival.clearScore.toLocaleString(),
                        defaultValue: `對手戰績：${matchingRival.clearMoves} 步 · ${matchingRival.clearScore.toLocaleString()} 分`,
                      })}
                    </div>
                  </div>
                )}

                <div className="w-full h-[1px] bg-[#2c2e31] my-3" />

                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-[#9B8D7A] font-medium tracking-wide">
                      {t('result.totalScoreLabel', { defaultValue: '含省步獎勵總分' })}
                    </div>
                    <div className="text-3xl sm:text-4xl font-gameNum font-bold text-[#F3EAD8] tracking-tight leading-none whitespace-nowrap mt-1">
                      {totalScore.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right text-[11px] text-[#9B8D7A] font-mono-num leading-snug">
                    <div>
                      {t('result.baseScore', { defaultValue: '基礎得分' })}{' '}
                      <span className="text-[#DCD5C8]">{metrics.score.toLocaleString()}</span>
                    </div>
                    <div>
                      {t('result.moveBonus', { defaultValue: '省步獎勵' })}{' '}
                      <span className="text-[#E6C272]">+{moveBonus.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="w-full h-[1px] bg-[#2c2e31] my-3" />

                <div className="grid grid-cols-3 gap-2">
                  <div className="min-w-0 text-left">
                    <div className="text-[11px] text-[#9B8D7A] tracking-wide whitespace-nowrap">
                      {t('result.movesLabel', { defaultValue: '通關步數' })}
                    </div>
                    <div className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] mt-0.5 whitespace-nowrap tracking-tight leading-none">
                      {effectiveMoves}
                    </div>
                  </div>
                  <div className="min-w-0 text-center">
                    <div className="text-[11px] text-[#9B8D7A] tracking-wide whitespace-nowrap">
                      {t('result.maxSingleMove', { defaultValue: '單步最高' })}
                    </div>
                    <div className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] mt-0.5 whitespace-nowrap tracking-tight leading-none">
                      {metrics.maxSingleMoveScore.toLocaleString()}
                    </div>
                  </div>
                  <div className="min-w-0 text-right">
                    <div className="text-[11px] text-[#9B8D7A] tracking-wide whitespace-nowrap">
                      {t('result.maxCombo', { defaultValue: '最高連鎖' })}
                    </div>
                    <div className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] mt-0.5 whitespace-nowrap tracking-tight leading-none">
                      C{metrics.maxCombo}
                    </div>
                  </div>
                </div>

                <div className="w-full h-[1px] bg-[#2c2e31] my-3" />

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] text-[#9B8D7A] font-medium tracking-wide">
                    <span>{t('result.achievementListTitle', { defaultValue: '星級與成就清單' })}</span>
                    <span className="font-mono-num text-[#E6C272]">{stars}/3 ★</span>
                  </div>

                  <div className="flex flex-col divide-y divide-[#232528]">
                    {checklist.starCriteria.map((item) => {
                      const label =
                        item.kind === 'goal'
                          ? stageGoalSummary || t('result.starGoalLabel', { defaultValue: '達成試煉目標' })
                          : item.kind === 'par'
                            ? t('result.starParLabel', {
                                par: stage.parMoves,
                                defaultValue: `標準步數 ≤ ${stage.parMoves} 步`,
                              })
                            : t('result.starGoldLabel', {
                                gold: stage.goldMoves,
                                defaultValue: `金牌省步 ≤ ${stage.goldMoves} 步`,
                              });
                      const starGlyphs = '★'.repeat(item.stars);

                      return (
                        <div
                          key={item.kind}
                          className="flex items-center justify-between gap-2 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`shrink-0 text-[11px] w-4 text-center font-bold ${
                                item.achieved ? 'text-[#5BC290]' : 'text-[#5a5d60]'
                              }`}
                            >
                              {item.achieved ? '✓' : '○'}
                            </span>
                            <span
                              className={`shrink-0 text-[10px] font-mono-num w-9 ${
                                item.achieved ? 'text-[#E6C272]' : 'text-[#5a5d60]'
                              }`}
                            >
                              {starGlyphs}
                            </span>
                            <span
                              className={`min-w-0 truncate ${
                                item.achieved ? 'text-[#F3EAD8]' : 'text-[#9B8D7A]'
                              }`}
                            >
                              {label}
                            </span>
                          </div>

                          <span
                            className={`shrink-0 whitespace-nowrap text-[11px] font-mono-num ${
                              item.achieved ? 'text-[#5BC290]' : 'text-[#736654]'
                            }`}
                          >
                            {item.achieved
                              ? t('result.achievedTag', { defaultValue: '已達成' })
                              : t('result.movesOverShort', {
                                  diff: item.overMoves,
                                  defaultValue: `多 ${item.overMoves} 步`,
                                })}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {checklist.unlockedHonors.length > 0 && (
                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-[#9B8D7A] mr-0.5">
                        {t('result.honorsUnlockedLabel', { defaultValue: '本局榮譽' })}
                      </span>
                      {checklist.unlockedHonors.map((honor) => (
                        <span
                          key={honor.id}
                          className={`text-[11px] px-2 py-0.5 rounded-[3px] border leading-snug ${
                            honor.isPrimary
                              ? 'border-[#D4B475]/60 bg-[#241f15] text-[#EBD5A7] font-medium'
                              : 'border-[#3D3126] bg-[#1E1914] text-[#CBBFA9]'
                          }`}
                        >
                          {t(honor.labelKey, { defaultValue: honor.defaultLabel })}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 若為好友戰帖，可觀看對手重播 */}
                {canWatchRivalReplay && (
                  <button
                    type="button"
                    onClick={onWatchRivalReplay}
                    className="w-full py-2 px-3 rounded-[4px] border border-[#3D3126] bg-[#211B16] hover:bg-[#27211B] text-[#CBBFA9] hover:text-[#F3EAD8] text-xs font-medium tracking-wide mt-2 transition"
                  >
                    {t('result.watchRivalReplay', { defaultValue: '觀看對手重播' })}
                  </button>
                )}

                {/* 第一層主要行動按鈕：下一關 (若為最後一關則為重試) */}
                {onNextStage ? (
                  <button
                    type="button"
                    onClick={onNextStage}
                    className="w-full h-11 bg-[#F3EAD8] hover:bg-white text-[#14110E] rounded-[5px] px-5 flex items-center justify-between font-bold text-sm tracking-wide mt-3 active:scale-[0.99] transition shadow-md"
                  >
                    <span className="font-gameSans tracking-wider">
                      {t('result.nextStage', { defaultValue: '下一關' })}
                    </span>
                    <span className="text-lg leading-none font-bold">→</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="w-full h-11 bg-[#F3EAD8] hover:bg-white text-[#14110E] rounded-[5px] px-5 flex items-center justify-between font-bold text-sm tracking-wide mt-3 active:scale-[0.99] transition shadow-md"
                  >
                    <span className="font-gameSans tracking-wider">
                      {t('result.retryNow', { defaultValue: '重來一局' })}
                    </span>
                    <span className="text-lg leading-none font-bold">→</span>
                  </button>
                )}

                {/* 第二層次要操作：同盤面重來 + 檢視圖卡 + 分享戰報 (單行不換行，回饋改浮動 Toast 不撐版) */}
                <div className="flex items-center justify-between gap-2 pt-3 px-0.5">
                  <button
                    type="button"
                    onClick={onRetry}
                    className="text-xs font-medium text-[#CBBFA9] hover:text-[#F3EAD8] py-1.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
                  >
                    {t('result.retrySameBoard', { defaultValue: '同盤面重來' })}
                  </button>

                  {cardData && (
                    <button
                      type="button"
                      onClick={() => {
                        void handlePreviewCard();
                      }}
                      className="text-xs font-medium text-[#CBBFA9] hover:text-[#F3EAD8] py-1.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
                    >
                      {t('result.previewCard', { defaultValue: '檢視圖卡' })}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleShare}
                    disabled={busyAction !== null || !cardData}
                    className="text-xs font-medium text-[#F3EAD8] hover:text-white py-1.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap disabled:opacity-50"
                  >
                    {t('result.shareButton', { defaultValue: '分享戰報' })}
                  </button>
                </div>
              </div>
            ) : (
              /* ========== 未通關畫面 (步數用盡) ========== */
              <div className="flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs pb-2.5 border-b border-[#3D3126]">
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide shrink-0 whitespace-nowrap"
                  >
                    {t('common.backShort', { defaultValue: '返回' })}
                  </button>
                  <span className="font-gameSerif text-sm font-semibold text-[#F3EAD8] text-center leading-tight min-w-0">
                    {stage.code} {stageName}
                  </span>
                  <span className="w-8 shrink-0" />
                </div>

                <div className="mt-3">
                  <h2 className="text-2xl sm:text-3xl font-gameSerif font-bold text-[#F3EAD8] tracking-tight leading-none">
                    {t('result.failedTitle', { defaultValue: '試煉未達成' })}
                  </h2>
                  <p className="text-xs text-[#9B8D7A] mt-1.5">
                    {t('result.failedSubtitle', { defaultValue: '步數已用盡' })}  ·  {effectiveMoves}/{stage.moveLimit} 步
                  </p>
                </div>

                <div className="w-full h-[1px] bg-[#3D3126] my-3" />

                {/* 目標進度明細 */}
                <div className="flex flex-col gap-3 py-1">
                  <div className="text-xs text-[#9B8D7A]">
                    {t('result.goalsProgress', { defaultValue: '目標進度' })}
                  </div>
                  {goalEvaluation.goals.map((item, idx) => {
                    const pct = Math.min(100, Math.round((item.current / Math.max(1, item.target)) * 100));
                    return (
                      <div key={idx} className="flex flex-col gap-1 text-xs">
                        <div className="flex items-center justify-between text-[#CBBFA9]">
                          <span>{formatStageGoalLabel(item.goal, t)}</span>
                          <span className="font-mono-num font-bold text-[#F3EAD8]">
                            {item.current.toLocaleString()} / {item.target.toLocaleString()}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-[#3D3126] rounded-full overflow-hidden">
                          <div className="h-full bg-[#F3EAD8] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="w-full h-[1px] bg-[#3D3126] my-3" />

                {/* 底部操作：主按鈕同盤面重來，次按鈕返回首頁 */}
                <button
                  type="button"
                  onClick={onRetry}
                  className="w-full h-11 bg-[#F3EAD8] hover:bg-white text-[#14110E] rounded-[5px] px-5 flex items-center justify-between font-bold text-sm tracking-wide mt-2 active:scale-[0.99] transition shadow-md"
                >
                  <span className="font-gameSans tracking-wider">
                    {t('result.retryNow', { defaultValue: '同盤面重來' })}
                  </span>
                  <span className="text-lg leading-none font-bold">→</span>
                </button>

                <div className="text-center pt-3">
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="text-xs text-[#9B8D7A] hover:text-[#F3EAD8] py-1.5 tracking-wide transition whitespace-nowrap"
                  >
                    {t('result.goHome', { defaultValue: '返回首頁' })}
                  </button>
                </div>
              </div>
            )}
          </motion.div>

          {/* 輕量戰績圖卡預覽層 */}
          {previewCardUrl && (
            <div
              className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
              onClick={() => setPreviewCardUrl(null)}
            >
              <div
                className="w-full max-w-[360px] flex flex-col items-center gap-3 rounded-xl bg-[#14110E] border border-[#3D3126] p-3.5 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-full flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F3EAD8]">
                    {t('result.previewCard', { defaultValue: '檢視圖卡' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewCardUrl(null)}
                    className="text-[#CBBFA9] hover:text-[#F3EAD8] px-2 py-0.5 rounded border border-[#3D3126] bg-[#211B16] shrink-0 whitespace-nowrap"
                  >
                    {t('common.close', { defaultValue: '關閉' })}
                  </button>
                </div>

                <img
                  src={previewCardUrl}
                  alt={`Runic ${stage.code} ${stageName}`}
                  className="w-full max-h-[66vh] object-contain rounded-lg border border-[#3D3126] shadow-xl"
                />

                <div className="w-full flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleDownloadCard();
                    }}
                    disabled={busyAction !== null}
                    className="flex-1 h-10 rounded-[5px] bg-[#211B16] hover:bg-[#27211B] border border-[#3D3126] text-[#F3EAD8] text-xs font-medium whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {busyAction === 'download'
                      ? t('result.downloadingCard', { defaultValue: '儲存中...' })
                      : t('result.downloadCard', { defaultValue: '下載戰績圖卡' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleShareText();
                    }}
                    disabled={busyAction !== null}
                    className="flex-1 h-10 rounded-[5px] bg-[#211B16] hover:bg-[#27211B] border border-[#3D3126] text-[#F3EAD8] text-xs font-medium whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {t('result.sendTextButton', { defaultValue: '發送文字' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleShare();
                    }}
                    disabled={busyAction !== null}
                    className="flex-1 h-10 rounded-[5px] bg-[#F3EAD8] hover:bg-white text-[#14110E] text-xs font-bold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {t('result.shareButton', { defaultValue: '分享戰報' })}
                  </button>
                </div>
              </div>
            </div>
          )}

          <AnimatePresence>
            {feedback && (
              <div
                className="pointer-events-none fixed inset-x-0 z-[80] flex justify-center px-4"
                style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
              >
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.16 }}
                  className={`pointer-events-auto max-w-[92vw] px-4 py-2 rounded-full border shadow-2xl text-xs font-medium backdrop-blur-md flex items-center gap-3 ${
                    feedback.kind === 'failed'
                      ? 'bg-[#2a1518]/95 border-rose-500/50 text-rose-200'
                      : 'bg-[#211B16]/95 border-[#594734] text-[#F3EAD8]'
                  }`}
                >
                  <span>{feedback.text}</span>
                  {feedback.actionLabel && feedback.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        feedback.onAction?.();
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#F3EAD8] hover:bg-white text-[#14110E] text-[11px] font-bold whitespace-nowrap active:scale-95 transition shrink-0"
                    >
                      {feedback.actionLabel}
                    </button>
                  )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

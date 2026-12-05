import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  evaluateStageGoals,
  StageDefinition,
  StageGoalProgress,
  StageMetrics,
} from '../src/game/stageCatalog';
import { VerifiedChallenge } from '../src/game/shareCode';
import { formatStageGoalLabel } from './StageResultModal';
import { AnimatedScoreValue } from './AnimatedScoreValue';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';

export const STAGE_HUD_ROTATE_MS = 3500;

export interface StageReplayControlsProps {
  replayPaused?: boolean;
  replaySpeed?: 1 | 2;
  replayFinished?: boolean;
  onToggleReplayPause?: () => void;
  onSetReplaySpeed?: (speed: 1 | 2) => void;
  onStopReplay?: () => void;
  onRestartReplay?: () => void;
  compact?: boolean;
}

export const StageReplayControls: React.FC<StageReplayControlsProps> = ({
  replayPaused = false,
  replaySpeed = 1,
  replayFinished = false,
  onToggleReplayPause,
  onSetReplaySpeed,
  onStopReplay,
  onRestartReplay,
  compact = false,
}) => {
  const { t } = useTranslation();

  return (
    <div
      className={`w-full flex items-center justify-between gap-2 select-none ${
        compact ? 'pt-1.5 text-xs font-semibold' : 'py-1.5 text-sm font-semibold'
      }`}
    >
      {replayFinished && onRestartReplay ? (
        <button
          type="button"
          onClick={onRestartReplay}
          className="text-[#F3EAD8] hover:text-white px-2.5 py-1 rounded-[4px] bg-[#241D17] border border-[#433629] tracking-wide active:scale-95 transition whitespace-nowrap"
        >
          {t('common.restart', { defaultValue: '重新播放' })}
        </button>
      ) : (
        <button
          type="button"
          onClick={onToggleReplayPause}
          className="text-[#F3EAD8] hover:text-white px-2.5 py-1 rounded-[4px] bg-[#241D17] border border-[#433629] tracking-wide active:scale-95 transition whitespace-nowrap"
        >
          {replayPaused
            ? t('replay.play', { defaultValue: '繼續' })
            : t('replay.pause', { defaultValue: '暫停' })}
        </button>
      )}

      <button
        type="button"
        onClick={() => onSetReplaySpeed?.(replaySpeed === 1 ? 2 : 1)}
        className="text-[#CBBFA9] hover:text-[#F3EAD8] font-gameNum px-2.5 py-1 font-bold active:scale-95 transition whitespace-nowrap"
      >
        {replaySpeed}.0×
      </button>

      <button
        type="button"
        onClick={onStopReplay}
        className="text-[#CBBFA9] hover:text-[#F3EAD8] px-2.5 py-1 tracking-wide active:scale-95 transition whitespace-nowrap"
      >
        {t('replay.exit', { defaultValue: '退出重播' })}
      </button>
    </div>
  );
};

export interface StageHudProps {
  stage: StageDefinition;
  metrics: StageMetrics;
  rivalChallenge: VerifiedChallenge | null;
  layout: 'portrait' | 'landscape' | 'fullscreen';
  onGoHome: () => void;
  onReset?: () => void;
  onExitFullscreen?: () => void;
  rightSlot?: React.ReactNode;
  isReplaying?: boolean;
  replayMode?: 'rival' | 'solution';
  replayActionHint?: string;
  replayPaused?: boolean;
  replaySpeed?: 1 | 2;
  replayStep?: number;
  replayTotalSteps?: number;
  replayFinished?: boolean;
  showInlineReplayControls?: boolean;
  onToggleReplayPause?: () => void;
  onSetReplaySpeed?: (speed: 1 | 2) => void;
  onStopReplay?: () => void;
  onRestartReplay?: () => void;
}

const formatGoalProgressText = (item: StageGoalProgress): string => {
  const { goal, current, target } = item;
  if (goal.kind === 'score' || goal.kind === 'singleMoveScore') {
    return `${current.toLocaleString()} / ${target.toLocaleString()}`;
  }
  return `${current} / ${target}`;
};

export const StageHud: React.FC<StageHudProps> = ({
  stage,
  metrics,
  rivalChallenge,
  layout,
  onGoHome,
  onReset,
  onExitFullscreen,
  rightSlot,
  isReplaying = false,
  replayMode = 'rival',
  replayActionHint,
  replayPaused = false,
  replaySpeed = 1,
  replayStep = 0,
  replayTotalSteps = 0,
  replayFinished = false,
  showInlineReplayControls = true,
  onToggleReplayPause,
  onSetReplaySpeed,
  onStopReplay,
  onRestartReplay,
}) => {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotionPreference();
  const [cycleTick, setCycleTick] = useState(0);

  const evaluation = useMemo(() => evaluateStageGoals(stage, metrics), [stage, metrics]);
  const remainingMoves = Math.max(0, stage.moveLimit - metrics.moves);
  const stageName = t(stage.nameKey, { defaultValue: stage.defaultName });

  const goals = evaluation.goals;
  const goalPct = useMemo(() => {
    if (goals.length === 0) return 0;
    const sum = goals.reduce((acc, item) => {
      const ratio = Math.min(1, Math.max(0, item.current / Math.max(1, item.target)));
      return acc + ratio;
    }, 0);
    return Math.round((sum / goals.length) * 100);
  }, [goals]);

  const fullscreenSlideCount = isReplaying ? 1 : 1 + goals.length;
  const shouldRotate =
    !isReplaying &&
    ((layout === 'fullscreen' && fullscreenSlideCount > 1) ||
      (layout === 'portrait' && goals.length > 1));

  useEffect(() => {
    setCycleTick(0);
  }, [stage.id, layout, isReplaying]);

  useEffect(() => {
    if (!shouldRotate) return;
    const timer = window.setInterval(() => {
      setCycleTick(prev => prev + 1);
    }, STAGE_HUD_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [shouldRotate]);

  const activeFullscreenSlide = fullscreenSlideCount > 0 ? cycleTick % fullscreenSlideCount : 0;
  const activePortraitGoal = goals.length > 0 ? goals[cycleTick % goals.length] : null;
  const activePortraitGoalIdx = goals.length > 0 ? cycleTick % goals.length : 0;
  const activePortraitGoalPct = activePortraitGoal
    ? Math.min(100, Math.max(0, Math.round((activePortraitGoal.current / Math.max(1, activePortraitGoal.target)) * 100)))
    : goalPct;

  const replayBadgeLabel =
    replayMode === 'solution'
      ? t('replay.solutionBadge', { defaultValue: '3★ 正解示範' })
      : t('replay.badge', { defaultValue: '對手重播' });

  const renderInlineReplayControls = (compact = false) => {
    if (!isReplaying || !showInlineReplayControls) return null;
    return (
      <div className="w-full pt-1 select-none">
        {replayActionHint && layout === 'landscape' && (
          <div className="text-[11px] text-[#E6C272] bg-[#1c1a15] border border-[#4a3e27] rounded-[4px] px-2 py-1 mb-1.5 leading-snug">
            {replayActionHint}
          </div>
        )}
        <StageReplayControls
          replayPaused={replayPaused}
          replaySpeed={replaySpeed}
          replayFinished={replayFinished}
          onToggleReplayPause={onToggleReplayPause}
          onSetReplaySpeed={onSetReplaySpeed}
          onStopReplay={onStopReplay}
          onRestartReplay={onRestartReplay}
          compact={compact}
        />
      </div>
    );
  };

  if (layout === 'fullscreen') {
    return (
      <div className="w-full flex flex-col gap-1 px-2.5 py-1.5 z-30 bg-[#1C1611]/95 backdrop-blur-sm border-b border-[#4D3D2D] select-none text-[#F3EAD8]">
        <div className="w-full flex items-center justify-between gap-2 min-w-0 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="text-[#CBBFA9] hover:text-[#F3EAD8] font-medium py-0.5 shrink-0 whitespace-nowrap active:scale-95 transition"
            >
              ‹ {t('common.backShort', { defaultValue: '返回' })}
            </button>
            <span className="font-gameSerif text-sm font-semibold text-[#F3EAD8] whitespace-nowrap">
              {stage.code} {stageName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            {isReplaying ? (
              <button
                type="button"
                onClick={onStopReplay}
                className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide active:scale-95 transition whitespace-nowrap"
              >
                {t('replay.finish', { defaultValue: '結束' })}
              </button>
            ) : (
              rightSlot
            )}
          </div>
        </div>

        <div
          className="w-full min-h-[20px] flex items-center text-[11px] font-mono-num"
          onClick={
            !isReplaying && fullscreenSlideCount > 1
              ? () => setCycleTick(prev => prev + 1)
              : undefined
          }
        >
          <AnimatePresence mode="wait" initial={false}>
            {isReplaying || activeFullscreenSlide === 0 ? (
              <motion.div
                key="hud-stats"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.25 }}
                className="w-full flex items-center justify-between gap-3"
              >
                <span className="text-[#9B8D7A] inline-flex items-baseline gap-1 whitespace-nowrap">
                  <span className={isReplaying && replayMode === 'solution' ? 'text-[#E6C272]' : ''}>
                    {isReplaying ? replayBadgeLabel : t('stage.hud.movesLeft', { defaultValue: '剩餘步數' })}
                  </span>
                  <strong className="text-sm text-[#F3EAD8] font-gameNum leading-none">
                    {isReplaying ? String(replayStep).padStart(2, '0') : remainingMoves}
                  </strong>
                  <span className="text-[10px] text-[#736654]">
                    /{isReplaying ? replayTotalSteps : stage.moveLimit}
                  </span>
                </span>
                <span className="text-[#9B8D7A] inline-flex items-baseline gap-1 whitespace-nowrap">
                  <span>{t('common.score', { defaultValue: '分數' })}</span>
                  <strong className="text-sm text-[#F3EAD8] font-gameNum leading-none">
                    <AnimatedScoreValue value={metrics.score} />
                  </strong>
                </span>
              </motion.div>
            ) : (
              (() => {
                const goalIndex = activeFullscreenSlide - 1;
                const activeGoal = goals[goalIndex];
                if (!activeGoal) return null;
                const itemPct = Math.min(
                  100,
                  Math.max(0, Math.round((activeGoal.current / Math.max(1, activeGoal.target)) * 100)),
                );
                return (
                  <motion.div
                    key={`hud-goal-${goalIndex}`}
                    initial={reducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={reducedMotion ? undefined : { opacity: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.25 }}
                    className="w-full flex items-center justify-between gap-2"
                  >
                    <span
                      className={`min-w-0 truncate ${
                        activeGoal.completed ? 'text-[#5BC290]' : 'text-[#F3EAD8]'
                      }`}
                    >
                      {activeGoal.completed ? '✓ ' : ''}
                      {goals.length > 1 ? `${goalIndex + 1}/${goals.length} ` : ''}
                      {formatStageGoalLabel(activeGoal.goal, t)}
                    </span>
                    <span
                      className={`shrink-0 whitespace-nowrap font-gameNum ${
                        activeGoal.completed ? 'text-[#5BC290]' : 'text-[#CBBFA9]'
                      }`}
                    >
                      {formatGoalProgressText(activeGoal)} · {itemPct}%
                    </span>
                  </motion.div>
                );
              })()
            )}
          </AnimatePresence>
        </div>

        <div className="w-full h-[3px] bg-[#3D3126] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#C89B54] rounded-full transition-all duration-300"
            style={{ width: `${isReplaying ? (replayTotalSteps > 0 ? (replayStep / replayTotalSteps) * 100 : 0) : goalPct}%` }}
          />
        </div>

        {isReplaying && replayActionHint && (
          <div className="text-[11px] text-[#E6C272] leading-snug truncate">
            {replayActionHint}
          </div>
        )}

        {renderInlineReplayControls(true)}
      </div>
    );
  }

  if (layout === 'landscape') {
    return (
      <div className="w-full flex flex-col justify-between h-full py-2 px-1 text-[#F3EAD8]">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#3D3126]">
          <button
            type="button"
            onClick={onGoHome}
            className="text-xs text-[#CBBFA9] hover:text-[#F3EAD8] py-1 shrink-0 whitespace-nowrap"
          >
            ‹ {t('common.backShort', { defaultValue: '返回' })}
          </button>
          <span className="font-gameSerif text-sm font-bold text-[#F3EAD8] text-center leading-tight min-w-0">
            {stage.code} {stageName}
          </span>
          {rightSlot || <span className="w-6 shrink-0" />}
        </div>

        <div className="flex flex-col gap-3 my-auto">
          <div>
            <div className="text-[11px] text-[#9B8D7A]">
              {isReplaying ? replayBadgeLabel : t('stage.hud.movesLeft', { defaultValue: '剩餘步數' })}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5 whitespace-nowrap">
              <span className="text-4xl font-gameNum font-bold text-[#F3EAD8] leading-none">
                {isReplaying ? String(replayStep).padStart(2, '0') : remainingMoves}
              </span>
              <span className="text-xs text-[#736654] font-mono-num">
                {isReplaying ? `/ ${replayTotalSteps}` : `/ ${stage.moveLimit}`}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#9B8D7A]">{t('common.score', { defaultValue: '目前得分' })}</div>
            <div className="text-2xl font-gameNum font-bold text-[#F3EAD8] leading-none mt-1">
              <AnimatedScoreValue value={metrics.score} />
            </div>
            {goals.length > 0 && (
              <div className="flex flex-col gap-0.5 mt-1">
                {goals.map((item, idx) => (
                  <div
                    key={idx}
                    className={`text-[11px] font-mono-num ${
                      item.completed ? 'text-[#5BC290]' : 'text-[#CBBFA9]'
                    }`}
                  >
                    {item.completed ? '✓ ' : ''}
                    {formatStageGoalLabel(item.goal, t)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="w-full h-1 bg-[#3D3126] rounded-full overflow-hidden">
            <div className="h-full bg-[#C89B54] rounded-full transition-all duration-300" style={{ width: `${goalPct}%` }} />
          </div>

          <div className="text-[10px] text-[#CBBFA9]">
            {t('stage.hud.progress', { defaultValue: `目標進度 · ${goalPct}%` })}
          </div>
        </div>

        {renderInlineReplayControls(true)}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col pt-0.5 pb-0.5 px-1 select-none text-[#F3EAD8]">
      <div className="w-full flex items-center justify-between gap-2 text-xs pb-1 border-b border-[#332920]">
        <button
          type="button"
          onClick={onGoHome}
          className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
        >
          {t('home.backHome', { defaultValue: '回首頁' })}
        </button>

        <h2 className="font-gameSerif text-sm font-bold text-[#F3EAD8] tracking-wide text-center leading-tight min-w-0 truncate">
          {stage.code} {stageName}
        </h2>

        {isReplaying ? (
          <button
            type="button"
            onClick={onStopReplay}
            className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
          >
            {t('replay.finish', { defaultValue: '結束' })}
          </button>
        ) : (
          <div className="flex items-center shrink-0">
            {rightSlot || (
              <span className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide cursor-pointer whitespace-nowrap">
                {t('common.menu', { defaultValue: '選單' })}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="w-full pt-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0 inline-flex items-baseline gap-1.5 whitespace-nowrap">
            <span
              className={`text-[11px] tracking-wide ${
                isReplaying && replayMode === 'solution' ? 'text-[#E6C272] font-medium' : 'text-[#9B8D7A]'
              }`}
            >
              {isReplaying ? replayBadgeLabel : t('stage.hud.movesLeft', { defaultValue: '剩餘' })}
            </span>
            <span className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] leading-none tracking-tight">
              {isReplaying ? String(replayStep).padStart(2, '0') : remainingMoves}
            </span>
            <span className="text-[11px] text-[#736654] font-gameNum">
              /{isReplaying ? replayTotalSteps : stage.moveLimit}
            </span>
          </div>

          <div className="min-w-0 inline-flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[11px] text-[#9B8D7A] tracking-wide">
              {isReplaying
                ? t('replay.currentScore', { defaultValue: '得分' })
                : t('common.score', { defaultValue: '分數' })}
            </span>
            <span className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] leading-none tracking-tight">
              <AnimatedScoreValue value={metrics.score} />
            </span>
          </div>
        </div>

        <div className="w-full h-[3px] bg-[#3D3126] rounded-full mt-1 overflow-hidden">
          <div
            className="h-full bg-[#C89B54] rounded-full transition-all duration-300"
            style={{ width: `${isReplaying ? (replayTotalSteps > 0 ? (replayStep / replayTotalSteps) * 100 : 0) : goalPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] mt-1 text-[#9B8D7A] leading-snug">
          {isReplaying ? (
            <span className="text-[#E6C272] min-w-0 truncate">
              {replayActionHint ??
                t('replay.stepProgress', {
                  current: replayStep,
                  total: replayTotalSteps,
                  defaultValue: `第 ${replayStep} / ${replayTotalSteps} 步`,
                })}
            </span>
          ) : (
            <>
              <div
                className="min-w-0 flex-1 overflow-hidden"
                onClick={goals.length > 1 ? () => setCycleTick(prev => prev + 1) : undefined}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={`portrait-goal-${activePortraitGoalIdx}`}
                    initial={reducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={reducedMotion ? undefined : { opacity: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.25 }}
                    className={`block truncate ${
                      activePortraitGoal?.completed ? 'text-[#5BC290]' : 'text-[#CBBFA9]'
                    }`}
                  >
                    {activePortraitGoal
                      ? `${activePortraitGoal.completed ? '✓ ' : ''}${
                          goals.length > 1 ? `${activePortraitGoalIdx + 1}/${goals.length} ` : ''
                        }${formatStageGoalLabel(activePortraitGoal.goal, t)} · ${activePortraitGoalPct}%`
                      : `${goalPct}%`}
                  </motion.span>
                </AnimatePresence>
              </div>
              <span className="shrink-0 whitespace-nowrap font-mono-num">
                {rivalChallenge
                  ? t('stage.hud.rivalLine', {
                      moves: rivalChallenge.clearMoves,
                      defaultValue: `對手 ${rivalChallenge.clearMoves} 步`,
                    })
                  : t('stage.hud.goldTarget', {
                      gold: stage.goldMoves,
                      defaultValue: `3★ ≤${stage.goldMoves} 步`,
                    })}
              </span>
            </>
          )}
        </div>
      </div>

      {renderInlineReplayControls(true)}
    </div>
  );
};

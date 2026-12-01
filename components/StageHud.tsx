import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  evaluateStageGoals,
  StageDefinition,
  StageGoalProgress,
  StageMetrics,
} from '../src/game/stageCatalog';
import { VerifiedChallenge } from '../src/game/shareCode';
import { formatStageGoalLabel } from './StageResultModal';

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
          className="text-[#F4F2EC] hover:text-white px-2.5 py-1 rounded-[4px] bg-[#222428] border border-[#37393B] tracking-wide active:scale-95 transition whitespace-nowrap"
        >
          {t('common.restart', { defaultValue: '重新播放' })}
        </button>
      ) : (
        <button
          type="button"
          onClick={onToggleReplayPause}
          className="text-[#F4F2EC] hover:text-white px-2.5 py-1 rounded-[4px] bg-[#222428] border border-[#37393B] tracking-wide active:scale-95 transition whitespace-nowrap"
        >
          {replayPaused
            ? t('replay.play', { defaultValue: '繼續' })
            : t('replay.pause', { defaultValue: '暫停' })}
        </button>
      )}

      <button
        type="button"
        onClick={() => onSetReplaySpeed?.(replaySpeed === 1 ? 2 : 1)}
        className="text-[#BBBDBA] hover:text-[#F4F2EC] font-gameNum px-2.5 py-1 font-bold active:scale-95 transition whitespace-nowrap"
      >
        {replaySpeed}.0×
      </button>

      <button
        type="button"
        onClick={onStopReplay}
        className="text-[#BBBDBA] hover:text-[#F4F2EC] px-2.5 py-1 tracking-wide active:scale-95 transition whitespace-nowrap"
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

  const evaluation = useMemo(() => evaluateStageGoals(stage, metrics), [stage, metrics]);
  const remainingMoves = Math.max(0, stage.moveLimit - metrics.moves);
  const stageName = t(stage.nameKey, { defaultValue: stage.defaultName });

  const primaryGoal = evaluation.goals[0];
  const goalTarget = primaryGoal ? primaryGoal.target : 1;
  const goalCurrent = primaryGoal ? primaryGoal.current : 0;
  const goalPct = Math.min(100, Math.max(0, Math.round((goalCurrent / Math.max(1, goalTarget)) * 100)));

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
      <div className="w-full flex flex-col gap-1 px-2 py-1 z-30 bg-[#151617]/95 backdrop-blur-sm border-b border-[#2e3033] select-none text-[#F4F2EC]">
        <div className="w-full flex items-center justify-between gap-2 min-w-0 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="text-[#BBBDBA] hover:text-[#F4F2EC] font-medium py-0.5 shrink-0 whitespace-nowrap active:scale-95 transition"
            >
              ‹ {t('common.backShort', { defaultValue: '返回' })}
            </button>
            <span className="font-gameSerif text-sm font-semibold text-[#F4F2EC] whitespace-nowrap">
              {stage.code} {stageName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            {isReplaying ? (
              <button
                type="button"
                onClick={onStopReplay}
                className="text-[#BBBDBA] hover:text-[#F4F2EC] py-0.5 tracking-wide active:scale-95 transition whitespace-nowrap"
              >
                {t('replay.finish', { defaultValue: '結束' })}
              </button>
            ) : (
              rightSlot
            )}
          </div>
        </div>

        <div className="w-full flex items-center justify-between gap-2 text-[11px] font-mono-num">
          <span className="text-[#898D8D] inline-flex items-baseline gap-1 whitespace-nowrap">
            <span className={isReplaying && replayMode === 'solution' ? 'text-[#E6C272]' : ''}>
              {isReplaying ? replayBadgeLabel : t('stage.hud.movesLeft', { defaultValue: '剩餘' })}
            </span>
            <strong className="text-sm text-[#F4F2EC] font-gameNum leading-none">
              {isReplaying ? String(replayStep).padStart(2, '0') : remainingMoves}
            </strong>
            <span className="text-[10px] text-[#626667]">
              /{isReplaying ? replayTotalSteps : stage.moveLimit}
            </span>
          </span>
          {primaryGoal && !isReplaying && (
            <span className="text-[10px] text-[#BBBDBA] text-center leading-tight truncate">
              {formatStageGoalLabel(primaryGoal.goal, t)} · {goalPct}%
            </span>
          )}
          <span className="text-[#898D8D] inline-flex items-baseline gap-1 whitespace-nowrap">
            <span>{t('common.scoreShort', { defaultValue: '分' })}</span>
            <strong className="text-sm text-[#F4F2EC] font-gameNum leading-none">
              {metrics.score.toLocaleString()}
            </strong>
          </span>
        </div>

        <div className="w-full h-[3px] bg-[#343638] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#F4F2EC] rounded-full transition-all duration-300"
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
      <div className="w-full flex flex-col justify-between h-full py-2 px-1 text-[#F4F2EC]">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#343638]">
          <button
            type="button"
            onClick={onGoHome}
            className="text-xs text-[#BBBDBA] hover:text-[#F4F2EC] py-1 shrink-0 whitespace-nowrap"
          >
            ‹ {t('common.backShort', { defaultValue: '返回' })}
          </button>
          <span className="font-gameSerif text-sm font-bold text-[#F4F2EC] text-center leading-tight min-w-0">
            {stage.code} {stageName}
          </span>
          {rightSlot || <span className="w-6 shrink-0" />}
        </div>

        <div className="flex flex-col gap-3 my-auto">
          <div>
            <div className="text-[11px] text-[#898D8D]">
              {isReplaying ? replayBadgeLabel : t('stage.hud.movesLeft', { defaultValue: '剩餘步數' })}
            </div>
            <div className="flex items-baseline gap-1 mt-0.5 whitespace-nowrap">
              <span className="text-4xl font-gameNum font-bold text-[#F4F2EC] leading-none">
                {isReplaying ? String(replayStep).padStart(2, '0') : remainingMoves}
              </span>
              <span className="text-xs text-[#626667] font-mono-num">
                {isReplaying ? `/ ${replayTotalSteps}` : `/ ${stage.moveLimit}`}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#898D8D]">{t('common.score', { defaultValue: '目前得分' })}</div>
            <div className="text-2xl font-gameNum font-bold text-[#F4F2EC] leading-none mt-1">
              {metrics.score.toLocaleString()}
            </div>
            {primaryGoal && (
              <div className="text-[11px] text-[#BBBDBA] mt-1 font-mono-num">
                {formatStageGoalLabel(primaryGoal.goal, t)}
              </div>
            )}
          </div>

          <div className="w-full h-1 bg-[#343638] rounded-full overflow-hidden">
            <div className="h-full bg-[#F4F2EC] rounded-full transition-all duration-300" style={{ width: `${goalPct}%` }} />
          </div>

          <div className="text-[10px] text-[#BBBDBA]">
            {t('stage.hud.progress', { defaultValue: `目標進度 · ${goalPct}%` })}
          </div>
        </div>

        {renderInlineReplayControls(true)}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col pt-0.5 pb-0.5 px-1 select-none text-[#F4F2EC]">
      <div className="w-full flex items-center justify-between gap-2 text-xs pb-1 border-b border-[#2e3033]">
        <button
          type="button"
          onClick={onGoHome}
          className="text-[#BBBDBA] hover:text-[#F4F2EC] py-0.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
        >
          {t('home.backHome', { defaultValue: '回首頁' })}
        </button>

        <h2 className="font-gameSerif text-sm font-bold text-[#F4F2EC] tracking-wide text-center leading-tight min-w-0 truncate">
          {stage.code} {stageName}
        </h2>

        {isReplaying ? (
          <button
            type="button"
            onClick={onStopReplay}
            className="text-[#BBBDBA] hover:text-[#F4F2EC] py-0.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
          >
            {t('replay.finish', { defaultValue: '結束' })}
          </button>
        ) : (
          <div className="flex items-center shrink-0">
            {rightSlot || (
              <span className="text-[#BBBDBA] hover:text-[#F4F2EC] py-0.5 tracking-wide cursor-pointer whitespace-nowrap">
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
                isReplaying && replayMode === 'solution' ? 'text-[#E6C272] font-medium' : 'text-[#898D8D]'
              }`}
            >
              {isReplaying ? replayBadgeLabel : t('stage.hud.movesLeft', { defaultValue: '剩餘' })}
            </span>
            <span className="text-lg sm:text-xl font-gameNum font-bold text-[#F4F2EC] leading-none tracking-tight">
              {isReplaying ? String(replayStep).padStart(2, '0') : remainingMoves}
            </span>
            <span className="text-[11px] text-[#626667] font-gameNum">
              /{isReplaying ? replayTotalSteps : stage.moveLimit}
            </span>
          </div>

          <div className="min-w-0 inline-flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[11px] text-[#898D8D] tracking-wide">
              {isReplaying
                ? t('replay.currentScore', { defaultValue: '得分' })
                : t('common.score', { defaultValue: '分數' })}
            </span>
            <span className="text-lg sm:text-xl font-gameNum font-bold text-[#F4F2EC] leading-none tracking-tight">
              {metrics.score.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="w-full h-[3px] bg-[#343638] rounded-full mt-1 overflow-hidden">
          <div
            className="h-full bg-[#F4F2EC] rounded-full transition-all duration-300"
            style={{ width: `${isReplaying ? (replayTotalSteps > 0 ? (replayStep / replayTotalSteps) * 100 : 0) : goalPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] mt-1 text-[#898D8D] leading-snug">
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
              <span className="text-[#BBBDBA] min-w-0 truncate">
                {primaryGoal
                  ? `${formatStageGoalLabel(primaryGoal.goal, t)} · ${goalPct}%`
                  : `${goalPct}%`}
              </span>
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

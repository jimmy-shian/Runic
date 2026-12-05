import React from 'react';
import { GridState, SoundType, SwapSignal } from '../types';
import { BoardFeedbackEvent } from '../src/game/scoring';
import { GameBoard } from './GameBoard';
import { RuneEvolutionLoader } from './RuneEvolutionLoader';

export interface AssetProgress {
  loaded: number;
  failed: number;
  total: number;
  failedUrls: string[];
}

export interface BoardStageProps {
  assetsReady: boolean;
  assetProgress: Pick<AssetProgress, 'loaded' | 'total' | 'failed'>;
  onRetryAssets: () => void;
  grid: GridState;
  swapSignal: SwapSignal | null;
  swappingPair: { cellA: number; cellB: number } | null;
  feedbackEvent?: BoardFeedbackEvent | null;
  feedbackSpeedScale?: number;
  isProcessing: boolean;
  onInteraction: (fromId: number, toId: number) => void;
  onDiscard: (fromId: number) => void;
  isFullscreen: boolean;
  isLandscape: boolean;
  onSound: (type: SoundType, combo?: number) => void;
  presetGlowIds?: ReadonlySet<number>;
  warnHighLevelDiscard?: boolean;
  readOnly?: boolean;
}

export const BoardStage: React.FC<BoardStageProps> = ({
  assetsReady,
  assetProgress,
  onRetryAssets,
  grid,
  swapSignal,
  swappingPair,
  feedbackEvent,
  feedbackSpeedScale,
  isProcessing,
  onInteraction,
  onDiscard,
  isFullscreen,
  isLandscape,
  onSound,
  presetGlowIds,
  warnHighLevelDiscard,
  readOnly,
}) =>
  assetsReady ? (
    <GameBoard
      grid={grid}
      swapSignal={swapSignal}
      swappingPair={swappingPair}
      feedbackEvent={feedbackEvent}
      feedbackSpeedScale={feedbackSpeedScale}
      isProcessing={isProcessing}
      onInteraction={onInteraction}
      onDiscard={onDiscard}
      isFullscreen={isFullscreen}
      isLandscape={isLandscape}
      onSound={onSound}
      presetGlowIds={presetGlowIds}
      warnHighLevelDiscard={warnHighLevelDiscard}
      readOnly={readOnly}
    />
  ) : (
    <RuneEvolutionLoader
      loadedCount={assetProgress.loaded}
      totalCount={assetProgress.total}
      failedCount={assetProgress.failed}
      onRetry={onRetryAssets}
    />
  );

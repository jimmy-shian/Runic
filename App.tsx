import { SplashAd } from './components/SplashAd';
import { StudioAnnouncementOverlay } from './components/StudioAnnouncementOverlay';
import { EdgeAdBanner } from './components/EdgeAdBanner';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { preloadRuneImages, retryPreloadRuneImages } from './runeAssets';
import { useSound } from './hooks/useSound';
import { useGameLogic } from './hooks/useGameLogic';
import { useStageGameLogic } from './hooks/useStageGameLogic';
import { useViewport } from './hooks/useViewport';
import { useFullscreen } from './hooks/useFullscreen';
import { ActionButtons, UnifiedMenuDropdown } from './components/ActionButtons';
import { AssetProgress, BoardStage } from './components/BoardStage';
import { StageHud, StageReplayControls } from './components/StageHud';
import { EndlessHud } from './components/EndlessHud';
import { HomeHub } from './components/HomeHub';
import { ChallengePreviewModal } from './components/ChallengePreviewModal';
import { StageResultModal } from './components/StageResultModal';
import { HelpModal } from './components/HelpModal';
import { RuneStatsModal } from './components/RuneStatsModal';
import { CollectionModal } from './components/CollectionModal';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  BADGE_META,
  computeBadgeId,
  computeStageTotalScore,
  getStageById,
  STAGES,
} from './src/game/stageCatalog';
import { getStageSolution, getStageSolutionGuide } from './src/game/stageSolutions';
import {
  buildShareText,
  encodeL1SummaryCode,
  VerifiedChallenge,
  VerifiedL2Challenge,
  verifyChallengeCode,
} from './src/game/shareCode';
import { shareOrCopyResult } from './src/lib/shareCardCanvas';
import {
  isStageMainlineUnlocked,
  loadStageStorage,
  StageStorageData,
} from './src/lib/stageStorage';
import { loadRunicSave } from './src/lib/saveState';

type AppView = 'home' | 'endless' | 'stage';

const App: React.FC = () => {
  const { t } = useTranslation();
  const [view, setView] = useState<AppView>('home');
  const [showSplash, setShowSplash] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem('runic.soundEnabled') !== 'false';
    } catch {
      return true;
    }
  });
  const { playSound, initAudio } = useSound(soundEnabled);

  // 關卡進度與戰帖彈窗狀態
  const [stageStorage, setStageStorage] = useState<StageStorageData>(() => loadStageStorage());
  const [pendingChallenge, setPendingChallenge] = useState<VerifiedChallenge | null>(null);
  const [replayReturnView, setReplayReturnView] = useState<'home' | 'stage'>('stage');
  const [replayMode, setReplayMode] = useState<'rival' | 'solution'>('rival');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToastMessage(null);
    }, 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    },
    [],
  );

  // 資源載入狀態（R-01：嚴格區分 loaded 與 failed，全數 25 張 loaded 才是 assetsReady）
  const [assetProgress, setAssetProgress] = useState<AssetProgress>({
    loaded: 0,
    failed: 0,
    total: 25,
    failedUrls: [],
  });

  const assetsReady = assetProgress.loaded === assetProgress.total && assetProgress.total === 25;

  const handlePreloadProgress = useCallback(
    (loaded: number, total: number, failed: number, failedUrls: string[]) => {
      setAssetProgress({ loaded, total, failed, failedUrls });
    },
    [],
  );

  useEffect(() => {
    const cancel = preloadRuneImages(handlePreloadProgress);
    return () => cancel();
  }, [handlePreloadProgress]);

  const handleRetryAssets = useCallback(() => {
    retryPreloadRuneImages(handlePreloadProgress);
  }, [handlePreloadProgress]);

  useEffect(() => {
    try {
      localStorage.setItem('runic.soundEnabled', String(soundEnabled));
    } catch {}
  }, [soundEnabled]);

  useEffect(() => {
    window.addEventListener('pointerdown', initAudio);
    window.addEventListener('touchstart', initAudio);
    window.addEventListener('keydown', initAudio);
    return () => {
      window.removeEventListener('pointerdown', initAudio);
      window.removeEventListener('touchstart', initAudio);
      window.removeEventListener('keydown', initAudio);
    };
  }, [initAudio]);

  // 啟動時解析 URL `?c=...` 戰績碼，合法則自動彈出挑戰預覽並清除 query 避免重複觸發
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const rawCode = url.searchParams.get('c');
      if (!rawCode) return;

      const verified = verifyChallengeCode(rawCode);
      if (verified.ok) {
        setPendingChallenge(verified.challenge);
      } else if ('errorCode' in verified) {
        const errText = t(`challenge.errors.${verified.errorCode}`, {
          version: verified.rulesVersion ?? '?',
          move: (verified.failedMoveIndex ?? 0) + 1,
          defaultValue: t('challenge.errors.unknown', { defaultValue: '戰帖碼解析失敗，請確認內容後再試。' }),
        });
        showToast(errText);
      }

      url.searchParams.delete('c');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    } catch {
      // 忽略異常 URL
    }
  }, [showToast, t]);

  // 無盡模式邏輯（完全保留原有 runic.saveState.v1 與行為）
  const {
    grid,
    swapSignal,
    swappingPair,
    score,
    moves,
    isProcessing,
    runeStats,
    collection,
    handleInteraction,
    handleDiscard,
    reshuffleBoard,
    resetGame,
  } = useGameLogic(playSound);

  // 關卡模式邏輯（獨立 runic.stages.v1 與確定性引擎）
  const stageLogic = useStageGameLogic({
    playSound,
    onStorageChange: setStageStorage,
  });

  const [showHelp, setShowHelp] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showCollection, setShowCollection] = useState(false);
  const [showAnnouncement, setShowAnnouncement] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const isStageResultOpen = view === 'stage' && stageLogic.outcome !== null && !stageLogic.isReplaying;
  const isModalOverlayOpen =
    showAnnouncement ||
    showHelp ||
    showStats ||
    showCollection ||
    Boolean(pendingChallenge) ||
    isStageResultOpen;

  const { isLandscape, isMobileDevice } = useViewport();
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);
  const {
    isFullscreen,
    exitFullscreen,
    suspendFullscreen,
    restorePreferredFullscreen,
    toggleFullscreen,
  } = useFullscreen({
    isMobileDevice,
    onBeforeEnter: closeMenu,
  });

  const isMobilePortraitFullscreen = !isLandscape && isFullscreen && isMobileDevice;
  const hasEndlessSave = moves > 0 || score > 0 || loadRunicSave() !== null;

  const handleGoHome = useCallback(() => {
    setIsMenuOpen(false);
    if (stageLogic.isReplaying) {
      stageLogic.stopReplay();
    }
    if (isFullscreen) {
      void suspendFullscreen();
    }
    setStageStorage(loadStageStorage());
    setView('home');
  }, [suspendFullscreen, isFullscreen, stageLogic]);

  const handleEnterEndless = useCallback(() => {
    setIsMenuOpen(false);
    setView('endless');
    restorePreferredFullscreen();
  }, [restorePreferredFullscreen]);

  const handleSelectStage = useCallback(
    (stageId: number, resume?: boolean) => {
      setIsMenuOpen(false);
      stageLogic.startStage(stageId, { resume });
      setView('stage');
      restorePreferredFullscreen();
    },
    [restorePreferredFullscreen, stageLogic],
  );

  const handleAcceptChallenge = useCallback(
    (challenge: VerifiedChallenge) => {
      setPendingChallenge(null);
      setIsMenuOpen(false);
      stageLogic.startStage(challenge.stageId, { rival: challenge });
      setView('stage');
      restorePreferredFullscreen();
    },
    [restorePreferredFullscreen, stageLogic],
  );

  const handleWatchChallengeReplay = useCallback(
    (challenge: VerifiedL2Challenge) => {
      setPendingChallenge(null);
      setIsMenuOpen(false);
      setReplayMode('rival');
      setReplayReturnView('home');
      stageLogic.startReplay(challenge.stageId, challenge.actions, challenge);
      setView('stage');
      restorePreferredFullscreen();
    },
    [restorePreferredFullscreen, stageLogic],
  );

  const handleWatchStageSolution = useCallback(
    (stageId: number) => {
      const solution = getStageSolution(stageId);
      if (!solution) return;
      setPendingChallenge(null);
      setIsMenuOpen(false);
      setReplayMode('solution');
      setReplayReturnView('home');
      stageLogic.startReplay(stageId, solution.actions, null);
      setView('stage');
      restorePreferredFullscreen();
    },
    [restorePreferredFullscreen, stageLogic],
  );

  const handleWatchRivalReplayFromResult = useCallback(() => {
    const rival = stageLogic.rivalChallenge;
    if (!rival || rival.mode !== 'L2') return;
    setReplayMode('rival');
    setReplayReturnView('stage');
    stageLogic.startReplay(rival.stageId, rival.actions, rival);
  }, [stageLogic]);

  const handleStopReplay = useCallback(() => {
    stageLogic.stopReplay();
    if (replayReturnView === 'home') {
      setStageStorage(loadStageStorage());
      setView('home');
    } else {
      stageLogic.restartStage();
    }
  }, [replayReturnView, stageLogic]);

  const handleShareStageBest = useCallback(
    async (stageId: number) => {
      const stageDef = getStageById(stageId);
      const record = stageStorage.records[stageId];
      if (!stageDef || !record) return;

      const stageName = t(stageDef.nameKey, { defaultValue: stageDef.defaultName });
      const verified = record.bestReplayCode ? verifyChallengeCode(record.bestReplayCode) : null;
      const verifiedL2 = verified && verified.ok && verified.challenge.mode === 'L2'
        ? verified.challenge
        : null;

      const badgeId = verifiedL2
        ? verifiedL2.badgeId
        : computeBadgeId({
            stars: record.stars,
            maxSingleMoveScore: record.bestSingleMoveScore,
            maxCombo: record.bestCombo,
            bigMergeCount: 0,
            discardsUsed: 1,
          });
      const badgeMeta = BADGE_META[badgeId] ?? BADGE_META.none;
      const badgeLabel = t(badgeMeta.labelKey, { defaultValue: badgeMeta.defaultLabel });
      const shareCode =
        record.bestReplayCode ||
        encodeL1SummaryCode({
          stageId: stageDef.id,
          clearMoves: record.bestMoves,
          clearScore: record.bestScore,
          maxSingleMoveScore: record.bestSingleMoveScore,
          maxCombo: record.bestCombo,
          badgeId,
        });

      const baseUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : undefined;

      const shareText = buildShareText({
        stage: stageDef,
        stageName,
        clearMoves: record.bestMoves,
        clearScore: record.bestScore,
        maxSingleMoveScore: record.bestSingleMoveScore,
        maxCombo: record.bestCombo,
        stars: record.stars,
        badgeId,
        badgeLabel,
        rhythm: verifiedL2?.rhythm,
        shareCode,
        shareUrl: baseUrl,
      });

      const outcome = await shareOrCopyResult({
        shareText,
        title: `Runic ${stageDef.code} ${stageName}`,
        cardData: {
          stage: stageDef,
          stageName,
          clearMoves: record.bestMoves,
          clearScore: record.bestScore,
          totalScore: computeStageTotalScore(stageDef, record.bestMoves, record.bestScore),
          maxSingleMoveScore: record.bestSingleMoveScore,
          maxCombo: record.bestCombo,
          bigMergeCount: verifiedL2?.bigMergeCount,
          stars: record.stars,
          badgeId,
          badgeLabel,
          rhythm: verifiedL2?.rhythm ?? [],
          shareCode,
        },
      });

      if (outcome === 'shared') {
        showToast(t('home.shareShared', { defaultValue: '已開啟分享（含圖卡與戰帖碼）' }));
      } else if (outcome === 'copied_and_downloaded') {
        showToast(t('result.copiedWithCardFeedback', { defaultValue: '已複製戰報並下載戰績圖卡' }));
      } else if (outcome === 'copied') {
        showToast(t('home.shareCopied', { defaultValue: '已複製戰報與戰帖碼' }));
      } else if (outcome === 'downloaded') {
        showToast(t('home.shareDownloaded', { defaultValue: '已下載戰績圖卡' }));
      } else {
        showToast(t('home.shareFailed', { defaultValue: '無法自動分享，請稍後再試' }));
      }
    },
    [showToast, stageStorage.records, t],
  );

  // 無盡模式 ActionButtons Props
  const endlessActionButtonProps = {
    isFullscreen,
    soundEnabled,
    onGoHome: handleGoHome,
    onOpenCollection: () => {
      setShowCollection(true);
      setIsMenuOpen(false);
    },
    onOpenStats: () => {
      setShowStats(true);
      setIsMenuOpen(false);
    },
    onReshuffle: () => {
      reshuffleBoard();
      setIsMenuOpen(false);
    },
    onReset: () => {
      resetGame();
      setIsMenuOpen(false);
    },
    onOpenHelp: () => {
      setShowHelp(true);
      setIsMenuOpen(false);
    },
    onToggleFullscreen: toggleFullscreen,
    onToggleSound: () => setSoundEnabled(value => !value),
  };

  // 關卡模式 ActionButtons Props（隱藏重洗，保留同盤面重開與回首頁）
  const stageActionButtonProps = {
    isFullscreen,
    soundEnabled,
    hideReshuffle: true,
    onGoHome: handleGoHome,
    onOpenCollection: () => {
      setShowCollection(true);
      setIsMenuOpen(false);
    },
    onOpenStats: () => {
      setShowStats(true);
      setIsMenuOpen(false);
    },
    onReset: () => {
      stageLogic.restartStage();
      setIsMenuOpen(false);
    },
    onOpenHelp: () => {
      setShowHelp(true);
      setIsMenuOpen(false);
    },
    onToggleFullscreen: toggleFullscreen,
    onToggleSound: () => setSoundEnabled(value => !value),
  };

  const endlessBoardStageProps = {
    assetsReady,
    assetProgress,
    onRetryAssets: handleRetryAssets,
    grid,
    swapSignal,
    swappingPair,
    isProcessing,
    onInteraction: handleInteraction,
    onDiscard: handleDiscard,
    isFullscreen,
    onSound: playSound,
  };

  const stageBoardStageProps = {
    assetsReady,
    assetProgress,
    onRetryAssets: handleRetryAssets,
    grid: stageLogic.grid,
    swapSignal: stageLogic.swapSignal,
    swappingPair: stageLogic.swappingPair,
    isProcessing: stageLogic.isProcessing,
    onInteraction: stageLogic.handleInteraction,
    onDiscard: stageLogic.handleDiscard,
    isFullscreen,
    onSound: playSound,
    presetGlowIds: stageLogic.presetGlowIds,
    warnHighLevelDiscard: true,
    readOnly: stageLogic.isReplaying || stageLogic.outcome !== null,
  };

  const activeSolutionGuide =
    stageLogic.isReplaying && replayMode === 'solution'
      ? getStageSolutionGuide(stageLogic.stage.id)
      : null;

  const activeSolutionStep =
    activeSolutionGuide && stageLogic.replayStep > 0
      ? activeSolutionGuide.steps[stageLogic.replayStep - 1]
      : activeSolutionGuide?.steps[0];

  const replayActionHint = activeSolutionStep
    ? activeSolutionStep.kind === 'swap' && activeSolutionStep.to
      ? t('replay.solutionSwapHint', {
          step: activeSolutionStep.stepNumber,
          r1: activeSolutionStep.from.row,
          c1: activeSolutionStep.from.col,
          r2: activeSolutionStep.to.row,
          c2: activeSolutionStep.to.col,
          defaultValue: `第 ${activeSolutionStep.stepNumber} 步：交換 (${activeSolutionStep.from.row},${activeSolutionStep.from.col}) ↔ (${activeSolutionStep.to.row},${activeSolutionStep.to.col})`,
        })
      : t('replay.solutionDiscardHint', {
          step: activeSolutionStep.stepNumber,
          r: activeSolutionStep.from.row,
          c: activeSolutionStep.from.col,
          defaultValue: `第 ${activeSolutionStep.stepNumber} 步：銷毀外圍 (${activeSolutionStep.from.row},${activeSolutionStep.from.col})`,
        })
    : undefined;

  const stageHudSharedProps = {
    stage: stageLogic.stage,
    metrics: stageLogic.metrics,
    rivalChallenge: stageLogic.rivalChallenge,
    onGoHome: handleGoHome,
    isReplaying: stageLogic.isReplaying,
    replayMode,
    replayActionHint,
    replayPaused: stageLogic.replayPaused,
    replaySpeed: stageLogic.replaySpeed,
    replayStep: stageLogic.replayStep,
    replayTotalSteps: stageLogic.replayTotalSteps,
    replayFinished: stageLogic.replayFinished,
    onToggleReplayPause: stageLogic.toggleReplayPause,
    onSetReplaySpeed: stageLogic.setReplaySpeed,
    onStopReplay: handleStopReplay,
    onRestartReplay: stageLogic.restartReplay,
  };

  const nextStageId = stageLogic.stage.id + 1;
  const canPlayNextStage =
    nextStageId <= STAGES.length && isStageMainlineUnlocked(nextStageId, stageStorage);

  const renderUnifiedGameMenu = (
    props: typeof endlessActionButtonProps | typeof stageActionButtonProps,
    compact = false,
  ) => (
    <UnifiedMenuDropdown
      inGame={true}
      isFullscreen={props.isFullscreen}
      soundEnabled={props.soundEnabled}
      hideReshuffle={'hideReshuffle' in props ? props.hideReshuffle : false}
      onOpenCollection={props.onOpenCollection}
      onOpenStats={props.onOpenStats}
      onReshuffle={'onReshuffle' in props ? props.onReshuffle : undefined}
      onReset={props.onReset}
      onOpenHelp={props.onOpenHelp}
      onToggleFullscreen={props.onToggleFullscreen}
      onToggleSound={props.onToggleSound}
      playSound={playSound}
      isOpen={isMenuOpen}
      onOpenChange={setIsMenuOpen}
      compact={compact}
    />
  );

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] w-full bg-[#151617] text-[#F4F2EC] flex flex-col items-center justify-center font-sans overflow-hidden select-none"
      style={{
        paddingTop: isFullscreen
          ? 'max(env(safe-area-inset-top, 0px), 6px)'
          : 'max(env(safe-area-inset-top, 0px), 6px)',
        paddingBottom: isFullscreen
          ? 'max(env(safe-area-inset-bottom, 0px), 6px)'
          : 'max(env(safe-area-inset-bottom, 0px), 6px)',
        paddingLeft: isFullscreen
          ? 'max(env(safe-area-inset-left, 0px), 2px)'
          : 'max(env(safe-area-inset-left, 0px), 8px)',
        paddingRight: isFullscreen
          ? 'max(env(safe-area-inset-right, 0px), 2px)'
          : 'max(env(safe-area-inset-right, 0px), 8px)',
      }}
    >
      {/* 開場載入與廣告展示分離管理（R-AD01, R-04, R-05） */}
      {showSplash && (
        <SplashAd
          onFinish={() => setShowSplash(false)}
          loadedCount={assetProgress.loaded}
          totalCount={assetProgress.total}
          failedCount={assetProgress.failed}
          onRetryAssets={handleRetryAssets}
        />
      )}
      <StudioAnnouncementOverlay
        appId="runic"
        blocked={showSplash}
        onVisibilityChange={setShowAnnouncement}
      />

      {view === 'home' ? (
        /* ========== 首頁大廳（無盡優先 + 八關試煉 + 戰帖輸入；僅保留底部廣告位） ========== */
        <div className="h-full w-full flex flex-col items-center justify-between overflow-hidden">
          <div className="flex-1 min-h-0 w-full overflow-hidden">
            <HomeHub
              stageStorage={stageStorage}
              endlessSummary={{ score, moves, hasSave: hasEndlessSave }}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled(value => !value)}
              onOpenCollection={() => setShowCollection(true)}
              onOpenStats={() => setShowStats(true)}
              onOpenHelp={() => setShowHelp(true)}
              onEnterEndless={handleEnterEndless}
              onSelectStage={handleSelectStage}
              onChallengeParsed={challenge => setPendingChallenge(challenge)}
              onShareStageBest={stageId => {
                void handleShareStageBest(stageId);
              }}
              onWatchStageSolution={handleWatchStageSolution}
              playSound={playSound}
            />
          </div>

          {!isLandscape && (
            <div className="w-full max-w-4xl shrink-0 flex flex-col items-center z-20">
              <EdgeAdBanner position="bottom" blocked={showSplash} suspended={isModalOverlayOpen} persistFrame={isMobileDevice} />
            </div>
          )}
        </div>
      ) : view === 'stage' ? (
        /* ========== 關卡試煉模式（支援直式／橫式／全螢幕；僅保留底部廣告位） ========== */
        isLandscape ? (
          isFullscreen ? (
            <div className="relative h-full w-full flex flex-col items-center justify-between overflow-hidden">
              <div className="w-full shrink-0 z-30">
                <StageHud
                  {...stageHudSharedProps}
                  layout="fullscreen"
                  onReset={stageActionButtonProps.onReset}
                  rightSlot={renderUnifiedGameMenu(stageActionButtonProps, true)}
                  onExitFullscreen={() => {
                    playSound('click');
                    void exitFullscreen();
                  }}
                />
              </div>

              <div className="w-full flex-1 min-h-0 flex items-center justify-center relative z-0 isolate">
                <BoardStage {...stageBoardStageProps} isLandscape={true} />
              </div>
            </div>
          ) : (
            <div className="h-full w-full flex flex-row items-center justify-between gap-3 px-3 py-1 overflow-hidden">
              {/* 左側：關卡 HUD */}
              <div className="h-full w-52 sm:w-56 shrink-0 flex flex-col justify-between gap-2 py-1 z-10 select-none overflow-hidden">
                <div className="flex-1 min-h-0 flex flex-col justify-center">
                  <StageHud {...stageHudSharedProps} layout="landscape" />
                </div>
                <div className="text-[10px] text-[#898D8D] leading-relaxed bg-[#1e2022]/70 p-2 rounded-[4px] border border-[#343638] shrink-0">
                  <p>{t('game.hintMatch')}</p>
                  <p className="mt-0.5 text-[#626667]">{t('game.hintVoid')}</p>
                </div>
              </div>

              {/* 中間主棋盤區域 */}
              <div className="flex-1 h-full min-w-0 flex items-center justify-center relative z-0 isolate">
                <BoardStage {...stageBoardStageProps} isLandscape={true} />
              </div>

              {/* 右側按鈕操作區（統一選單項目，關卡模式隱藏重洗） */}
              <div
                className="h-full w-44 shrink-0 flex flex-col justify-center gap-2 py-1 z-10 overflow-y-auto"
              >
                <ActionButtons {...stageActionButtonProps} isMobile={true} playSound={playSound} />
              </div>
            </div>
          )
        ) : (
          /* 直向關卡模式（移除頂端廣告位，僅保留底部廣告位） */
          <div
            className={`w-full h-full ${isFullscreen ? 'max-w-[600px]' : 'max-w-[500px]'} flex flex-col items-center justify-between overflow-hidden`}
          >
            <div className={`w-full shrink-0 flex flex-col gap-1 ${isMobilePortraitFullscreen ? 'pt-0' : 'pt-0.5'} z-30`}>
              {!isFullscreen ? (
                <StageHud
                  {...stageHudSharedProps}
                  layout="portrait"
                  showInlineReplayControls={false}
                  rightSlot={renderUnifiedGameMenu(stageActionButtonProps)}
                />
              ) : (
                <StageHud
                  {...stageHudSharedProps}
                  layout="fullscreen"
                  showInlineReplayControls={false}
                  onReset={stageActionButtonProps.onReset}
                  rightSlot={renderUnifiedGameMenu(stageActionButtonProps, true)}
                  onExitFullscreen={() => {
                    playSound('click');
                    void exitFullscreen();
                  }}
                />
              )}
            </div>

            <div
              className={`w-full flex-1 flex flex-col items-center ${isFullscreen ? 'py-0.5' : 'py-0.5'} relative z-10 min-h-0`}
            >
              <div
                data-layout-spacer=""
                className="flex-[0.35] min-h-0 w-full pointer-events-none"
              />
              <BoardStage {...stageBoardStageProps} isLandscape={false} />
              {stageLogic.isReplaying ? (
                <div className="w-full max-w-[440px] shrink-0 px-1">
                  <StageReplayControls
                    replayPaused={stageLogic.replayPaused}
                    replaySpeed={stageLogic.replaySpeed}
                    replayFinished={stageLogic.replayFinished}
                    onToggleReplayPause={stageLogic.toggleReplayPause}
                    onSetReplaySpeed={stageLogic.setReplaySpeed}
                    onStopReplay={handleStopReplay}
                    onRestartReplay={stageLogic.restartReplay}
                    compact
                  />
                </div>
              ) : (
                <div className={`shrink-0 ${isFullscreen ? 'mt-1' : 'mt-1'} text-center text-[10px] text-[#898D8D] font-medium`}>
                  {t('game.hintMatch')} · {t('game.hintVoid')}
                </div>
              )}
              <div
                data-layout-spacer=""
                className="flex-[0.35] min-h-0 w-full pointer-events-none"
              />
            </div>

            <div className={`w-full shrink-0 flex flex-col items-center z-20 ${isFullscreen ? 'px-1.5' : ''}`}>
              <EdgeAdBanner position="bottom" expanded={isFullscreen} blocked={showSplash} suspended={isModalOverlayOpen} persistFrame={isMobileDevice} />
            </div>
          </div>
        )
      ) : (
        /* ========== 無盡煉金模式（樣式與試煉模式暖灰階完全統一；僅保留底部廣告位） ========== */
        isLandscape ? (
          isFullscreen ? (
            /* ========== 橫向全螢幕模式：完整操作導覽列 + 最大化棋盤 ========== */
            <div className="relative h-full w-full flex flex-col items-center justify-between overflow-hidden">
              <div className="w-full shrink-0 z-30">
                <EndlessHud
                  score={score}
                  moves={moves}
                  layout="fullscreen"
                  onGoHome={handleGoHome}
                  onReset={endlessActionButtonProps.onReset}
                  rightSlot={renderUnifiedGameMenu(endlessActionButtonProps, true)}
                  onExitFullscreen={() => {
                    playSound('click');
                    void exitFullscreen();
                  }}
                />
              </div>

              <div className="w-full flex-1 min-h-0 flex items-center justify-center relative z-0 isolate">
                <BoardStage {...endlessBoardStageProps} isLandscape={true} />
              </div>
            </div>
          ) : (
            /* ========== 橫向模式 (Landscape)：左資訊 / 中棋盤 / 右統一操作選單 ========== */
            <div className="h-full w-full flex flex-row items-center justify-between gap-3 px-3 py-1 overflow-hidden">
              {/* 左側：無盡暖灰階 HUD */}
              <div className="h-full w-52 sm:w-56 shrink-0 flex flex-col justify-between gap-2 py-1 z-10 select-none overflow-hidden">
                <div className="flex-1 min-h-0 flex flex-col justify-center">
                  <EndlessHud
                    score={score}
                    moves={moves}
                    layout="landscape"
                    onGoHome={handleGoHome}
                  />
                </div>
                <div className="text-[10px] text-[#898D8D] leading-relaxed bg-[#1e2022]/70 p-2 rounded-[4px] border border-[#343638] shrink-0">
                  <p>{t('game.hintMatch')}</p>
                  <p className="mt-0.5 text-[#626667]">{t('game.hintVoid')}</p>
                </div>
              </div>

              {/* 中間主棋盤區域 */}
              <div className="flex-1 h-full min-w-0 flex items-center justify-center relative z-0 isolate">
                <BoardStage {...endlessBoardStageProps} isLandscape={true} />
              </div>

              {/* 右側按鈕操作區 */}
              <div className="h-full w-44 shrink-0 flex flex-col justify-center gap-2 py-1 z-10 overflow-y-auto">
                <ActionButtons {...endlessActionButtonProps} isMobile={true} playSound={playSound} />
              </div>
            </div>
          )
        ) : (
          /* ========== 直向模式 (Portrait)（移除頂端廣告位，僅保留底部廣告位） ========== */
          <div className={`w-full h-full ${isFullscreen ? 'max-w-[600px]' : 'max-w-[500px]'} flex flex-col items-center justify-between overflow-hidden`}>
            {/* 第一區：暖灰階 HUD */}
            <div className={`w-full shrink-0 flex flex-col gap-1.5 ${isMobilePortraitFullscreen ? 'pt-0.5' : 'pt-1'} z-30`}>
              {!isFullscreen ? (
                <EndlessHud
                  score={score}
                  moves={moves}
                  layout="portrait"
                  onGoHome={handleGoHome}
                  rightSlot={renderUnifiedGameMenu(endlessActionButtonProps)}
                />
              ) : (
                <EndlessHud
                  score={score}
                  moves={moves}
                  layout="fullscreen"
                  onGoHome={handleGoHome}
                  onReset={endlessActionButtonProps.onReset}
                  rightSlot={renderUnifiedGameMenu(endlessActionButtonProps, true)}
                  onExitFullscreen={() => {
                    playSound('click');
                    void exitFullscreen();
                  }}
                />
              )}
            </div>

            {/* 第二區：主要遊戲棋盤與操作說明 */}
            <div
              className="w-full flex-1 flex flex-col items-center py-0.5 relative z-10 min-h-0"
            >
              <div
                data-layout-spacer=""
                className="flex-[0.35] min-h-0 w-full pointer-events-none"
              />
              <BoardStage {...endlessBoardStageProps} isLandscape={false} />
              <div className="shrink-0 mt-1 text-center text-[10px] text-[#898D8D] font-medium">
                {t('game.hintMatch')} · {t('game.hintVoid')}
              </div>
              <div
                data-layout-spacer=""
                className="flex-[0.35] min-h-0 w-full pointer-events-none"
              />
            </div>

            {/* 第三區：底部廣告區域 */}
            <div className={`w-full shrink-0 flex flex-col items-center z-20 ${isFullscreen ? 'px-1.5' : ''}`}>
              <EdgeAdBanner position="bottom" expanded={isFullscreen} blocked={showSplash} suspended={isModalOverlayOpen} persistFrame={isMobileDevice} />
            </div>
          </div>
        )
      )}

      {/* 戰帖預覽彈窗 */}
      <ChallengePreviewModal
        challenge={pendingChallenge}
        stageStorage={stageStorage}
        onClose={() => setPendingChallenge(null)}
        onAcceptChallenge={handleAcceptChallenge}
        onWatchReplay={handleWatchChallengeReplay}
      />

      {/* 關卡結算彈窗 */}
      <StageResultModal
        isOpen={view === 'stage' && stageLogic.outcome !== null && !stageLogic.isReplaying}
        outcome={stageLogic.outcome}
        stage={stageLogic.stage}
        metrics={stageLogic.metrics}
        moves={stageLogic.metrics.moves}
        rhythm={stageLogic.rhythm}
        replayCode={stageLogic.replayCode}
        isNewRecord={stageLogic.isNewRecord}
        rivalChallenge={stageLogic.rivalChallenge}
        onRetry={stageLogic.restartStage}
        onNextStage={
          canPlayNextStage
            ? () => {
                stageLogic.startStage(nextStageId);
              }
            : undefined
        }
        onGoHome={handleGoHome}
        onWatchRivalReplay={
          stageLogic.rivalChallenge?.mode === 'L2'
            ? handleWatchRivalReplayFromResult
            : undefined
        }
      />

      {/* 說明彈窗 */}
      <HelpModal isOpen={showHelp} onClose={() => setShowHelp(false)} />

      <AnimatePresence>
        <RuneStatsModal
          isOpen={showStats}
          onClose={() => setShowStats(false)}
          stats={view === 'stage' ? stageLogic.metrics.runeStats : runeStats}
        />
      </AnimatePresence>

      <AnimatePresence>
        <CollectionModal
          isOpen={showCollection}
          onClose={() => setShowCollection(false)}
          collection={collection}
        />
      </AnimatePresence>

      {/* 簡潔 Toast 通知（外層 flex 置中避免 motion.div transform 覆寫 -translate-x-1/2） */}
      <AnimatePresence>
        {toastMessage && (
          <div className="pointer-events-none fixed bottom-6 inset-x-0 z-[260] flex justify-center px-4">
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="max-w-[90vw] px-4 py-2 rounded-full bg-[#1e2022]/95 border border-[#414345] text-[#F4F2EC] text-xs font-medium shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md text-center"
            >
              {toastMessage}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default App;

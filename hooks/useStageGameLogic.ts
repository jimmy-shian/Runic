import { useCallback, useEffect, useRef, useState } from 'react';
import { GridState, RuneLevel, SoundType, SwapSignal } from '../types';
import {
  clearTransientRuneFlags,
  findMatches,
  incrementRuneMatrix,
} from '../src/game/boardEngine';
import { BoardFeedbackEvent } from '../src/game/scoring';
import {
  evaluateStageGoals,
  getStageById,
  StageDefinition,
  StageMetrics,
  STAGES,
} from '../src/game/stageCatalog';
import {
  applyStageGravity,
  classifyMoveRhythm,
  createStageState,
  encodeStageAction,
  MoveRhythmTier,
  resolveStageWave,
  STAGE_LV5_DISCARD_BONUS,
  StageStepSummary,
  validateStageActionOnGrid,
} from '../src/game/stageEngine';
import {
  encodeL2ReplayCode,
  VerifiedChallenge,
  verifyChallengeCode,
} from '../src/game/shareCode';
import {
  loadStageStorage,
  recordStageClear,
  saveActiveStageRun,
  saveStageStorage,
  StageStorageData,
  StoredRivalChallenge,
} from '../src/lib/stageStorage';

export type StageOutcome = 'cleared' | 'failed' | null;

export interface StartStageOptions {
  resume?: boolean;
  rival?: VerifiedChallenge | null;
}

export interface UseStageGameLogicOptions {
  playSound: (type: SoundType, combo?: number) => void;
  onStorageChange?: (store: StageStorageData) => void;
}

interface InternalRuntime {
  stage: StageDefinition;
  grid: GridState;
  dropRngState: number;
  nextRuneSeq: number;
  metrics: StageMetrics;
  actions: number[];
  rhythm: MoveRhythmTier[];
  viaChallenge: boolean;
  rivalChallenge: VerifiedChallenge | null;
  outcome: StageOutcome;
}

const EMPTY_GLOW_SET: ReadonlySet<number> = new Set<number>();
const PRESET_GLOW_DURATION_MS = 2200;

const toStoredRival = (rival: VerifiedChallenge | null): StoredRivalChallenge | null => {
  if (!rival) return null;
  return {
    code: rival.code,
    stageId: rival.stageId,
    clearMoves: rival.clearMoves,
    clearScore: rival.clearScore,
    maxSingleMoveScore: rival.maxSingleMoveScore,
    maxCombo: rival.maxCombo,
    stars: rival.stars,
    badgeId: rival.badgeId,
    rhythm: rival.mode === 'L2' ? rival.rhythm : undefined,
    actions: rival.mode === 'L2' ? rival.actions : undefined,
  };
};

const restoreRivalFromStorage = (stored: StoredRivalChallenge | null): VerifiedChallenge | null => {
  if (!stored) return null;
  const verified = verifyChallengeCode(stored.code);
  if (verified.ok) return verified.challenge;

  const stage = getStageById(stored.stageId) ?? null;
  return {
    mode: 'L1',
    code: stored.code,
    codeVersion: 1,
    rulesVersion: 1,
    stageId: stored.stageId,
    stage,
    customSeed: null,
    clearMoves: stored.clearMoves,
    clearScore: stored.clearScore,
    totalScore: stored.clearScore,
    maxSingleMoveScore: stored.maxSingleMoveScore,
    maxCombo: stored.maxCombo,
    stars: stored.stars,
    badgeId: stored.badgeId,
  };
};

const createInitialRuntime = (stage: StageDefinition): InternalRuntime => {
  const initial = createStageState(stage);
  return {
    stage,
    grid: initial.grid,
    dropRngState: initial.dropRngState,
    nextRuneSeq: initial.nextRuneSeq,
    metrics: initial.metrics,
    actions: [],
    rhythm: [],
    viaChallenge: false,
    rivalChallenge: null,
    outcome: null,
  };
};

export const useStageGameLogic = ({
  playSound,
  onStorageChange,
}: UseStageGameLogicOptions) => {
  const defaultStage = STAGES[0];
  const initialRuntime = createInitialRuntime(defaultStage);

  const runtimeRef = useRef<InternalRuntime>(initialRuntime);
  const runTokenRef = useRef(0);
  const processingRef = useRef(false);
  const isReplayingRef = useRef(false);
  const replayPausedRef = useRef(false);
  const replaySpeedRef = useRef<1 | 2>(1);
  const replayPauseResolverRef = useRef<(() => void) | null>(null);
  const replayPayloadRef = useRef<{
    stageId: number;
    actions: number[];
    rival: VerifiedChallenge | null;
  } | null>(null);
  const presetGlowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playSoundRef = useRef(playSound);
  playSoundRef.current = playSound;
  const onStorageChangeRef = useRef(onStorageChange);
  onStorageChangeRef.current = onStorageChange;

  const [stage, setStage] = useState<StageDefinition>(initialRuntime.stage);
  const [grid, setGrid] = useState<GridState>(initialRuntime.grid);
  const [metrics, setMetrics] = useState<StageMetrics>(initialRuntime.metrics);
  const [actions, setActions] = useState<number[]>([]);
  const [rhythm, setRhythm] = useState<MoveRhythmTier[]>([]);
  const [outcome, setOutcome] = useState<StageOutcome>(null);
  const [replayCode, setReplayCode] = useState<string | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [rivalChallenge, setRivalChallenge] = useState<VerifiedChallenge | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [swapSignal, setSwapSignal] = useState<SwapSignal | null>(null);
  const [swappingPair, setSwappingPair] = useState<{ cellA: number; cellB: number } | null>(null);
  const [presetGlowIds, setPresetGlowIds] = useState<ReadonlySet<number>>(EMPTY_GLOW_SET);
  const feedbackSeqRef = useRef(0);
  const [feedbackEvent, setFeedbackEvent] = useState<BoardFeedbackEvent | null>(null);

  const emitFeedback = useCallback((payload: Omit<BoardFeedbackEvent, 'id'>) => {
    feedbackSeqRef.current += 1;
    setFeedbackEvent({ id: feedbackSeqRef.current, ...payload });
  }, []);

  // 對手通關重播狀態
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayPaused, setReplayPaused] = useState(false);
  const [replaySpeed, setReplaySpeedState] = useState<1 | 2>(1);
  const [replayStep, setReplayStep] = useState(0);
  const [replayTotalSteps, setReplayTotalSteps] = useState(0);
  const [replayFinished, setReplayFinished] = useState(false);

  const clearPresetGlow = useCallback(() => {
    if (presetGlowTimerRef.current !== null) {
      clearTimeout(presetGlowTimerRef.current);
      presetGlowTimerRef.current = null;
    }
    setPresetGlowIds(EMPTY_GLOW_SET);
  }, []);

  const triggerPresetGlow = useCallback(
    (targetStage: StageDefinition) => {
      clearPresetGlow();
      if (targetStage.presetCells.length === 0) return;
      setPresetGlowIds(new Set(targetStage.presetCells.map(cell => cell.index)));
      presetGlowTimerRef.current = setTimeout(() => {
        presetGlowTimerRef.current = null;
        setPresetGlowIds(EMPTY_GLOW_SET);
      }, PRESET_GLOW_DURATION_MS);
    },
    [clearPresetGlow],
  );

  const releaseReplayPauseWaiter = useCallback(() => {
    const resolver = replayPauseResolverRef.current;
    replayPauseResolverRef.current = null;
    resolver?.();
  }, []);

  const cancelInFlight = useCallback(() => {
    runTokenRef.current += 1;
    processingRef.current = false;
    setIsProcessing(false);
    setSwappingPair(null);
    setFeedbackEvent(null);
    releaseReplayPauseWaiter();
  }, [releaseReplayPauseWaiter]);

  useEffect(
    () => () => {
      runTokenRef.current += 1;
      releaseReplayPauseWaiter();
      if (presetGlowTimerRef.current !== null) {
        clearTimeout(presetGlowTimerRef.current);
      }
    },
    [releaseReplayPauseWaiter],
  );

  const waitMs = (ms: number): Promise<void> =>
    new Promise(resolve => {
      setTimeout(resolve, Math.max(0, Math.round(ms)));
    });

  const waitWhileReplayPaused = useCallback(async (token: number): Promise<boolean> => {
    while (replayPausedRef.current) {
      if (runTokenRef.current !== token) return false;
      await new Promise<void>(resolve => {
        replayPauseResolverRef.current = resolve;
      });
    }
    return runTokenRef.current === token;
  }, []);

  /**
   * 執行單步合法動作動畫與確定性結算（嚴格對齊 `stageEngine.ts` 之 `simulateStageMove`）。
   */
  const executeAnimatedAction = useCallback(
    async (actionId: number, token: number, speedScale: number, isReplayStep: boolean): Promise<boolean> => {
      const current = runtimeRef.current;
      const activeStage = current.stage;
      const check = validateStageActionOnGrid(current.grid, actionId);
      if (!check.valid) return false;

      processingRef.current = true;
      setIsProcessing(true);

      let workingGrid = [...current.grid];
      let stepScore = 0;
      let discardsUsed = current.metrics.discardsUsed;

      // 動作開始即時顯示步數 + 1，提供立即手感回饋
      const inFlightMoves = current.metrics.moves + 1;

      try {
        if (check.action.kind === 'swap') {
          const { from, to } = check.action;
          const runeA = workingGrid[from].rune;
          const runeB = workingGrid[to].rune;
          workingGrid[from] = { ...workingGrid[from], rune: runeB };
          workingGrid[to] = { ...workingGrid[to], rune: runeA };

          playSoundRef.current('move');
          setMetrics(prev => ({ ...prev, moves: inFlightMoves }));
          setGrid(workingGrid);
          setSwappingPair({ cellA: from, cellB: to });
          setSwapSignal(prev => ({
            cellA: from,
            cellB: to,
            valid: true,
            seq: (prev?.seq ?? 0) + 1,
          }));

          await waitMs(200 / speedScale);
          if (runTokenRef.current !== token) return false;
          setSwappingPair(null);
        } else {
          const { index } = check.action;
          const targetRune = workingGrid[index].rune;
          if (targetRune?.level === RuneLevel.Blade) {
            stepScore += STAGE_LV5_DISCARD_BONUS;
            emitFeedback({
              kind: 'discard',
              score: STAGE_LV5_DISCARD_BONUS,
              combo: 0,
              multiCount: 0,
              comboMult100: 100,
              multiMult100: 100,
              isLv5Blast: false,
              lv5ProducedCells: [],
              blastRows: [],
              blastCols: [],
              blastCells: [],
              popups: [
                {
                  cellIndex: index,
                  score: STAGE_LV5_DISCARD_BONUS,
                  isLv5Blast: false,
                  isLv5Produce: false,
                  runeType: targetRune.type,
                },
              ],
            });
          }
          discardsUsed += 1;

          playSoundRef.current('discard');
          setMetrics(prev => ({
            ...prev,
            moves: inFlightMoves,
            score: current.metrics.score + stepScore,
            discardsUsed,
          }));

          const deletingGrid = workingGrid.map((cell, idx) =>
            idx === index ? { ...cell, isDeleted: true } : cell,
          );
          setGrid(deletingGrid);

          await waitMs(350 / speedScale);
          if (runTokenRef.current !== token) return false;

          workingGrid = deletingGrid.map((cell, idx) =>
            idx === index
              ? { ...cell, rune: null, isDeleted: false }
              : { ...cell, isDeleted: false },
          );
          setGrid(workingGrid);
        }

        let dropRngState = current.dropRngState;
        let nextRuneSeq = current.nextRuneSeq;
        let runeStats = current.metrics.runeStats;
        let bigMergeCount = current.metrics.bigMergeCount;
        let totalLv5Blasts = current.metrics.lv5Blasts;

        let combo = 0;
        let maxClusterCount = 0;
        let maxMulti = 0;
        let maxProducedLevel = 0;
        let stepLv5Blasts = 0;

        while (true) {
          const gravity = applyStageGravity(workingGrid, activeStage, dropRngState, nextRuneSeq);
          dropRngState = gravity.dropRngState;
          nextRuneSeq = gravity.nextRuneSeq;

          if (gravity.applied) {
            setGrid(gravity.grid);
            workingGrid = gravity.grid;
            await waitMs(220 / speedScale);
            if (runTokenRef.current !== token) return false;
            workingGrid = clearTransientRuneFlags(workingGrid);
          } else {
            workingGrid = gravity.grid;
          }

          const clusters = findMatches(workingGrid);
          if (clusters.length === 0) {
            break;
          }

          combo += 1;
          if (clusters.length > maxMulti) maxMulti = clusters.length;

          playSoundRef.current('match', combo);
          await waitMs(200 / speedScale);
          if (runTokenRef.current !== token) return false;

          const wave = resolveStageWave(workingGrid, clusters, combo, nextRuneSeq, activeStage.id);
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

          // 即時反映波次得分、連鎖與合成目標進度
          setMetrics({
            score: current.metrics.score + stepScore,
            moves: inFlightMoves,
            maxSingleMoveScore: Math.max(current.metrics.maxSingleMoveScore, stepScore),
            maxCombo: Math.max(current.metrics.maxCombo, combo),
            bigMergeCount,
            discardsUsed,
            lv5Blasts: totalLv5Blasts,
            runeStats,
          });

          emitFeedback({
            kind: 'wave',
            score: wave.waveScore,
            combo,
            multiCount: wave.multiCount,
            comboMult100: wave.comboMult10 * 10,
            multiMult100: wave.multiMult10 * 10,
            isLv5Blast: wave.hasLv5Blast,
            lv5ProducedCells: wave.lv5ProducedCells,
            blastRows: wave.blastRows,
            blastCols: wave.blastCols,
            blastCells: wave.blastCells,
            popups: wave.popups,
          });

          if (wave.waveScore > 0) {
            if (wave.hasLv5Blast) playSoundRef.current('blast', combo);
            else if (wave.lv5ProducedCells.length > 0) playSoundRef.current('lv5Produce', combo);
            else playSoundRef.current(wave.hasHighLevelUpgrade ? 'levelup' : 'merge', combo);
          }

          setGrid(
            workingGrid.map((cell, index) => ({
              ...cell,
              clearFx: !!cell.rune && cell.rune.id !== wave.grid[index].rune?.id,
            })),
          );
          await waitMs(260 / speedScale);
          if (runTokenRef.current !== token) return false;

          setGrid([...wave.grid]);
          workingGrid = wave.grid;
          await waitMs(250 / speedScale);
          if (runTokenRef.current !== token) return false;
        }

        const finalGrid = clearTransientRuneFlags(workingGrid, true);
        if (runTokenRef.current !== token) return false;
        setGrid(finalGrid);

        if (combo >= 2 && stepScore > 0) {
          emitFeedback({
            kind: 'moveSummary',
            score: stepScore,
            combo,
            multiCount: 0,
            comboMult100: 100,
            multiMult100: 100,
            isLv5Blast: false,
            lv5ProducedCells: [],
            blastRows: [],
            blastCols: [],
            blastCells: [],
            popups: [],
          });
        }

        const nextMetrics: StageMetrics = {
          score: current.metrics.score + stepScore,
          moves: inFlightMoves,
          maxSingleMoveScore: Math.max(current.metrics.maxSingleMoveScore, stepScore),
          maxCombo: Math.max(current.metrics.maxCombo, combo),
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
        const nextActions = [...current.actions, actionId];
        const nextRhythm = [...current.rhythm, rhythmTier];
        const evaluation = evaluateStageGoals(activeStage, nextMetrics);

        let nextOutcome: StageOutcome = null;
        if (!isReplayStep) {
          if (evaluation.allMet && nextMetrics.moves <= activeStage.moveLimit) {
            nextOutcome = 'cleared';
          } else if (nextMetrics.moves >= activeStage.moveLimit) {
            nextOutcome = 'failed';
          }
        }

        runtimeRef.current = {
          ...current,
          grid: finalGrid,
          dropRngState,
          nextRuneSeq,
          metrics: nextMetrics,
          actions: nextActions,
          rhythm: nextRhythm,
          outcome: nextOutcome,
        };

        setMetrics(nextMetrics);
        setActions(nextActions);
        setRhythm(nextRhythm);

        if (!isReplayStep) {
          if (nextOutcome === 'cleared') {
            const code = encodeL2ReplayCode(activeStage.id, nextActions);
            const currentStore = loadStageStorage();
            const recorded = recordStageClear(currentStore, {
              stageId: activeStage.id,
              clearMoves: nextMetrics.moves,
              clearScore: nextMetrics.score,
              maxSingleMoveScore: nextMetrics.maxSingleMoveScore,
              maxCombo: nextMetrics.maxCombo,
              replayCode: code,
              viaChallenge: current.viaChallenge,
            });
            saveStageStorage(recorded.store);
            onStorageChangeRef.current?.(recorded.store);
            setReplayCode(code);
            setIsNewRecord(recorded.isNewBest);
            setOutcome('cleared');
          } else if (nextOutcome === 'failed') {
            const clearedStore = saveActiveStageRun(null);
            onStorageChangeRef.current?.(clearedStore);
            setReplayCode(null);
            setIsNewRecord(false);
            setOutcome('failed');
          } else {
            const savedStore = saveActiveStageRun({
              stageId: activeStage.id,
              grid: finalGrid,
              dropRngState,
              nextRuneSeq,
              metrics: nextMetrics,
              actions: nextActions,
              rhythm: nextRhythm,
              viaChallenge: current.viaChallenge,
              rivalChallenge: toStoredRival(current.rivalChallenge),
              savedAt: Date.now(),
            });
            onStorageChangeRef.current?.(savedStore);
          }
        }

        return true;
      } finally {
        if (runTokenRef.current === token) {
          processingRef.current = false;
          setIsProcessing(false);
          setSwappingPair(null);
        }
      }
    },
    [emitFeedback],
  );

  const applyRuntimeToState = useCallback((next: InternalRuntime) => {
    runtimeRef.current = next;
    setStage(next.stage);
    setGrid(next.grid);
    setMetrics(next.metrics);
    setActions(next.actions);
    setRhythm(next.rhythm);
    setOutcome(next.outcome);
    setRivalChallenge(next.rivalChallenge);
    setReplayCode(null);
    setIsNewRecord(false);
    setSwapSignal(null);
    setSwappingPair(null);
    setFeedbackEvent(null);
  }, []);

  const startStage = useCallback(
    (stageId: number, options?: StartStageOptions) => {
      cancelInFlight();
      isReplayingRef.current = false;
      replayPausedRef.current = false;
      setIsReplaying(false);
      setReplayPaused(false);
      setReplayStep(0);
      setReplayTotalSteps(0);
      setReplayFinished(false);

      const targetStage = getStageById(stageId) ?? STAGES[0];
      const storage = loadStageStorage();
      const shouldResume =
        Boolean(options?.resume) &&
        !options?.rival &&
        storage.activeRun !== null &&
        storage.activeRun.stageId === targetStage.id;

      if (shouldResume && storage.activeRun) {
        const active = storage.activeRun;
        const restoredRival = restoreRivalFromStorage(active.rivalChallenge);
        const restored: InternalRuntime = {
          stage: targetStage,
          grid: clearTransientRuneFlags(active.grid, true),
          dropRngState: active.dropRngState,
          nextRuneSeq: active.nextRuneSeq,
          metrics: active.metrics,
          actions: [...active.actions],
          rhythm: [...active.rhythm],
          viaChallenge: active.viaChallenge,
          rivalChallenge: restoredRival,
          outcome: null,
        };
        applyRuntimeToState(restored);
        if (active.actions.length === 0) {
          triggerPresetGlow(targetStage);
        } else {
          clearPresetGlow();
        }
        return;
      }

      const fresh = createInitialRuntime(targetStage);
      fresh.rivalChallenge = options?.rival ?? null;
      fresh.viaChallenge = Boolean(options?.rival);

      if (storage.activeRun?.stageId === targetStage.id) {
        const clearedStore = saveActiveStageRun(null);
        onStorageChangeRef.current?.(clearedStore);
      }

      applyRuntimeToState(fresh);
      triggerPresetGlow(targetStage);
    },
    [applyRuntimeToState, cancelInFlight, clearPresetGlow, triggerPresetGlow],
  );

  const restartStage = useCallback(() => {
    const currentStageId = runtimeRef.current.stage.id;
    const preservedRival = runtimeRef.current.rivalChallenge;
    const preservedViaChallenge = runtimeRef.current.viaChallenge;

    cancelInFlight();
    isReplayingRef.current = false;
    replayPausedRef.current = false;
    setIsReplaying(false);
    setReplayPaused(false);
    setReplayStep(0);
    setReplayTotalSteps(0);
    setReplayFinished(false);

    const targetStage = getStageById(currentStageId) ?? STAGES[0];
    const fresh = createInitialRuntime(targetStage);
    fresh.rivalChallenge = preservedRival;
    fresh.viaChallenge = preservedViaChallenge;

    const storage = loadStageStorage();
    if (storage.activeRun?.stageId === targetStage.id) {
      const clearedStore = saveActiveStageRun(null);
      onStorageChangeRef.current?.(clearedStore);
    }

    playSoundRef.current('click');
    applyRuntimeToState(fresh);
    triggerPresetGlow(targetStage);
  }, [applyRuntimeToState, cancelInFlight, triggerPresetGlow]);

  const handleInteraction = useCallback(
    (fromId: number, toId: number) => {
      if (processingRef.current || isReplayingRef.current || runtimeRef.current.outcome !== null) {
        return;
      }
      const actionId = encodeStageAction({ kind: 'swap', from: fromId, to: toId });
      if (actionId < 0) return;

      const check = validateStageActionOnGrid(runtimeRef.current.grid, actionId);
      if (!check.valid) {
        playSoundRef.current('invalid');
        setSwapSignal(prev => ({
          cellA: fromId,
          cellB: toId,
          valid: false,
          seq: (prev?.seq ?? 0) + 1,
        }));
        return;
      }

      clearPresetGlow();
      const token = runTokenRef.current;
      void executeAnimatedAction(actionId, token, 1, false);
    },
    [clearPresetGlow, executeAnimatedAction],
  );

  const handleDiscard = useCallback(
    (fromId: number) => {
      if (processingRef.current || isReplayingRef.current || runtimeRef.current.outcome !== null) {
        return;
      }
      const actionId = encodeStageAction({ kind: 'discard', index: fromId });
      const check = validateStageActionOnGrid(runtimeRef.current.grid, actionId);
      if (!check.valid) {
        playSoundRef.current('invalid');
        return;
      }

      clearPresetGlow();
      const token = runTokenRef.current;
      void executeAnimatedAction(actionId, token, 1, false);
    },
    [clearPresetGlow, executeAnimatedAction],
  );

  const startReplay = useCallback(
    (stageId: number, replayActions: readonly number[], rival?: VerifiedChallenge | null) => {
      cancelInFlight();
      const token = runTokenRef.current;
      const targetStage = getStageById(stageId) ?? STAGES[0];
      const normalizedActions = [...replayActions];
      const rivalObj = rival ?? null;

      replayPayloadRef.current = {
        stageId: targetStage.id,
        actions: normalizedActions,
        rival: rivalObj,
      };

      const fresh = createInitialRuntime(targetStage);
      fresh.rivalChallenge = rivalObj;
      fresh.viaChallenge = Boolean(rivalObj);
      applyRuntimeToState(fresh);
      triggerPresetGlow(targetStage);

      isReplayingRef.current = true;
      replayPausedRef.current = false;
      setIsReplaying(true);
      setReplayPaused(false);
      setReplayStep(0);
      setReplayTotalSteps(normalizedActions.length);
      setReplayFinished(false);

      void (async () => {
        await waitMs(450 / replaySpeedRef.current);
        if (runTokenRef.current !== token) return;

        for (let i = 0; i < normalizedActions.length; i++) {
          const canContinue = await waitWhileReplayPaused(token);
          if (!canContinue) return;

          clearPresetGlow();
          setReplayStep(i + 1);
          const ok = await executeAnimatedAction(
            normalizedActions[i],
            token,
            replaySpeedRef.current,
            true,
          );
          if (!ok || runTokenRef.current !== token) return;

          if (i < normalizedActions.length - 1) {
            await waitMs(300 / replaySpeedRef.current);
            if (runTokenRef.current !== token) return;
          }
        }

        if (runTokenRef.current === token) {
          setReplayFinished(true);
        }
      })();
    },
    [
      applyRuntimeToState,
      cancelInFlight,
      clearPresetGlow,
      executeAnimatedAction,
      triggerPresetGlow,
      waitWhileReplayPaused,
    ],
  );

  const restartReplay = useCallback(() => {
    const payload = replayPayloadRef.current;
    if (!payload) return;
    startReplay(payload.stageId, payload.actions, payload.rival);
  }, [startReplay]);

  const toggleReplayPause = useCallback(() => {
    if (!isReplayingRef.current) return;
    const nextPaused = !replayPausedRef.current;
    replayPausedRef.current = nextPaused;
    setReplayPaused(nextPaused);
    if (!nextPaused) {
      releaseReplayPauseWaiter();
    }
  }, [releaseReplayPauseWaiter]);

  const setReplaySpeed = useCallback((speed: 1 | 2) => {
    replaySpeedRef.current = speed;
    setReplaySpeedState(speed);
  }, []);

  const stopReplay = useCallback(() => {
    cancelInFlight();
    clearPresetGlow();
    isReplayingRef.current = false;
    replayPausedRef.current = false;
    setIsReplaying(false);
    setReplayPaused(false);
    setReplayStep(0);
    setReplayTotalSteps(0);
    setReplayFinished(false);
  }, [cancelInFlight, clearPresetGlow]);

  return {
    stage,
    grid,
    metrics,
    actions,
    rhythm,
    outcome,
    replayCode,
    isNewRecord,
    rivalChallenge,
    isProcessing,
    swapSignal,
    swappingPair,
    feedbackEvent,
    presetGlowIds,
    isReplaying,
    replayPaused,
    replaySpeed,
    replayStep,
    replayTotalSteps,
    replayFinished,
    startStage,
    restartStage,
    handleInteraction,
    handleDiscard,
    startReplay,
    restartReplay,
    toggleReplayPause,
    setReplaySpeed,
    stopReplay,
  };
};

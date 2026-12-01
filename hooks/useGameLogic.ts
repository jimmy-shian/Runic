import { useState, useCallback, useRef } from 'react';
import { GridState, RuneLevel, SoundType, SwapSignal } from '../types';
import { GRID_SIZE, LV5_BONUS_SCORE } from '../constants';
import { loadRunicSave, RunicSaveState } from '../src/lib/saveState';
import {
  applyGravity,
  clearTransientRuneFlags,
  createInitialGrid,
  createInitialStats,
  findMatches,
  getInnerNeighbors,
  incrementRuneMatrix,
  resolveMatchClusters,
  shuffleGridRunes,
} from '../src/game/boardEngine';
import { useRunicPersistence } from './useRunicPersistence';

export { createInitialGrid, findMatches } from '../src/game/boardEngine';

export const useGameLogic = (playSound: (type: SoundType, combo?: number) => void) => {
  // 本機紀錄還原：完整關閉後重開，自動回到上次的版面、分數、步數與圖鑑／煉金進度。
  // 紀錄只會被 resetGame（遊戲內的「重置」）清除。
  const savedRef = useRef<RunicSaveState | null | undefined>(undefined);
  if (savedRef.current === undefined) {
    savedRef.current = loadRunicSave();
  }
  const saved = savedRef.current;

  const [grid, setGrid] = useState<GridState>(() => saved?.grid ?? createInitialGrid());
  const [score, setScore] = useState(() => saved?.score ?? 0);
  const [moves, setMoves] = useState(() => saved?.moves ?? 0);
  const [isProcessing, setIsProcessing] = useState(false);

  const [runeStats, setRuneStats] = useState(() => saved?.runeStats ?? createInitialStats());
  const [collection, setCollection] = useState(() => saved?.collection ?? createInitialStats());

  // 保留拖曳 API；目前 GameBoard 自行管理拖曳狀態。
  const [draggingFrom, setDraggingFrom] = useState<number | null>(null);

  const processingRef = useRef(false);
  const [swapSignal, setSwapSignal] = useState<SwapSignal | null>(null);
  const [swappingPair, setSwappingPair] = useState<{ cellA: number; cellB: number } | null>(null);

  const { clearPersistence } = useRunicPersistence(
    { grid, score, moves, runeStats, collection },
    isProcessing,
  );

  const resolveBoard = useCallback(async (startGrid: GridState) => {
    processingRef.current = true;
    setIsProcessing(true);

    let activeGrid = [...startGrid];
    let stability = false;
    let combo = 0;
    try {
      const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

      while (!stability) {
        // 1. Gravity Loop (Priority)
        const gravityStep = applyGravity(activeGrid);
        if (gravityStep.spawned.length) {
          const spawnedUpdates = gravityStep.spawned.map(({ type }) => ({
            type,
            level: RuneLevel.Drop,
          }));
          setCollection(prev => incrementRuneMatrix(prev, spawnedUpdates));
        }
        if (gravityStep.applied) {
          setGrid(gravityStep.grid);
          activeGrid = gravityStep.grid;
          await delay(220);
          activeGrid = clearTransientRuneFlags(activeGrid);
        }

        // 2. Match Loop
        const clusters = findMatches(activeGrid);
        if (clusters.length === 0) {
          stability = true;
          break;
        }

        playSound('match', ++combo);
        await delay(200);

        const resolved = resolveMatchClusters(activeGrid, clusters);

        if (resolved.statsUpdates.length > 0) {
          setRuneStats(prev => incrementRuneMatrix(prev, resolved.statsUpdates));
          setCollection(prev => incrementRuneMatrix(prev, resolved.statsUpdates));
        }

        setScore(s => s + resolved.gainedScore);

        // 音效判斷
        if (resolved.gainedScore > 0) {
          if (resolved.hasLv5Blast) playSound('blast');
          else playSound(resolved.hasHighLevelUpgrade ? 'levelup' : 'merge');
        }

        // Keep the old runes mounted until their exit animation completes.
        setGrid(activeGrid.map((cell, index) => ({
          ...cell,
          clearFx: !!cell.rune && cell.rune.id !== resolved.grid[index].rune?.id,
        })));
        await delay(260);
        setGrid([...resolved.grid]);
        activeGrid = resolved.grid;
        await delay(250);
      }

      setGrid(clearTransientRuneFlags(activeGrid, true));
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  }, [playSound]);

  const handleInteraction = useCallback((fromId: number, toId: number) => {
    if (processingRef.current) return;
    const fX = fromId % GRID_SIZE;
    const fY = Math.floor(fromId / GRID_SIZE);
    const tX = toId % GRID_SIZE;
    const tY = Math.floor(toId / GRID_SIZE);
    if (Math.abs(fX - tX) + Math.abs(fY - tY) !== 1) return;
    if (!grid[fromId]?.rune || !grid[toId]?.rune) return;

    const newGrid = grid.map(cell => cell.id === fromId
      ? { ...cell, rune: grid[toId].rune }
      : cell.id === toId ? { ...cell, rune: grid[fromId].rune } : cell);

    processingRef.current = true;
    setIsProcessing(true);
    playSound('move');
    setMoves(prev => prev + 1);
    setGrid(newGrid);
    setSwappingPair({ cellA: fromId, cellB: toId });
    setSwapSignal(previous => ({ cellA: fromId, cellB: toId, valid: true, seq: (previous?.seq ?? 0) + 1 }));

    setTimeout(() => {
      setSwappingPair(null);
      void resolveBoard(newGrid);
    }, 200);
  }, [grid, resolveBoard, playSound]);

  /**
   * handleDiscard 修改：
   * - 確保在丟棄開始時鎖定遊戲 (isProcessing=true)
   * - 確保在丟棄開始時清除 draggingFrom，丟棄結束後依序執行 resolveBoard
   */
  const handleDiscard = useCallback((fromId: number, dropTargetId?: number) => {
    if (processingRef.current) return;
    const rune = grid[fromId].rune;
    if (!rune) return;

    // 不再限制只有角落能丟棄，所有邊界都可以 (UI 層面有控制，Logic 放寬)
    const allowedTargets = getInnerNeighbors(fromId);
    const isAllowedDrop = dropTargetId === undefined || allowedTargets.includes(dropTargetId);

    if (!isAllowedDrop) {
      setDraggingFrom(null);
      return;
    }

    // 鎖定遊戲，避免動畫期間的操作衝突
    processingRef.current = true;
    setIsProcessing(true);

    // 開始丟棄流程
    playSound('discard');
    setMoves(prev => prev + 1);

    if (rune.level === RuneLevel.Blade) {
      setScore(s => s + LV5_BONUS_SCORE);
    }

    const newGrid = [...grid];
    newGrid[fromId] = { ...newGrid[fromId], isDeleted: true };
    setGrid(newGrid);
    setDraggingFrom(null);

    // 延遲真正移除 rune，等待動畫播放完成
    setTimeout(() => {
      const cleaned = newGrid.map((cell, index) => {
        if (index === fromId) return { ...cell, rune: null, isDeleted: false };
        return { ...cell, isDeleted: false };
      });
      setGrid(cleaned);
      // resolveBoard 會接手 isProcessing 狀態，直到消除完畢
      resolveBoard(cleaned);
    }, 350); // 0.35s 與 deletedOverlay transition 對應
  }, [grid, resolveBoard, playSound]);

  // 新增：開始拖曳（呼叫後 UI 可立即把原位隱藏）
  const handleDragStart = useCallback((fromId: number) => {
    setDraggingFrom(fromId);
  }, []);

  // 新增：結束拖曳（不論 drop 成功或取消都呼叫）
  const handleDragEnd = useCallback(() => {
    setDraggingFrom(null);
  }, []);

  const reshuffleBoard = useCallback(() => {
    if (processingRef.current) return;
    processingRef.current = true;
    setIsProcessing(true);
    playSound('move');
    const newGrid = shuffleGridRunes(grid);
    setGrid(newGrid);
    setTimeout(() => resolveBoard(newGrid), 400);
  }, [grid, playSound, resolveBoard]);

  const resetGame = useCallback(() => {
    if (processingRef.current) return;
    playSound('click');
    // 「重置」是本機紀錄唯一的清除途徑：清掉儲存檔，回到全新棋局。
    clearPersistence();
    setSwapSignal(null);
    setSwappingPair(null);
    setScore(0);
    setMoves(0);
    setRuneStats(createInitialStats());
    setCollection(createInitialStats());
    setGrid(createInitialGrid());
  }, [playSound, clearPersistence]);

  return {
    grid,
    swapSignal,
    swappingPair,
    score,
    moves,
    runeStats,
    collection,
    isProcessing,
    handleInteraction,
    handleDiscard,
    reshuffleBoard,
    resetGame,

    // 保留對外 API，供未來接入；目前 UI 使用自己的拖曳狀態。
    draggingFrom,
    handleDragStart,
    handleDragEnd,
  };
};

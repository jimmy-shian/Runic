import { useCallback, useEffect, useRef } from 'react';
import { clearRunicSave, RunicSavePayload, saveRunicSave } from '../src/lib/saveState';

const DEFAULT_SAVE_THROTTLE_MS = 500;

/**
 * 本機紀錄（localStorage）持久化 Hook：
 * - 棋盤穩定（非動畫處理中）時節流寫入，避免把重力／合成中途的暫態存進紀錄。
 * - 離開頁面（pagehide）或切到背景（visibilitychange）時立即補寫，確保完整關閉後重開能回到上次狀態。
 */
export const useRunicPersistence = (
  payload: RunicSavePayload,
  isProcessing: boolean,
  throttleMs = DEFAULT_SAVE_THROTTLE_MS,
) => {
  const pendingSaveRef = useRef<RunicSavePayload | null>(null);
  const { grid, score, moves, runeStats, collection } = payload;

  useEffect(() => {
    if (isProcessing) return;
    const snapshot: RunicSavePayload = { grid, score, moves, runeStats, collection };
    pendingSaveRef.current = snapshot;
    const timer = setTimeout(() => {
      saveRunicSave(snapshot);
      if (pendingSaveRef.current === snapshot) pendingSaveRef.current = null;
    }, throttleMs);
    return () => clearTimeout(timer);
  }, [grid, score, moves, runeStats, collection, isProcessing, throttleMs]);

  useEffect(() => {
    const flushPendingSave = () => {
      if (pendingSaveRef.current) {
        saveRunicSave(pendingSaveRef.current);
        pendingSaveRef.current = null;
      }
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    if (typeof window !== 'undefined') window.addEventListener('pagehide', flushPendingSave);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', flushPendingSave);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const clearPersistence = useCallback(() => {
    clearRunicSave();
    pendingSaveRef.current = null;
  }, []);

  return { clearPersistence };
};

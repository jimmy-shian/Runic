import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdUnitKey,
  hideNativeAdInSlot,
  onNativeAdHidden,
  showNativeAdInSlot,
  syncNativeAdInSlot,
} from '../src/lib/startup-ad';
import {
  AdResetConfig,
  createAdBypassBackdoor,
  resolveAdBypass,
} from '../src/lib/shared/adBypass';

export interface UseNativeAdSlotOptions {
  adUnitKey: AdUnitKey;
  compact?: boolean;
  /** 開場蓋版等期間封鎖：不請求、不搶原生廣告層 */
  blocked?: boolean;
  /** 額外停用條件（例如 Web AdSense 已回報 unfilled） */
  disabled?: boolean;
  /** 選填：同步 ad-reset-config.json 的重置 token */
  resetConfig?: string | AdResetConfig | null;
  /** 初次掛載延遲幾個 animation frame 再量測請求（預設 1） */
  mountFrames?: number;
  /** 選填：等待廣告就緒的最長逾時毫秒數（逾時即設 adSettled=true） */
  settleTimeoutMs?: number;
  /** 原生廣告層被釋放後是否自動重新接手（橫幅用） */
  recoverOnHidden?: boolean;
  /** 是否同時以 ResizeObserver 與 RAF 節流監聽視窗／容器尺寸變化 */
  observeSlotResize?: boolean;
  /** 版面位置或展開狀態改變時重置狀態並重新請求的鍵值 */
  layoutKey?: string;
  /** 原生廣告載入成功回呼（含原生卡片實測高度 dp） */
  onLoaded?: (height?: number) => void;
  /** 原生層明確回報 loaded:false 時回呼（傳入時會標記未填充並釋放原生槽給其他橫幅） */
  onNativeUnfilled?: () => void;
  /** 5 秒 5 點後門觸發時回呼 */
  onBypassTrigger?: () => void;
}

const scheduleFrames = (count: number, callback: () => void): (() => void) => {
  let raf1 = 0;
  let raf2 = 0;
  if (count <= 1) {
    raf1 = requestAnimationFrame(callback);
  } else {
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(callback);
    });
  }
  return () => {
    cancelAnimationFrame(raf1);
    cancelAnimationFrame(raf2);
  };
};

/**
 * 統一管理廣告略過後門（yesolve_ad_bypass / 5 秒 5 點）與 Capacitor 原生廣告槽生命週期。
 * 供 SplashAd 與 EdgeAdBanner 共用，避免重複實作後門狀態機、請求序號防競態與 Resize 同步。
 */
export const useNativeAdSlot = ({
  adUnitKey,
  compact = false,
  blocked = false,
  disabled = false,
  resetConfig,
  mountFrames = 1,
  settleTimeoutMs,
  recoverOnHidden = false,
  observeSlotResize = false,
  layoutKey = '',
  onLoaded,
  onNativeUnfilled,
  onBypassTrigger,
}: UseNativeAdSlotOptions) => {
  // 同步評估 ad-reset-config token 與 yesolve_ad_bypass（確保首次渲染即決定是否略過）
  const isBypassed = typeof window !== 'undefined' && resolveAdBypass(resetConfig);
  const [dismissed, setDismissed] = useState(false);
  const [adSettled, setAdSettled] = useState(false);

  const adSlotRef = useRef<HTMLDivElement | null>(null);
  const nativeUnfilledRef = useRef(false);
  const requestIdRef = useRef(0);

  const onLoadedRef = useRef(onLoaded);
  const onNativeUnfilledRef = useRef(onNativeUnfilled);
  const onBypassTriggerRef = useRef(onBypassTrigger);
  onLoadedRef.current = onLoaded;
  onNativeUnfilledRef.current = onNativeUnfilled;
  onBypassTriggerRef.current = onBypassTrigger;

  const backdoorRef = useRef(
    createAdBypassBackdoor({
      onTrigger: () => {
        setDismissed(true);
        onBypassTriggerRef.current?.();
      },
    }),
  );

  const handleBackdoorClick = useCallback(() => {
    backdoorRef.current.recordClick();
  }, []);

  const isActive = !isBypassed && !dismissed && !blocked && !disabled;

  const requestNative = useCallback(() => {
    const slot = adSlotRef.current;
    if (!slot) {
      setAdSettled(true);
      return;
    }
    const reqId = ++requestIdRef.current;
    void showNativeAdInSlot(slot, adUnitKey, compact).then((result) => {
      if (reqId !== requestIdRef.current) return;
      setAdSettled(true);
      if (result?.loaded && adSlotRef.current === slot) {
        onLoadedRef.current?.(result.height);
        requestAnimationFrame(() => {
          if (reqId === requestIdRef.current && adSlotRef.current === slot) {
            syncNativeAdInSlot(slot);
          }
        });
        return;
      }
      if (result && result.loaded === false && adSlotRef.current === slot && onNativeUnfilledRef.current) {
        nativeUnfilledRef.current = true;
        onNativeUnfilledRef.current();
        // 釋放原生層佔用，讓其餘可見橫幅接手（它們同樣放不下時也會自行回收）
        hideNativeAdInSlot(slot);
      }
    });
  }, [adUnitKey, compact]);

  // 版面位置或展開狀態改變時重置原生未填充旗標
  useEffect(() => {
    if (isBypassed || dismissed || blocked) return;
    nativeUnfilledRef.current = false;
  }, [isBypassed, dismissed, blocked, layoutKey]);

  // 原生廣告層釋放後自動重新接手（例如 SplashAd 關閉後由可見橫幅接手）
  useEffect(() => {
    if (!recoverOnHidden) return;
    let cancelRecover: (() => void) | null = null;
    const recover = () => {
      if (!isActive || nativeUnfilledRef.current) return;
      cancelRecover?.();
      cancelRecover = scheduleFrames(2, () => {
        requestNative();
      });
    };
    const unsubscribe = onNativeAdHidden(recover);
    return () => {
      cancelRecover?.();
      unsubscribe();
    };
  }, [recoverOnHidden, isActive, layoutKey, requestNative]);

  // 掛載請求、視窗／容器尺寸同步與卸載清理
  useEffect(() => {
    if (!isActive) return;
    const mountedSlot = adSlotRef.current;
    let resizeRaf = 0;

    const waitTimer =
      typeof settleTimeoutMs === 'number' && settleTimeoutMs > 0
        ? setTimeout(() => {
            setAdSettled(true);
          }, settleTimeoutMs)
        : null;

    const cancelMountRaf = scheduleFrames(mountFrames, () => {
      requestNative();
    });

    const handleResize = () => {
      if (observeSlotResize) {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(() => {
          syncNativeAdInSlot(adSlotRef.current);
        });
      } else if (adSlotRef.current) {
        syncNativeAdInSlot(adSlotRef.current);
      }
    };

    const slotObserver =
      observeSlotResize && mountedSlot && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncNativeAdInSlot(adSlotRef.current);
          })
        : null;
    if (mountedSlot && slotObserver) {
      slotObserver.observe(mountedSlot);
    }

    window.addEventListener('resize', handleResize);
    return () => {
      requestIdRef.current += 1;
      if (waitTimer !== null) clearTimeout(waitTimer);
      cancelMountRaf();
      cancelAnimationFrame(resizeRaf);
      slotObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      hideNativeAdInSlot(mountedSlot ?? adSlotRef.current);
    };
  }, [isActive, layoutKey, mountFrames, settleTimeoutMs, observeSlotResize, requestNative]);

  return {
    adSlotRef,
    isBypassed,
    dismissed,
    adSettled,
    handleBackdoorClick,
  };
};

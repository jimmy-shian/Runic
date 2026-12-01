import { Capacitor, registerPlugin } from '@capacitor/core';
import adConfig from '../../admob-config.json';

interface NativeAdPlacementResult {
  loaded: boolean;
  /** 原生廣告卡片實測高度（dp），讓 WebView 廣告槽預留同樣高度 */
  height?: number;
}

interface StartupAdPlugin {
  /**
   * 在指定的畫面位置 (css px = dp) 上放置 AdMob 原生進階廣告卡片。
   * 由 plugin 以原生 NativeAdView 渲染，確保曝光與點擊歸因正確。
   */
  showNativeAt(options: {
    adUnitId: string;
    x: number;
    y: number;
    width: number;
    /** 廣告槽高度（dp）：原生端依此決定排版（>=128 水平卡片 / 更矮改用 320x50 Banner） */
    height?: number;
    /** 邊緣橫幅（true）：窄於 240dp 不放原生層；開場（false）維持垂直大卡片 */
    compact?: boolean;
  }): Promise<NativeAdPlacementResult>;
  moveNativeAt(options: { x: number; y: number; visible: boolean; width?: number; height?: number }): Promise<void>;
  hideNative(): Promise<void>;
  setFullscreen(options: { enabled: boolean }): Promise<void>;
}

const StartupAd = registerPlugin<StartupAdPlugin>('StartupAd');

export type AdUnitKey = keyof typeof adConfig.units & string;

/** 原生廣告層同一時間只有一個 view，記錄目前佔用它的廣告槽元素。 */
let activeSlot: HTMLElement | null = null;
/** 單調遞增請求序號：同一 slot 被新請求覆蓋時，舊請求即使回傳 loaded:false 也必須視為過期（null）。 */
let requestSeq = 0;

/** 原生廣告層被釋放時廣播的事件，讓其餘可見廣告槽重新接手。 */
const NATIVE_AD_HIDDEN = 'startup-ad-hidden';

/**
 * 監聽原生廣告層被釋放，回傳解除監聽函式。
 * 典型情境：開場 SplashAd 蓋住原生層時，位於下層的 slot 先讓位；
 * Splash 收掉的瞬間會派發事件，此處再依目前可見狀態重新請求。
 */
export function onNativeAdHidden(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(NATIVE_AD_HIDDEN, listener);
  return () => window.removeEventListener(NATIVE_AD_HIDDEN, listener);
}

/**
 * 把真實的 AdMob 原生進階廣告放進設計廣告槽的位置，
 * 讓「你設計的廣告畫面」與「Google 的廣告」合為同一層。
 * adUnitKey 對應 admob-config.json 的 units.*（開場用 splash，其餘位置傳自己的 key）。
 */
export function showNativeAdInSlot(
  slot: HTMLElement | null,
  adUnitKey: AdUnitKey = 'splash',
  compact = false
): Promise<NativeAdPlacementResult | null> {
  const adUnitId = adConfig.units[adUnitKey];
  if (!Capacitor.isNativePlatform() || !slot || !adUnitId?.startsWith('ca-app-pub-')) {
    return Promise.resolve(null);
  }

  // 原生層只有一個：其他仍連在畫面上的 slot 不搶走，等對方 hide 派發事件時再接手；
  // 開場 SplashAd 例外，必須優先覆蓋背景預先掛載的橫幅。
  if (activeSlot && activeSlot !== slot && activeSlot.isConnected && adUnitKey !== 'splash') {
    return Promise.resolve(null);
  }

  const rect = slot.getBoundingClientRect();
  if (rect.width < 80 || rect.bottom < 0) return Promise.resolve(null);

  activeSlot = slot;
  const seq = ++requestSeq;
  return StartupAd.showNativeAt({
    adUnitId,
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
    compact,
  })
    .then((result) => (activeSlot === slot && seq === requestSeq ? result : null))
    .catch((error) => {
      console.warn('[AdMob] native ad was skipped:', error);
      // 請求失敗時僅釋放佔用，不派發事件，避免多個 slot 在錯誤情境下互相觸發重試迴圈。
      if (activeSlot === slot && seq === requestSeq) activeSlot = null;
      return null;
    });
}

export function syncNativeAdInSlot(slot: HTMLElement | null): void {
  if (!Capacitor.isNativePlatform() || !slot || activeSlot !== slot) return;
  const rect = slot.getBoundingClientRect();
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 0;
  const visible = rect.width >= 80 && rect.bottom > 0 && rect.top < viewportHeight;
  void StartupAd.moveNativeAt({
    x: rect.left,
    y: rect.top,
    visible,
    width: rect.width,
    height: rect.height,
  }).catch(() => undefined);
}

/** 廣告槽關閉（倒數結束 / 後門略過）時移除原生廣告層，並派發事件讓其餘可見 slot 接手。 */
export function hideNativeAdInSlot(slot?: HTMLElement | null): void {
  if (slot !== undefined && activeSlot && activeSlot !== slot) return;
  activeSlot = null;
  requestSeq += 1;
  if (Capacitor.isNativePlatform()) {
    void StartupAd.hideNative().catch(() => undefined);
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NATIVE_AD_HIDDEN));
}

/** 切換 Android 原生沉浸全螢幕（收合／恢復狀態列與導覽列）。 */
export function setNativeFullscreen(enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  return StartupAd.setFullscreen({ enabled }).catch(() => undefined);
}

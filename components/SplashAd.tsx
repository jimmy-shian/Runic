import adResetConfig from '../ad-reset-config.json';
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { showNativeAdInSlot, hideNativeAdInSlot, syncNativeAdInSlot } from '../src/lib/startup-ad';
import { AdSenseSlot } from './AdSenseSlot';
import { RuneMarqueeShowcase } from './RuneMarqueeShowcase';

interface SplashAdProps {
  onFinish: () => void;
  appName?: string;
  loadedCount: number;
  totalCount: number;
  failedCount: number;
  onRetryAssets: () => void;
}

/** 統一倒數長度（秒） */
const AD_DURATION = 5;
/** 後門略過：5 秒內累計 5 次點擊 */
const BACKDOOR_WINDOW = 5000;
const BACKDOOR_CLICKS = 5;
/** 符合 Google AdMob Native Advanced 標準比例之廣告預留高度（與 NvidiaPatch 一致） */
const SPLASH_AD_MIN_HEIGHT = 240;

/**
 * Runic 開場載入與廣告整合系統（R-01, R-04, R-05, R-AD01）：
 * - 中央主視覺為「極簡五階元素交錯」：固定單排 Lv.1～Lv.5，隨 5 秒倒數每秒點亮一階
 * - 上下方導覽列（系統狀態列 / 手勢列）以 safe-area 明確預留，中央內容不再吃掉其空間
 * - 分離廣告生命週期與資源載入生命週期
 * - 廣告倒數結束且資源就緒後直接進入遊戲
 */
export const SplashAd: React.FC<SplashAdProps> = ({
  onFinish,
  loadedCount,
  totalCount,
  failedCount,
  onRetryAssets,
}) => {
  const { t } = useTranslation();
  if (
    typeof window !== 'undefined' &&
    adResetConfig.token &&
    localStorage.getItem('yesolve_ad_bypass_reset_token') !== adResetConfig.token
  ) {
    localStorage.setItem('yesolve_ad_bypass', 'false');
    localStorage.setItem('yesolve_ad_bypass_reset_token', adResetConfig.token);
  }
  const isBypassed =
    typeof window !== 'undefined' && localStorage.getItem('yesolve_ad_bypass') === 'true';

  const [countdown, setCountdown] = useState(AD_DURATION);
  const [adFinished, setAdFinished] = useState(false);
  const [slotHeight, setSlotHeight] = useState(SPLASH_AD_MIN_HEIGHT);
  const [adSettled, setAdSettled] = useState(false);
  const clickTimestampsRef = useRef<number[]>([]);
  const adSlotRef = useRef<HTMLDivElement | null>(null);

  // 原生廣告掛載：等待初次排版完成後請求並依實測高度對齊
  useEffect(() => {
    if (isBypassed) return;
    let alive = true;
    const mountedSlot = adSlotRef.current;
    const waitTimer = setTimeout(() => {
      if (alive) setAdSettled(true);
    }, 3000);
    const raf = requestAnimationFrame(() => {
      const slot = adSlotRef.current;
      if (!alive || !slot) {
        if (alive) setAdSettled(true);
        return;
      }
      showNativeAdInSlot(slot, 'splash').then((result) => {
        if (!alive) return;
        setAdSettled(true);
        if (result?.loaded && result?.height) {
          setSlotHeight(Math.max(SPLASH_AD_MIN_HEIGHT, result.height));
          requestAnimationFrame(() => {
            if (alive && adSlotRef.current) {
              syncNativeAdInSlot(adSlotRef.current);
            }
          });
        }
      });
    });
    const onResize = () => {
      if (adSlotRef.current) syncNativeAdInSlot(adSlotRef.current);
    };
    window.addEventListener('resize', onResize);
    return () => {
      alive = false;
      clearTimeout(waitTimer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      hideNativeAdInSlot(mountedSlot ?? adSlotRef.current);
    };
  }, [isBypassed]);

  // 倒數計時（等待廣告就緒或最多 3 秒後開始）
  useEffect(() => {
    if (isBypassed) {
      setAdFinished(true);
      return;
    }
    if (!adSettled) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setAdFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isBypassed, adSettled]);

  // 當廣告已完成（且若資源已齊備）自動進入遊戲
  const assetsReady = loadedCount >= totalCount && failedCount === 0;
  useEffect(() => {
    if (adFinished && assetsReady) {
      onFinish();
    }
  }, [adFinished, assetsReady, onFinish]);

  if (isBypassed) return null;

  // 後門略過：5 秒內累計 5 次點擊
  const handleBackdoorClick = () => {
    const now = Date.now();
    clickTimestampsRef.current = clickTimestampsRef.current.filter(
      (t) => now - t <= BACKDOOR_WINDOW
    );
    clickTimestampsRef.current.push(now);

    if (clickTimestampsRef.current.length >= BACKDOOR_CLICKS) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('yesolve_ad_bypass', 'true');
      }
      setAdFinished(true);
      onFinish();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[999999] pointer-events-auto flex flex-col items-center bg-[#040816] px-2 sm:px-4 select-none overflow-y-auto"
      style={{
        // 上下方導覽列區預留：以系統 safe-area 為底再加基本內距，中央內容不得吃掉此區
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 頂部倒數欄（shrink-0：永不被壓縮） */}
      <div className="w-full max-w-[440px] shrink-0 flex items-center justify-end pt-1 pb-2">
        <div
          onClick={handleBackdoorClick}
          className="cursor-default flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 border border-slate-700/80 text-xs font-mono"
        >
          <span className="text-slate-400 text-[10px]">{t('splash.countdown')}</span>
          <span className="text-amber-400 font-bold">{countdown}s</span>
        </div>
      </div>

      {/* 中央主視覺：單排 Lv.1～Lv.5 進化展示（min-h-0 讓中央自適應，不擠壓上下導覽列） */}
      <div className="w-full max-w-[440px] flex-1 min-h-0 flex items-center justify-center py-1">
        <RuneMarqueeShowcase
          loadedCount={loadedCount}
          totalCount={totalCount}
          failedCount={failedCount}
          onRetry={onRetryAssets}
        />
      </div>

      {/* 底部：贊助廣告卡片（乾淨單層邊框，無重複標籤與大黑框；shrink-0：永不被壓縮） */}
      <div className="w-full max-w-[440px] shrink-0 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl overflow-hidden mb-2">
        <div
          onClick={handleBackdoorClick}
          className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800/80 bg-slate-800/30 text-xs cursor-default"
        >
          <span className="font-bold text-slate-300 tracking-wide">
            贊助內容
          </span>
          <span className="text-[10px] text-slate-500 font-mono tracking-wider">
            SPONSORED
          </span>
        </div>
        {/* 預留標準比例原生廣告容器（與 NvidiaPatch 一致 >= 240dp） */}
        <div className="p-1.5 sm:p-2.5">
          <div
            ref={adSlotRef}
            className="w-full rounded-xl bg-slate-950/60"
            style={{ minHeight: `${slotHeight}px` }}
          >
            <AdSenseSlot slotKey="splash" fixed fixedHeight={slotHeight} />
          </div>
        </div>
      </div>

      <div className="shrink-0 font-mono text-[10px] tracking-[0.2em] text-slate-600 pb-1">
        YESOLVE STUDIO
      </div>
    </div>
  );
};

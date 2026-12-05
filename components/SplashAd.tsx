import adResetConfig from '../ad-reset-config.json';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AdSenseSlot } from './AdSenseSlot';
import { RuneMarqueeShowcase } from './RuneMarqueeShowcase';
import { useNativeAdSlot } from '../hooks/useNativeAdSlot';
import { TYPE_CONFIG } from '../constants';
import {
  createSessionShowcaseSteps,
  getElementBackdropUrl,
  ShowcaseStep,
} from '../src/game/showcaseShuffle';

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
/** 符合 Google AdMob Native Advanced 標準比例之廣告預留高度（與 NvidiaPatch 一致） */
const SPLASH_AD_MIN_HEIGHT = 240;

/**
 * Runic 開場載入與廣告整合系統（R-01, R-04, R-05, R-AD01）：
 * - 中央主視覺為「極簡五階元素交錯」：每次開場隨機分配 5 種不重複元素給 Lv.1～Lv.5，每秒點亮一階並同步切換對應元素底圖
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

  const [countdown, setCountdown] = useState(AD_DURATION);
  const [adFinished, setAdFinished] = useState(false);
  const [slotHeight, setSlotHeight] = useState(SPLASH_AD_MIN_HEIGHT);
  const [showcaseSteps] = useState<ShowcaseStep[]>(() => createSessionShowcaseSteps());
  const [activeIndex, setActiveIndex] = useState(0);

  const { adSlotRef, isBypassed, adSettled, handleBackdoorClick } = useNativeAdSlot({
    adUnitKey: 'splash',
    compact: false,
    resetConfig: adResetConfig,
    mountFrames: 1,
    settleTimeoutMs: 3000,
    onLoaded: (height) => {
      if (height) {
        setSlotHeight(Math.max(SPLASH_AD_MIN_HEIGHT, height));
      }
    },
    onBypassTrigger: () => {
      setAdFinished(true);
      onFinish();
    },
  });

  // 每秒依序點亮下一階並同步切換背景元素底圖
  useEffect(() => {
    if (isBypassed) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % showcaseSteps.length);
    }, 1000);
    return () => clearInterval(timer);
  }, [isBypassed, showcaseSteps.length]);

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

  const activeStep = showcaseSteps[activeIndex] ?? showcaseSteps[0];
  const activeColor = TYPE_CONFIG[activeStep.type].solidColor;

  return (
    <div
      className="fixed inset-0 z-[999999] pointer-events-auto flex flex-col items-center bg-[#14110E] px-2 sm:px-4 select-none overflow-y-auto overflow-x-hidden no-scrollbar text-[#F3EAD8]"
      style={{
        // 上下方導覽列區預留：以系統 safe-area 為底再加基本內距，中央內容不得吃掉此區
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 開場背景圖：依目前點亮的元素平滑切換對應底圖，保持低干擾與高對比 */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 flex items-center justify-center">
        {showcaseSteps.map((step, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <img
              key={step.type}
              src={getElementBackdropUrl(step.type)}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute w-full h-full max-w-[460px] object-contain filter blur-[1px] transition-all duration-500 ease-out"
              style={{
                opacity: isCurrent ? 0.2 : 0,
                transform: isCurrent ? 'scale(1.06)' : 'scale(0.98)',
              }}
            />
          );
        })}
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{
            background: `radial-gradient(circle at 50% 34%, ${activeColor}1c 0%, rgba(21, 22, 23, 0) 62%)`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#14110E]/85 via-[#14110E]/40 to-[#14110E]/95" />
      </div>

      {/* 頂部倒數欄（shrink-0：永不被壓縮） */}
      <div className="w-full max-w-[440px] shrink-0 flex items-center justify-end pt-1 pb-2 relative z-10">
        <div
          onClick={handleBackdoorClick}
          className="cursor-default flex items-center gap-2 px-3 py-1 rounded-full bg-[#211B16]/90 border border-[#3D3126] text-xs font-gameNum tracking-wider shadow"
        >
          <span className="text-[#9B8D7A] text-[10px]">{t('splash.countdown')}</span>
          <span className="text-[#F3EAD8] font-bold">{countdown}s</span>
        </div>
      </div>

      {/* 中央主視覺：單排 Lv.1～Lv.5 隨機元素進化展示（min-h-0 讓中央自適應，不擠壓上下導覽列） */}
      <div className="w-full max-w-[440px] flex-1 min-h-0 flex items-center justify-center py-1 relative z-10">
        <RuneMarqueeShowcase
          loadedCount={loadedCount}
          totalCount={totalCount}
          failedCount={failedCount}
          onRetry={onRetryAssets}
          steps={showcaseSteps}
          activeIndex={activeIndex}
        />
      </div>

      {/* 底部：贊助廣告卡片（統一新版深黑極簡風格；shrink-0：永不被壓縮） */}
      <div className="w-full max-w-[440px] shrink-0 rounded-xl bg-[#1B1612] border border-[#3D3126] shadow-xl overflow-hidden mb-2 relative z-10">
        <div
          onClick={handleBackdoorClick}
          className="flex items-center justify-between px-3.5 py-2 border-b border-[#27211B] bg-[#14110E]/80 text-xs cursor-default"
        >
          <span className="font-medium text-[#CBBFA9] tracking-wide">
            贊助內容
          </span>
          <span className="text-[10px] text-[#736654] font-gameNum tracking-wider">
            SPONSORED
          </span>
        </div>
        {/* 預留標準比例原生廣告容器（與 NvidiaPatch 一致 >= 240dp） */}
        <div className="p-1.5 sm:p-2.5">
          <div
            ref={adSlotRef}
            className="w-full rounded-lg bg-[#15110D]"
            style={{ minHeight: `${slotHeight}px` }}
          >
            <AdSenseSlot slotKey="splash" fixed fixedHeight={slotHeight} />
          </div>
        </div>
      </div>

      <div className="shrink-0 font-gameNum text-[10px] tracking-[0.25em] text-[#736654] pb-1 relative z-10">
        YESOLVE STUDIO
      </div>
    </div>
  );
};

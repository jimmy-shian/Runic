import React, { useEffect, useState, useRef } from 'react';
import { AdSenseSlot } from './AdSenseSlot';
import { showNativeAdInSlot, syncNativeAdInSlot, hideNativeAdInSlot, onNativeAdHidden } from '../src/lib/startup-ad';

interface EdgeAdBannerProps {
  position: 'top' | 'bottom' | 'left' | 'right';
  /** 直向全螢幕底部空間較充裕時放大廣告區 */
  expanded?: boolean;
  /** 開場 SplashAd 顯示期間封鎖：不渲染、不請求廣告，也不搶單一原生廣告層（同 StudioAnnouncementOverlay.blocked） */
  blocked?: boolean;
}

/** 後門略過：5 秒內累計 5 次點擊 */
const BACKDOOR_WINDOW = 5000;
const BACKDOOR_CLICKS = 5;

/**
 * 邊緣橫幅（R-AD02）：
 * 手機直向位於棋盤上下邊緣，橫向位於兩側。
 * 若使用者略過或確定無廣告填充，回收佔位空間，不擠壓棋盤。
 */
export const EdgeAdBanner: React.FC<EdgeAdBannerProps> = ({ position, expanded = false, blocked = false }) => {
  const isBypassed = typeof window !== 'undefined' && localStorage.getItem('yesolve_ad_bypass') === 'true';
  const [dismissed, setDismissed] = useState(false);
  // 網頁版 AdSense 回報 unfilled（網站尚未通過審核／無可投廣告）→ 回收整個橫幅空間
  const [adUnfilled, setAdUnfilled] = useState(false);
  const clickTimestampsRef = useRef<number[]>([]);
  const adSlotRef = useRef<HTMLDivElement | null>(null);
  // 原生層明確回報未載入（窄邊欄放不下／無填充）→ 回收空間，避免空白框與溢出到棋盤
  const nativeUnfilledRef = useRef(false);

  const requestNative = () => {
    const slot = adSlotRef.current;
    void showNativeAdInSlot(slot, 'banner', true).then((result) => {
      if (result && result.loaded === false && adSlotRef.current === slot) {
        nativeUnfilledRef.current = true;
        setAdUnfilled(true);
        // 釋放原生層佔用，讓其餘可見橫幅接手（它們同樣放不下時也會自行回收）
        hideNativeAdInSlot(slot);
      }
    });
  };

  // 原生廣告槽接手
  useEffect(() => {
    const recover = () => {
      if (isBypassed || dismissed || blocked || nativeUnfilledRef.current) return;
      requestAnimationFrame(() => {
        requestNative();
      });
    };
    return onNativeAdHidden(recover);
  }, [isBypassed, dismissed, blocked, position, expanded]);

  useEffect(() => {
    if (isBypassed || dismissed || blocked) return;
    nativeUnfilledRef.current = false;
    setAdUnfilled(false);
    const slot = adSlotRef.current;
    const rafId = requestAnimationFrame(() => {
      requestNative();
    });
    const handleResize = () => {
      requestAnimationFrame(() => {
        syncNativeAdInSlot(adSlotRef.current);
      });
    };
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      hideNativeAdInSlot(slot ?? adSlotRef.current);
    };
  }, [isBypassed, dismissed, blocked, position, expanded]);

  if (blocked || isBypassed || dismissed || adUnfilled) return null;

  const isVertical = position === 'left' || position === 'right';
  const bannerSizeClass = isVertical
    ? 'my-1.5 h-24 w-full'
    : expanded
      ? 'my-1 h-[164px] w-full max-w-[460px] mx-auto'
      : 'my-0.5 h-[80px] w-full max-w-[440px] mx-auto';
  const adFixedHeight = isVertical ? 64 : expanded ? 136 : 56;

  // 後門略過
  const handleBackdoorClick = () => {
    const now = Date.now();
    clickTimestampsRef.current = clickTimestampsRef.current.filter((t) => now - t <= BACKDOOR_WINDOW);
    clickTimestampsRef.current.push(now);

    if (clickTimestampsRef.current.length >= BACKDOOR_CLICKS) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('yesolve_ad_bypass', 'true');
      }
      setDismissed(true);
    }
  };

  return (
    <div
      onClick={handleBackdoorClick}
      className={[
        'flex shrink-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/80 select-none cursor-default transition-all duration-300',
        bannerSizeClass,
      ].join(' ')}
    >
      {/* 標頭 */}
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-800/40 px-2 py-0.5">
        <div className="flex items-center gap-1">
          <span className="font-mono text-[9px] font-bold text-amber-400">ᚱ</span>
          <span className="font-mono text-[8px] uppercase tracking-wider text-slate-400">
            贊助內容
          </span>
        </div>
        <span className="font-mono text-[7px] text-slate-600">
          yesolve studio
        </span>
      </div>

      {/* 廣告載體：fixed 格式避免 Google 對 responsive auto <ins> 做容器重排（會把外框撐爆成跑版） */}
      <div
        ref={adSlotRef}
        className="flex min-h-0 flex-1 items-center justify-center bg-slate-950/40 px-1 py-0.5"
      >
        <AdSenseSlot
          key={`${position}-${expanded ? 'expanded' : 'compact'}`}
          slotKey="banner"
          compact={!expanded}
          fixed
          fixedHeight={adFixedHeight}
          onUnfilled={() => setAdUnfilled(true)}
        />
      </div>
    </div>
  );
};

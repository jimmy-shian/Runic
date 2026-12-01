import React, { useEffect, useState } from 'react';
import { AdSenseSlot } from './AdSenseSlot';
import { useNativeAdSlot } from '../hooks/useNativeAdSlot';

interface EdgeAdBannerProps {
  position: 'top' | 'bottom' | 'left' | 'right';
  /** 直向全螢幕底部空間較充裕時放大廣告區 */
  expanded?: boolean;
  /** 開場 SplashAd 顯示期間封鎖：不渲染、不請求廣告，也不搶單一原生廣告層（同 StudioAnnouncementOverlay.blocked） */
  blocked?: boolean;
  /** 上層彈窗（結算／圖卡預覽／說明／圖鑑／手札／戰帖／公告）顯示期間暫停原生廣告疊層，避免原生廣告浮在彈窗與 Toast 之上 */
  suspended?: boolean;
  /** 廣告無填充時保留外框與穩定高度，改顯示低對比靜態品牌佔位（不影響預設回收行為） */
  persistFrame?: boolean;
}

/**
 * 邊緣橫幅（R-AD02）：
 * 手機直向位於棋盤上下邊緣，橫向位於兩側。
 * 若使用者略過或確定無廣告填充，回收佔位空間，不擠壓棋盤。
 */
export const EdgeAdBanner: React.FC<EdgeAdBannerProps> = ({
  position,
  expanded = false,
  blocked = false,
  suspended = false,
  persistFrame = false,
}) => {
  // 網頁版 AdSense 或原生層回報 unfilled → 回收整個橫幅空間（或依 persistFrame 保留佔位框）
  const [adUnfilled, setAdUnfilled] = useState(false);

  const { adSlotRef, isBypassed, dismissed, handleBackdoorClick } = useNativeAdSlot({
    adUnitKey: 'banner',
    compact: true,
    blocked,
    disabled: adUnfilled || suspended,
    mountFrames: 2,
    recoverOnHidden: true,
    observeSlotResize: true,
    layoutKey: `${position}-${expanded ? 'expanded' : 'compact'}`,
    onNativeUnfilled: () => setAdUnfilled(true),
  });

  // 版面位置或全螢幕展開狀態改變時重置未填充旗標，重新嘗試載入
  useEffect(() => {
    if (isBypassed || dismissed || blocked) return;
    setAdUnfilled(false);
  }, [isBypassed, dismissed, blocked, position, expanded]);

  if (blocked || isBypassed || dismissed || (adUnfilled && !persistFrame)) return null;

  const isVertical = position === 'left' || position === 'right';
  // 一般底部橫幅外框 84px（標頭 20px + 內槽 58px >= AdMob 320x50dp 標準並預留字體縮放餘裕）
  // 展開模式外框 176px（標頭 20px + 內槽 148px >= NativeAd 136dp 實測高度）
  const bannerSizeClass = isVertical
    ? 'my-1.5 h-24 w-full'
    : expanded
      ? 'my-1 h-[176px] w-full max-w-[460px] mx-auto'
      : 'my-0.5 h-[84px] w-full max-w-[440px] mx-auto';
  const adFixedHeight = isVertical ? 64 : expanded ? 148 : 58;

  return (
    <div
      onClick={handleBackdoorClick}
      className={[
        'flex shrink-0 flex-col overflow-hidden rounded-[8px] border border-[#343638] bg-[#1a1c1e] select-none cursor-default transition-colors',
        bannerSizeClass,
      ].join(' ')}
    >
      {/* 標頭：固定 20px 高度，防止字體縮放壓縮下方 AdMob 槽高 */}
      <div className="flex h-[20px] shrink-0 items-center justify-between border-b border-[#292B2D] bg-[#151617]/90 px-2.5">
        <div className="flex items-center gap-1.5">
          <span className="font-gameTitle text-[10px] font-bold leading-none text-[#BBBDBA]">ᚱ</span>
          <span className="text-[9px] leading-none tracking-wider text-[#898D8D]">
            贊助內容
          </span>
        </div>
        <span className="font-mono-num text-[8px] leading-none tracking-wider text-[#626667] uppercase">
          yesolve studio
        </span>
      </div>

      {/* 廣告載體：明確鎖定最小高度 >= 58px（展開 >= 148px），fixed 格式避免 Google 對 responsive auto <ins> 做容器重排 */}
      <div
        ref={adSlotRef}
        className="flex min-h-0 flex-1 items-center justify-center bg-[#121314] px-1 py-0.5"
        style={{ minHeight: `${adFixedHeight}px` }}
      >
        {adUnfilled ? (
          <div className="flex h-full w-full items-center justify-center rounded-[5px] border border-[#292B2D] bg-[#18191b] px-2">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.22em] text-[#626667]">
              YESOLVE STUDIO
            </span>
          </div>
        ) : (
          <AdSenseSlot
            key={`${position}-${expanded ? 'expanded' : 'compact'}`}
            slotKey="banner"
            compact={!expanded}
            fixed
            fixedHeight={adFixedHeight}
            onUnfilled={() => setAdUnfilled(true)}
          />
        )}
      </div>
    </div>
  );
};

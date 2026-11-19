import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { requestAdFill, useAdSenseSlot, type AdSlotKey } from '../src/lib/adsense';

interface AdSenseSlotProps {
  slotKey: AdSlotKey;
  /** 緊湊模式（邊緣橫幅等狹窄容器）：單行佔位板。 */
  compact?: boolean;
  /** 固定尺寸模式：不讓 AdSense 自動 responsive 重排（auto+responsive 會被 script 搬走 DOM） */
  fixed?: boolean;
  /** fixed 模式下的高度（px） */
  fixedHeight?: number;
  /** Google 回報 data-ad-status="unfilled"（確定無填充）時通知呼叫端，用於回收佔位空間。 */
  onUnfilled?: () => void;
}

/** fixed 非 fluid 橫幅可接受的最小容器寬度（px）：更窄（橫向邊欄）標準橫幅放不下，直接收合。 */
const MIN_FIXED_WIDTH = 180;

/**
 * - 網頁版且 slot id 已設定、且 AdSense script 載入完成 → 渲染 <ins> 並 push() 填充
 * - fixed 模式：明確寬高 + data-ad-format="fixed"，Google 保守對待尺寸、不進行容器重排
 * - 載入中 → 渲染低對比 Skeleton 骨架
 * - 失敗或無填充 → 不持續佔用大塊空間，平滑收合或微縮
 */
export const AdSenseSlot: React.FC<AdSenseSlotProps> = ({
  slotKey,
  compact = false,
  fixed = false,
  fixedHeight = 100,
  onUnfilled,
}) => {
  const { t } = useTranslation();
  const { client, slot, layout, format, renderable } = useAdSenseSlot(slotKey);
  const [failed, setFailed] = useState(false);
  const [unfilled, setUnfilled] = useState(false);
  const insRef = useRef<HTMLModElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // 固定尺寸（非 fluid）的 <ins> 需明確寬高：首次量到容器寬度後鎖定，之後不再重排（AdSense 一個 <ins> 只能 push 一次）
  const isFluid = format === 'fluid';
  const needsMeasure = fixed && !isFluid;
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const tooNarrow = needsMeasure && measuredWidth !== null && measuredWidth < MIN_FIXED_WIDTH;
  const ready = renderable && (!needsMeasure || (measuredWidth !== null && !tooNarrow));

  useLayoutEffect(() => {
    if (!renderable || !needsMeasure || measuredWidth !== null) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const width = Math.floor(wrap.getBoundingClientRect().width);
      if (width > 0) setMeasuredWidth(width);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(wrap);
    return () => observer?.disconnect();
  }, [renderable, needsMeasure, measuredWidth]);

  // <ins> 動態掛載後進入填充佇列（固定尺寸需等寬度鎖定後才 push，避免 availableWidth=0）
  useEffect(() => {
    if (ready) {
      try {
        requestAdFill();
      } catch (err) {
        setFailed(true);
      }
    }
  }, [ready]);

  // 監看 Google 的 data-ad-status：確定 unfilled 時通知呼叫端回收空間（網站未審核通過／無可投廣告時不留空框）
  useEffect(() => {
    if (!ready) return;
    const el = insRef.current;
    if (!el) return;
    const check = () => {
      if (el.getAttribute('data-ad-status') === 'unfilled') setUnfilled(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(el, { attributes: true, attributeFilter: ['data-ad-status'] });
    return () => observer.disconnect();
  }, [ready, slotKey]);

  // 容器過窄（例如橫向邊欄）放不下標準橫幅：乾淨收合並通知呼叫端回收空間
  useEffect(() => {
    if (tooNarrow && onUnfilled) onUnfilled();
  }, [tooNarrow, onUnfilled]);

  useEffect(() => {
    if (unfilled && onUnfilled) onUnfilled();
  }, [unfilled, onUnfilled]);

  if (failed || unfilled || tooNarrow) return null;

  if (!renderable) {
    if (compact) {
      return (
        <div className="flex items-center gap-2 font-mono text-[9px] text-slate-500">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-700 animate-pulse" />
          <span>{t('ads.preparing')}</span>
        </div>
      );
    }
    return (
      <div className="w-full flex flex-col items-center justify-center gap-2 rounded-xl bg-slate-900/60 p-3 min-h-[90px]">
        <div className="w-3/4 h-2.5 rounded bg-slate-800 animate-pulse" />
        <div className="w-1/2 h-2 rounded bg-slate-800/60 animate-pulse" />
      </div>
    );
  }

  // 文章內廣告（fluid）需要 data-ad-format="fluid" + layout 才會填充；
  // 一般多媒體廣告用響應式 auto（Google 自動配標準尺寸，如 320x50），
  // 避免向非標準尺寸（如 175x48）請求固定格式而永遠 unfilled。
  // fixed 非 fluid：改以量測到的容器寬 x fixedHeight 明確設定 <ins> 尺寸，且不帶 auto / full-width-responsive，
  // 避免 AdSense 在固定高度外框內配出 300x250 之類的素材而被裁切。
  const explicitSize = needsMeasure && measuredWidth !== null;

  const ins = (
    <ins
      ref={insRef}
      className="adsbygoogle"
      style={
        isFluid
          ? { display: 'block', textAlign: 'center', width: '100%', minWidth: 250 }
          : explicitSize
            ? { display: 'inline-block', width: `${measuredWidth}px`, height: `${fixedHeight}px` }
            : { display: 'block', width: '100%', minHeight: 50 }
      }
      data-ad-layout={isFluid ? (layout ?? 'in-article') : undefined}
      data-ad-format={isFluid ? 'fluid' : explicitSize ? undefined : 'auto'}
      data-ad-client={client}
      data-ad-slot={slot}
      data-full-width-responsive={isFluid || explicitSize ? undefined : 'true'}
    />
  );

  if (!fixed) return ins;

  // fluid：區塊排版，高度只設下限（minHeight），不做垂直裁切，讓 Google 依內容撐高。
  if (isFluid) {
    return (
      <div style={{ display: 'block', width: '100%', minWidth: 250, minHeight: fixedHeight }}>
        {ins}
      </div>
    );
  }

  // 固定高度容器：<ins> 已明確設為「量測寬 x fixedHeight」，外框同尺寸，overflow-hidden 僅防禦性鎖住版面。
  // 寬度量測完成前不渲染 <ins>（避免 availableWidth=0）。
  return (
    <div
      ref={wrapRef}
      style={{
        width: '100%',
        height: fixedHeight,
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {ready ? ins : null}
    </div>
  );
};

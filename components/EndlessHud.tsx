import React from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatedScoreValue } from './AnimatedScoreValue';

export interface EndlessHudProps {
  score: number;
  moves: number;
  layout: 'portrait' | 'landscape' | 'fullscreen';
  onGoHome: () => void;
  onReset?: () => void;
  onExitFullscreen?: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * 無盡煉金模式 HUD：
 * 視覺完全對齊 StageHud 暖灰階設計，支援 portrait / fullscreen / landscape 三版面。
 */
export const EndlessHud: React.FC<EndlessHudProps> = ({
  score,
  moves,
  layout,
  onGoHome,
  onReset,
  onExitFullscreen,
  rightSlot,
}) => {
  const { t } = useTranslation();
  const title = t('home.endlessShort', { defaultValue: '無盡煉金' });

  // ========== 1. 全螢幕精簡 HUD (Fullscreen：保留完整操作，含一鍵重開與統一設定選單) ==========
  if (layout === 'fullscreen') {
    return (
      <div className="w-full flex flex-col gap-1 px-2.5 py-1.5 z-30 bg-[#1C1611]/95 backdrop-blur-sm border-b border-[#4D3D2D] select-none text-[#F3EAD8]">
        <div className="w-full flex items-center justify-between gap-2 min-w-0 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="text-[#CBBFA9] hover:text-[#F3EAD8] font-medium py-1 shrink-0 whitespace-nowrap active:scale-95 transition"
            >
              ‹ {t('common.backShort', { defaultValue: '返回' })}
            </button>
            <span className="font-gameSerif text-sm font-semibold text-[#F3EAD8] whitespace-nowrap">
              {title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            {rightSlot}
          </div>
        </div>

        <div className="w-full flex items-center justify-between gap-3 pt-0.5 text-[11px] font-mono-num">
          <span className="text-[#9B8D7A] inline-flex items-baseline gap-1.5 whitespace-nowrap">
            <span>{t('common.moves', { defaultValue: '步數' })}</span>
            <strong className="text-sm text-[#F3EAD8] font-gameNum leading-none">
              {moves}
            </strong>
          </span>
          <span className="text-[#9B8D7A] inline-flex items-baseline gap-1.5 whitespace-nowrap">
            <span>{t('common.score', { defaultValue: '分數' })}</span>
            <strong className="text-sm text-[#F3EAD8] font-gameNum leading-none">
              <AnimatedScoreValue value={score} />
            </strong>
          </span>
        </div>
      </div>
    );
  }

  // ========== 2. 橫向側邊欄 HUD (Landscape) ==========
  if (layout === 'landscape') {
    return (
      <div className="w-full flex flex-col justify-between h-full py-2 px-1 text-[#F3EAD8] select-none">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#3D3126]">
          <button
            type="button"
            onClick={onGoHome}
            className="text-xs text-[#CBBFA9] hover:text-[#F3EAD8] py-1 shrink-0 whitespace-nowrap"
          >
            ‹ {t('common.backShort', { defaultValue: '返回' })}
          </button>
          <span className="font-gameSerif text-sm font-bold text-[#F3EAD8] text-center leading-tight min-w-0">
            {title}
          </span>
          {rightSlot || <span className="w-6 shrink-0" />}
        </div>

        <div className="flex flex-col gap-3 my-auto">
          <div>
            <div className="text-[11px] text-[#9B8D7A]">
              {t('common.moves', { defaultValue: '步數' })}
            </div>
            <div className="text-4xl font-gameNum font-bold text-[#F3EAD8] leading-none mt-0.5 whitespace-nowrap">
              {moves}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#9B8D7A]">
              {t('common.score', { defaultValue: '分數' })}
            </div>
            <div className="text-2xl font-gameNum font-bold text-[#F3EAD8] leading-none mt-1 whitespace-nowrap">
              <AnimatedScoreValue value={score} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ========== 3. 直式頂部 HUD (Portrait) ==========
  return (
    <div className="w-full flex flex-col pt-0.5 pb-1 px-1 select-none text-[#F3EAD8]">
      <div className="w-full flex items-center justify-between gap-2 text-xs pb-1 border-b border-[#332920]">
        <button
          type="button"
          onClick={onGoHome}
          className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide active:scale-95 transition shrink-0 whitespace-nowrap"
        >
          {t('home.backHome', { defaultValue: '回首頁' })}
        </button>

        <h2 className="font-gameSerif text-sm font-bold text-[#F3EAD8] tracking-wide text-center leading-tight min-w-0">
          {title}
        </h2>

        <div className="flex items-center shrink-0">
          {rightSlot || (
            <span className="text-[#CBBFA9] hover:text-[#F3EAD8] py-0.5 tracking-wide cursor-pointer whitespace-nowrap">
              {t('common.menu', { defaultValue: '選單' })}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 pb-1 border-b border-[#332920]">
        <div className="min-w-0 inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-[11px] text-[#9B8D7A] tracking-wide">
            {t('common.moves', { defaultValue: '步數' })}
          </span>
          <span className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] leading-none tracking-tight">
            {moves}
          </span>
        </div>

        <div className="min-w-0 inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-[11px] text-[#9B8D7A] tracking-wide">
            {t('common.score', { defaultValue: '分數' })}
          </span>
          <span className="text-lg sm:text-xl font-gameNum font-bold text-[#F3EAD8] leading-none tracking-tight">
            <AnimatedScoreValue value={score} />
          </span>
        </div>
      </div>
    </div>
  );
};

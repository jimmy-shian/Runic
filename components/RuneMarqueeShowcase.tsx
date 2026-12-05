import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { RuneLevel, RuneType } from '../types';
import { ELEMENT_NAME_KEYS, getRuneImageUrl } from '../runeAssets';
import { TYPE_CONFIG } from '../constants';
import { createSessionShowcaseSteps, ShowcaseStep } from '../src/game/showcaseShuffle';

interface RuneMarqueeShowcaseProps {
  loadedCount: number;
  totalCount: number;
  failedCount: number;
  onRetry: () => void;
  /** 由外部（如 SplashAd）傳入的隨機 Lv1~Lv5 不重複元素序列；未傳時自動隨機生成 */
  steps?: readonly ShowcaseStep[];
  /** 由外部同步的當前點亮索引（0~4），供開場底圖同步切換 */
  activeIndex?: number;
}

/** 每階停留時間（ms）：5 格 × 1000ms = 5 秒，對齊開場倒數 */
const STEP_DURATION_MS = 1000;

interface EvolutionTileProps {
  type: RuneType;
  level: RuneLevel;
  state: 'current' | 'lit' | 'dim';
}

/** 單一階層符文格：當前亮起格發光放大，已點亮格清晰顯示，未點亮格微暗 */
const EvolutionTile: React.FC<EvolutionTileProps> = ({ type, level, state }) => {
  const { t } = useTranslation();
  const solidColor = TYPE_CONFIG[type].solidColor;
  const isCurrent = state === 'current';
  const isLit = state === 'lit';

  return (
    <div
      className={
        `relative aspect-square w-full rounded-lg border overflow-hidden ` +
        `flex items-center justify-center transition-all duration-300 ` +
        (isCurrent
          ? 'scale-105 z-10 bg-[#211B16]'
          : isLit
            ? 'bg-[#1B1612]/90 border-[#433629] opacity-95'
            : 'bg-[#14110E]/75 border-[#27211B] opacity-45')
      }
      style={
        isCurrent
          ? {
              borderColor: solidColor,
              boxShadow: `0 0 16px ${solidColor}70, inset 0 0 10px ${solidColor}33`,
            }
          : undefined
      }
    >
      <img
        src={getRuneImageUrl(type, level)}
        alt={`${t(ELEMENT_NAME_KEYS[type])} Lv.${level}`}
        draggable={false}
        className="w-[82%] h-[82%] object-contain pointer-events-none"
      />
      <span
        className={
          `absolute bottom-0 right-0 px-1 py-0.5 text-[9px] font-gameNum font-bold leading-none rounded-tl-[4px] bg-[#14110E]/90 ` +
          (isCurrent ? 'text-[#F3EAD8]' : isLit ? 'text-[#CBBFA9]' : 'text-[#736654]')
        }
        style={isCurrent ? { color: solidColor } : undefined}
      >
        Lv.{level}
      </span>
    </div>
  );
};

/**
 * 開場封面極簡進化展示：
 * - 標題 + 單排 5 格水平排列（每次隨機分配 5 種不重複元素至 Lv.1～Lv.5）+ 單一載入進度條
 * - 每 1 秒依序點亮一格（1→2→3→4→5），對齊 5 秒倒數
 */
export const RuneMarqueeShowcase: React.FC<RuneMarqueeShowcaseProps> = ({
  loadedCount,
  totalCount,
  failedCount,
  onRetry,
  steps: externalSteps,
  activeIndex: externalActiveIndex,
}) => {
  const { t } = useTranslation();
  const [internalSteps] = useState<ShowcaseStep[]>(() =>
    externalSteps && externalSteps.length === 5
      ? [...externalSteps]
      : createSessionShowcaseSteps(),
  );
  const [internalActiveIndex, setInternalActiveIndex] = useState(0);

  const steps = externalSteps && externalSteps.length === 5 ? externalSteps : internalSteps;
  const isControlled = typeof externalActiveIndex === 'number';
  const activeIndex = isControlled ? externalActiveIndex : internalActiveIndex;

  // 未由外部控制時，每秒依序點亮下一階，5 秒完成一輪
  useEffect(() => {
    if (isControlled) return;
    const timer = setInterval(() => {
      setInternalActiveIndex((prev) => (prev + 1) % steps.length);
    }, STEP_DURATION_MS);
    return () => clearInterval(timer);
  }, [isControlled, steps.length]);

  const ready = loadedCount >= totalCount && failedCount === 0;
  const percent = totalCount > 0 ? Math.round((loadedCount / totalCount) * 100) : 0;
  const activeStep = steps[activeIndex] ?? steps[0];

  return (
    <div className="w-full flex flex-col items-center gap-5 select-none py-2">
      {/* 頂部：品牌標題 */}
      <div className="flex flex-col items-center gap-1.5 shrink-0">
        <h2 className="text-xl sm:text-2xl font-gameTitle font-extrabold tracking-widest text-[#F3EAD8]">
          RUNIC SYNTHESIS
        </h2>
        {activeStep && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#CBBFA9] tracking-wider">
            <span
              className="w-1.5 h-1.5 rounded-full transition-colors duration-300"
              style={{ backgroundColor: TYPE_CONFIG[activeStep.type].solidColor }}
            />
            <span>
              {t(ELEMENT_NAME_KEYS[activeStep.type])} · Lv.{activeStep.level}
            </span>
          </div>
        )}
      </div>

      {/* 中央：單排 5 格水平排列（每次隨機不重複 5 元素對應 Lv.1～Lv.5） */}
      <div className="grid grid-cols-5 gap-2 w-full max-w-[360px] shrink-0">
        {steps.map(({ type, level }, index) => {
          const state =
            index === activeIndex ? 'current' : index < activeIndex ? 'lit' : 'dim';
          return (
            <EvolutionTile
              key={`${type}-${level}`}
              type={type}
              level={level}
              state={state}
            />
          );
        })}
      </div>

      {/* 底部：單一素材載入進度條 */}
      <div className="w-full max-w-[300px] shrink-0">
        <div className="flex justify-between items-center text-[10px] font-gameNum text-[#9B8D7A]">
          <span>{t('showcase.title')}</span>
          <span className={ready ? 'text-[#F3EAD8] font-bold' : 'text-[#CBBFA9] font-bold'}>
            {ready ? t('showcase.ready') : `${loadedCount}/${totalCount} (${percent}%)`}
          </span>
        </div>
        <div className="h-1 mt-1.5 rounded-full bg-[#27211B] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#F3EAD8] transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
        {failedCount > 0 && (
          <button
            onClick={onRetry}
            className="mt-2.5 flex items-center gap-1.5 text-[10px] text-[#F3EAD8] bg-[#211B16] border border-[#594734] rounded-[4px] px-2.5 py-1 mx-auto hover:bg-[#27211B] active:scale-95 transition"
          >
            <RotateCcw className="w-3 h-3" />
            {failedCount} 個素材受阻，點此重試
          </button>
        )}
      </div>
    </div>
  );
};

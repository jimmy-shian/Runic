import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { RuneLevel, RuneType } from '../types';
import { ELEMENT_NAME_KEYS, getRuneImageUrl } from '../runeAssets';
import { TYPE_CONFIG } from '../constants';

interface RuneMarqueeShowcaseProps {
  loadedCount: number;
  totalCount: number;
  failedCount: number;
  onRetry: () => void;
}

/** 每階停留時間（ms）：5 格 × 1000ms = 5 秒，對齊開場倒數 */
const STEP_DURATION_MS = 1000;

/** 固定單排元素交錯序列：水1、火2、木3、土4、雷5 */
const SHOWCASE_STEPS: { type: RuneType; level: RuneLevel }[] = [
  { type: RuneType.Water, level: RuneLevel.Drop },
  { type: RuneType.Fire, level: RuneLevel.Gem },
  { type: RuneType.Wood, level: RuneLevel.Crystal },
  { type: RuneType.Earth, level: RuneLevel.Tome },
  { type: RuneType.Lightning, level: RuneLevel.Blade },
];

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
        `relative aspect-square w-full rounded-xl border overflow-hidden ` +
        `flex items-center justify-center transition-all duration-300 ` +
        (isCurrent
          ? 'scale-105 z-10 bg-slate-900'
          : isLit
            ? 'bg-slate-900/85 border-slate-700/90 opacity-95'
            : 'bg-slate-900/50 border-slate-800/70 opacity-45')
      }
      style={
        isCurrent
          ? {
              borderColor: solidColor,
              boxShadow: `0 0 16px ${solidColor}99, inset 0 0 10px ${solidColor}4D`,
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
          `absolute bottom-0 right-0 px-1 py-0.5 text-[9px] font-mono font-bold leading-none rounded-tl-md bg-slate-950/90 ` +
          (isCurrent ? '' : isLit ? 'text-slate-300' : 'text-slate-500')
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
 * - 標題 + 單排 5 格水平固定排列（Lv.1～Lv.5，五元素交錯）+ 單一載入進度條
 * - 每 1 秒依序點亮一格（1→2→3→4→5），對齊 5 秒倒數
 */
export const RuneMarqueeShowcase: React.FC<RuneMarqueeShowcaseProps> = ({
  loadedCount,
  totalCount,
  failedCount,
  onRetry,
}) => {
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);

  // 每秒依序點亮下一階，5 秒完成一輪
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SHOWCASE_STEPS.length);
    }, STEP_DURATION_MS);
    return () => clearInterval(timer);
  }, []);

  const ready = loadedCount >= totalCount && failedCount === 0;
  const percent = totalCount > 0 ? Math.round((loadedCount / totalCount) * 100) : 0;

  return (
    <div className="w-full flex flex-col items-center gap-5 select-none py-2">
      {/* 頂部：品牌標題 */}
      <h2 className="text-xl sm:text-2xl font-black tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-emerald-300 to-amber-300 shrink-0">
        RUNIC SYNTHESIS
      </h2>

      {/* 中央：單排 5 格水平固定排列（水1、火2、木3、土4、雷5） */}
      <div className="grid grid-cols-5 gap-2 w-full max-w-[360px] shrink-0">
        {SHOWCASE_STEPS.map(({ type, level }, index) => {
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
        <div className="flex justify-between items-center text-[10px] font-mono text-slate-400">
          <span>{t('showcase.title')}</span>
          <span className={ready ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
            {ready ? t('showcase.ready') : `${loadedCount}/${totalCount} (${percent}%)`}
          </span>
        </div>
        <div className="h-1.5 mt-1 rounded-full bg-slate-800 overflow-hidden border border-slate-700/50">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 via-emerald-400 to-amber-400 transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
        {failedCount > 0 && (
          <button
            onClick={onRetry}
            className="mt-2 flex items-center gap-1.5 text-[10px] text-amber-400 bg-amber-950/40 border border-amber-800/60 rounded-lg px-2.5 py-1 mx-auto hover:text-amber-300 active:scale-95 transition"
          >
            <RotateCcw className="w-3 h-3" />
            {failedCount} 個素材受阻，點此重試
          </button>
        )}
      </div>
    </div>
  );
};

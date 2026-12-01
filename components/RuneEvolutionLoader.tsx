import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { RuneLevel, RuneType } from '../types';
import {
  ORDERED_ELEMENTS,
  ELEMENT_NAME_KEYS,
  LEVEL_TITLE_KEYS,
  getRuneImageUrl,
  isRuneAssetLoaded,
} from '../runeAssets';
import { TYPE_CONFIG } from '../constants';
import { RotateCcw } from 'lucide-react';

interface RuneEvolutionLoaderProps {
  loadedCount: number;
  totalCount: number;
  failedCount: number;
  onRetry: () => void;
  onReadyToEnter?: () => void;
  canEnter?: boolean;
}

/**
 * 五元素進化動態載入系統（R-04, R-05）
 * 展現五元素凝聚 → 符文成長 → 終極形態
 */
export const RuneEvolutionLoader: React.FC<RuneEvolutionLoaderProps> = ({
  loadedCount,
  totalCount,
  failedCount,
  onRetry,
}) => {
  const { t } = useTranslation();
  const [elementIndex, setElementIndex] = useState(0);
  const [currentLevel, setCurrentLevel] = useState<RuneLevel>(RuneLevel.Drop);

  const currentType = ORDERED_ELEMENTS[elementIndex];
  const typeConfig = TYPE_CONFIG[currentType];
  const elementName = t(ELEMENT_NAME_KEYS[currentType]);
  const levelTitle = t(LEVEL_TITLE_KEYS[currentLevel]);
  const isUltimate = currentLevel === RuneLevel.Blade;

  // 動態推進進化階段：Lv1 -> Lv2 -> Lv3 -> Lv4 -> Lv5 -> 下一個元素
  useEffect(() => {
    const isLv5 = currentLevel === RuneLevel.Blade;
    const intervalTime = isLv5 ? 1300 : 850; // Lv5 終極形態稍作停留展示

    const timer = setTimeout(() => {
      if (currentLevel < RuneLevel.Blade) {
        setCurrentLevel((prev) => (prev + 1) as RuneLevel);
      } else {
        // 切換下一個元素並重置至 Lv1
        setCurrentLevel(RuneLevel.Drop);
        setElementIndex((prev) => (prev + 1) % ORDERED_ELEMENTS.length);
      }
    }, intervalTime);

    return () => clearTimeout(timer);
  }, [currentLevel, elementIndex]);

  const imageUrl = getRuneImageUrl(currentType, currentLevel);
  const isLoaded = isRuneAssetLoaded(currentType, currentLevel);
  const percent = Math.round((loadedCount / totalCount) * 100);

  return (
    <div className="w-full flex flex-col items-center justify-between py-6 px-4 select-none min-h-[380px] text-[#F4F2EC]">
      {/* 頂部：品牌與當前元素凝聚 */}
      <div className="flex flex-col items-center gap-1">
        <h2 className="text-xl md:text-2xl font-gameTitle font-extrabold tracking-widest text-[#F4F2EC]">
          RUNIC SYNTHESIS
        </h2>
        <div className="flex items-center gap-2 mt-1">
          <span
            className="w-2 h-2 rounded-full animate-pulse"
            style={{ backgroundColor: typeConfig.solidColor }}
          />
          <span className="text-xs font-medium text-[#BBBDBA] tracking-widest">
            正在凝聚{elementName}
          </span>
        </div>
      </div>

      {/* 中央：五元素符文進化主舞台 */}
      <div className="relative flex items-center justify-center my-6 w-56 h-56">
        {/* 背景柔和元素能量光暈 */}
        <motion.div
          animate={{
            scale: isUltimate ? [1, 1.25, 1.1] : [0.9, 1.1, 0.95],
            opacity: isUltimate ? [0.35, 0.55, 0.4] : [0.2, 0.35, 0.25],
          }}
          transition={{ duration: isUltimate ? 1.2 : 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full blur-2xl pointer-events-none"
          style={{ backgroundColor: typeConfig.solidColor }}
        />

        {/* 終極形態環形擴散波（Lv5） */}
        {isUltimate && (
          <motion.div
            initial={{ scale: 0.6, opacity: 0.8 }}
            animate={{ scale: 1.6, opacity: 0 }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full pointer-events-none border"
            style={{ borderColor: typeConfig.solidColor }}
          />
        )}

        {/* 進化切換動畫核心（縮放與淡入淡出） */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${currentType}-${currentLevel}`}
            initial={{ opacity: 0, scale: 0.75, rotate: -6 }}
            animate={{ opacity: 1, scale: isUltimate ? 1.08 : 0.96, rotate: 0 }}
            exit={{ opacity: 0, scale: 1.15, filter: 'brightness(1.8)' }}
            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
            className="relative w-44 h-44 flex items-center justify-center z-10"
          >
            <img
              src={imageUrl}
              alt={`${elementName} Lv.${currentLevel}`}
              draggable={false}
              className="w-full h-full object-contain pointer-events-none filter drop-shadow-[0_8px_20px_rgba(0,0,0,0.8)]"
              style={{
                filter: `drop-shadow(0 0 ${isUltimate ? '18px' : '10px'} ${typeConfig.solidColor})`,
              }}
            />
          </motion.div>
        </AnimatePresence>

        {/* 底部浮動階級標籤 */}
        <div className="absolute -bottom-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1e2022]/95 border border-[#343638] shadow-lg backdrop-blur-md z-20">
          <span
            className="font-gameNum text-xs font-bold"
            style={{ color: typeConfig.solidColor }}
          >
            Lv.{currentLevel}
          </span>
          <span className="w-1 h-1 rounded-full bg-[#626667]" />
          <span className="text-[11px] text-[#BBBDBA] font-medium">
            {levelTitle}
          </span>
        </div>
      </div>

      {/* 底部：真實載入進度與狀態 */}
      <div className="w-full max-w-xs flex flex-col items-center gap-2">
        <div className="w-full flex justify-between items-center text-xs text-[#898D8D] font-gameNum">
          <span>{t('loader.progress')}</span>
          <span className="text-[#F4F2EC] font-bold">{loadedCount} / {totalCount} ({percent}%)</span>
        </div>

        {/* 進度條 */}
        <div className="w-full h-1.5 rounded-full bg-[#292B2D] overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-[#F4F2EC]"
            animate={{ width: `${percent}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>

        {/* 失敗重試提示 */}
        {failedCount > 0 && (
          <div className="flex items-center gap-2 mt-1 text-xs text-[#F4F2EC] bg-[#1e2022] border border-[#414345] rounded-md px-3 py-1.5">
            <span>{failedCount} 個素材載入受阻</span>
            <button
              onClick={onRetry}
              className="flex items-center gap-1 underline font-bold hover:text-white active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重試
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

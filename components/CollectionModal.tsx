import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RuneImage } from './RunePiece';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, X, Sparkles, Award } from 'lucide-react';
import { RuneLevel, RuneType } from '../types';
import { TYPE_CONFIG, SCORE_TABLE, LV5_BONUS_SCORE } from '../constants';
import { RuneMatrixModal } from './RuneMatrixModal';

interface CollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  collection: Record<RuneType, Record<RuneLevel, number>>;
}

const TYPE_KEYS: Record<RuneType, string> = {
  [RuneType.Fire]: 'fire',
  [RuneType.Water]: 'water',
  [RuneType.Wood]: 'wood',
  [RuneType.Earth]: 'earth',
  [RuneType.Lightning]: 'lightning',
};

const LEVEL_KEYS: Record<RuneLevel, string> = {
  [RuneLevel.Drop]: 'drop',
  [RuneLevel.Gem]: 'gem',
  [RuneLevel.Crystal]: 'crystal',
  [RuneLevel.Tome]: 'tome',
  [RuneLevel.Blade]: 'blade',
};

export const CollectionModal: React.FC<CollectionModalProps> = ({ isOpen, onClose, collection }) => {
  const { t } = useTranslation();
  const [previewRune, setPreviewRune] = useState<{ type: RuneType; level: RuneLevel } | null>(null);

  const previewOverlay = (
    /* 符文展開大圖 Lightbox 彈窗 */
    <AnimatePresence>
      {previewRune && (() => {
        const pType = previewRune.type;
        const pLevel = previewRune.level;
        const pTypeConfig = TYPE_CONFIG[pType];
        const count = collection[pType]?.[pLevel] || 0;
        // Lv1（元質精粹）是恆常存在於棋盤的基礎元素：一律以實體色顯示，不視為鎖定
        const isUnlocked = count > 0 || pLevel === RuneLevel.Drop;
        const typeNameZh = t(`collection.types.${TYPE_KEYS[pType]}`);
        const levelNameZh = t(`collection.levels.${LEVEL_KEYS[pLevel]}`);
        const descZh = t(`collection.descs.${LEVEL_KEYS[pLevel]}`);

        return (
          <motion.div
            key="rune-preview-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/85 z-[60] flex items-center justify-center p-4 backdrop-blur-md"
            // 只關閉放大檢視：stopPropagation 避免冒泡到外層圖鑑 overlay 而把整個圖鑑關掉
            onClick={(e) => { e.stopPropagation(); setPreviewRune(null); }}
          >
            <motion.div
              initial={{ scale: 0.92, y: 14 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 14 }}
              transition={{ duration: 0.18 }}
              className="bg-[#151617] border border-[#343638] rounded-xl max-w-md w-full p-5 shadow-2xl relative flex flex-col items-center text-center overflow-hidden text-[#F4F2EC]"
              onClick={e => e.stopPropagation()}
            >
              {/* 頂部微弱光暈背景 */}
              <div
                className="absolute -top-28 w-64 h-64 rounded-full blur-3xl opacity-15 pointer-events-none"
                style={{ backgroundColor: pTypeConfig.solidColor }}
              />

              {/* 關閉按鈕 */}
              <button
                onClick={() => setPreviewRune(null)}
                className="absolute top-3.5 right-3.5 p-1.5 rounded-[5px] bg-[#1e2022] border border-[#343638] text-[#BBBDBA] hover:text-[#F4F2EC] hover:bg-[#292B2D] transition"
                title={t('collection.closeImage')}
              >
                <X className="w-4 h-4" />
              </button>

              {/* 符文特寫大圖（加大：主視覺更醒目） */}
              <div className="relative mt-2 mb-4 w-56 h-56 md:w-64 md:h-64 flex items-center justify-center">
                <div
                  className={`w-48 h-48 md:w-56 md:h-56 rounded-xl flex items-center justify-center p-3 border transition-all ${
                    isUnlocked
                      ? 'border-[#414345] bg-[#1e2022] shadow-lg'
                      : 'border-[#292B2D] bg-[#1a1c1e] grayscale opacity-40'
                  }`}
                >
                  <RuneImage type={pType} level={pLevel} className="w-full h-full object-contain filter drop-shadow-xl" />
                </div>
                {isUnlocked && (
                  <div className="absolute -bottom-2 bg-[#F4F2EC] text-[#151617] text-xs font-gameNum font-bold px-3 py-0.5 rounded-[4px] shadow-md tracking-wider">
                    Lv.{pLevel}
                  </div>
                )}
              </div>

              {/* 符文名稱 */}
              <h3 className="text-xl font-gameSerif font-bold text-[#F4F2EC] mb-1 flex items-center gap-1.5">
                <span>{typeNameZh} · {levelNameZh}</span>
                {pLevel === RuneLevel.Blade && <Sparkles className="w-4 h-4 text-[#BBBDBA]" />}
              </h3>

              {/* 等級與解鎖狀態標籤 */}
              <div className="flex flex-wrap items-center justify-center gap-2 mb-4 mt-1">
                <span className="text-[11px] px-2.5 py-0.5 rounded-[4px] font-medium border border-[#37393B] text-[#BBBDBA] bg-[#1e2022]">
                  {t('collection.typeAttr', { name: typeNameZh })}
                </span>
                {isUnlocked ? (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-[4px] font-medium bg-[#1e2022] text-[#F4F2EC] border border-[#414345] flex items-center gap-1">
                    <Award className="w-3 h-3 text-[#BBBDBA]" /> {pLevel === RuneLevel.Drop ? t('collection.basic') : t('collection.unlocked', { count })}
                  </span>
                ) : (
                  <span className="text-[11px] px-2.5 py-0.5 rounded-[4px] font-medium bg-[#1a1c1e] text-[#626667] border border-[#292B2D]">
                    {t('collection.locked')}
                  </span>
                )}
              </div>

              {/* 描述與效果說明 */}
              <div className="w-full bg-[#1a1c1e] rounded-lg p-3.5 border border-[#343638] text-left text-xs text-[#BBBDBA] leading-relaxed mb-4">
                <p className="mb-2 text-[#F4F2EC]">{descZh}</p>
                <div className="text-[11px] text-[#898D8D] border-t border-[#292B2D] pt-2 flex flex-wrap justify-between gap-2 font-mono-num">
                  <span>{t('collection.scorePerGem', { score: SCORE_TABLE[pLevel] })}</span>
                  {pLevel === RuneLevel.Blade && (
                    <span className="text-[#F4F2EC] font-bold">{t('collection.artifactBonus', { score: LV5_BONUS_SCORE })}</span>
                  )}
                </div>
              </div>

              {/* 關閉按鈕 */}
              <button
                onClick={() => setPreviewRune(null)}
                className="w-full h-10 rounded-[5px] bg-[#F4F2EC] hover:bg-white text-[#151617] font-bold text-sm transition"
              >
                {t('collection.closePreview')}
              </button>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );

  return (
    <RuneMatrixModal
      isOpen={isOpen}
      onClose={onClose}
      title={t('collection.title')}
      titleGradientClassName=""
      icon={<BookOpen className="text-[#BBBDBA] w-5 h-5" />}
      closeTitle={t('common.close')}
      firstColumnHeader={t('collection.element')}
      tableMinWidthClassName="min-w-[320px]"
      levelHeaderCellClassName="p-2.5 md:p-3 text-center whitespace-nowrap min-w-[64px] md:min-w-[84px]"
      dataCellClassName="p-2 md:p-3 text-center whitespace-nowrap align-middle"
      renderLevelHeader={(lvl) => (
        <div className="text-[#BBBDBA] text-xs font-gameNum font-bold">
          Lv.{lvl}
        </div>
      )}
      renderTypeCell={(type) => {
        return (
          /* Sticky Type Label（Lv1 元素：點擊開啟詳細預覽，與 Lv2-Lv5 一致） */
          <div className="flex items-center justify-center">
            <div
              onClick={() => setPreviewRune({ type, level: RuneLevel.Drop })}
              title={t('collection.tapExpand')}
              className="p-1.5 md:p-2 rounded-lg cursor-pointer select-none transition-all duration-200 transform hover:scale-105 active:scale-95 bg-[#1e2022] border border-[#343638] hover:border-[#626667] flex items-center justify-center"
            >
              <span className="block w-7 h-7 md:w-8 md:h-8"><RuneImage type={type} level={RuneLevel.Drop} /></span>
            </div>
          </div>
        );
      }}
      renderDataCell={(type, lvl) => {
        const unlockedCount = collection[type]?.[lvl] || 0;
        const isUnlocked = unlockedCount > 0;
        return (
          <div
            onClick={() => setPreviewRune({ type, level: lvl })}
            className="flex flex-col items-center justify-center relative cursor-pointer group/item select-none"
            title={t('collection.tapExpand')}
          >
            <div
              className={`
                w-11 h-11 md:w-13 md:h-13 rounded-lg flex items-center justify-center border transition-all duration-200 transform group-hover/item:scale-105 active:scale-95
                ${isUnlocked
                  ? 'bg-[#1e2022] border-[#414345] shadow-md hover:border-[#F4F2EC]'
                  : 'bg-[#1a1c1e] border-[#292B2D] grayscale opacity-35 hover:opacity-60'
                }
              `}
            >
              <div className="w-8 h-8 md:w-9 md:h-9 flex items-center justify-center pointer-events-none">
                <RuneImage type={type} level={lvl} />
              </div>
            </div>

            {/* Count Badge */}
            {isUnlocked && (
              <div className="absolute -top-1.5 -right-1.5 bg-[#151617] border border-[#414345] text-[10px] text-[#F4F2EC] px-1.5 py-0.2 rounded-full font-gameNum font-bold shadow-md z-10">
                {unlockedCount}
              </div>
            )}
          </div>
        );
      }}
      footerHint={`* ${t('collection.unlockHint')}`}
      overlay={previewOverlay}
    />
  );
};

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Eye,
  ShieldCheck,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BADGE_META, getStageById } from '../src/game/stageCatalog';
import { VerifiedChallenge, VerifiedL2Challenge } from '../src/game/shareCode';
import { isStageMainlineUnlocked, StageStorageData } from '../src/lib/stageStorage';
import { RhythmBarStrip, StarRating } from './StageResultModal';

export interface ChallengePreviewModalProps {
  challenge: VerifiedChallenge | null;
  stageStorage: StageStorageData;
  onClose: () => void;
  onAcceptChallenge: (challenge: VerifiedChallenge) => void;
  onWatchReplay?: (challenge: VerifiedL2Challenge) => void;
}

export const ChallengePreviewModal: React.FC<ChallengePreviewModalProps> = ({
  challenge,
  stageStorage,
  onClose,
  onAcceptChallenge,
  onWatchReplay,
}) => {
  const { t } = useTranslation();
  const [confirmSpoilerReplay, setConfirmSpoilerReplay] = useState(false);

  useEffect(() => {
    setConfirmSpoilerReplay(false);
  }, [challenge?.code]);

  const stage = challenge ? (challenge.stage ?? getStageById(challenge.stageId) ?? null) : null;
  const stageName = stage
    ? t(stage.nameKey, { defaultValue: stage.defaultName })
    : challenge
      ? `S${challenge.stageId}`
      : '';
  const isUnlockedMainline = stage ? isStageMainlineUnlocked(stage.id, stageStorage) : true;
  const hasClearedStage = challenge ? Boolean(stageStorage.records[challenge.stageId]) : false;
  const badgeMeta = challenge ? (BADGE_META[challenge.badgeId] ?? BADGE_META.none) : BADGE_META.none;
  const badgeLabel = t(badgeMeta.labelKey, { defaultValue: badgeMeta.defaultLabel });

  const handleWatchClick = () => {
    if (!challenge || challenge.mode !== 'L2' || !onWatchReplay) return;
    if (hasClearedStage || confirmSpoilerReplay) {
      onWatchReplay(challenge);
      return;
    }
    setConfirmSpoilerReplay(true);
  };

  return (
    <AnimatePresence>
      {challenge && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.96, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 8, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto no-scrollbar rounded-xl bg-[#151617] border border-[#343638] shadow-2xl p-4 sm:p-5 text-[#F4F2EC]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 頂部標題與關閉鈕 */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#343638]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-[6px] bg-[#1e2022] border border-[#37393B] text-[#F4F2EC] shrink-0">
                  <Swords className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-gameSerif font-bold text-[#F4F2EC] leading-tight">
                    {t('challenge.previewTitle')}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {stage && (
                      <span className="px-1.5 py-0.5 rounded-[3px] bg-[#1e2022] border border-[#37393B] text-[#F4F2EC] font-gameNum text-[11px] font-bold">
                        {stage.code}
                      </span>
                    )}
                    <span className="text-xs font-medium text-[#BBBDBA]">{stageName}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-[5px] bg-[#1e2022] hover:bg-[#292B2D] text-[#BBBDBA] hover:text-[#F4F2EC] border border-[#343638] transition shrink-0"
                title={t('common.close')}
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* L2 真跡驗證徽章與稱號 */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {challenge.mode === 'L2' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#1e2022] border border-[#37393B] text-[#F4F2EC] text-[11px] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#BBBDBA]" />
                  <span>{t('challenge.verifiedL2')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#1e2022] border border-[#37393B] text-[#BBBDBA] text-[11px] font-medium">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#898D8D]" />
                  <span>{t('challenge.verifiedL1')}</span>
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#1e2022] border border-[#37393B] text-[#F4F2EC] text-[11px] font-medium">
                <span>{badgeMeta.emoji}</span>
                <span>{badgeLabel}</span>
              </span>
            </div>

            {/* 跳級挑戰提示（若主線尚未解鎖） */}
            {!isUnlockedMainline && (
              <div className="mt-3 rounded-[6px] bg-[#1e2022] border border-[#414345] px-3 py-2.5 flex items-start gap-2.5 text-[#BBBDBA]">
                <AlertTriangle className="w-4 h-4 text-[#F4F2EC] shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <p className="font-bold text-[#F4F2EC]">{t('challenge.jumpNoticeTitle')}</p>
                  <p className="text-[#898D8D] mt-0.5">{t('challenge.jumpNoticeDesc')}</p>
                </div>
              </div>
            )}

            {/* 對手戰績卡片（4 格皆採 label 在上、數值在下，杜絕垂直折字） */}
            <div className="mt-3.5 rounded-lg bg-[#1a1c1e] border border-[#343638] p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#BBBDBA]">
                  {t('challenge.rivalRecord')}
                </span>
                <StarRating stars={challenge.stars} sizeClassName="w-4 h-4" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[6px] bg-[#151617] border border-[#292B2D] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <div className="text-[11px] text-[#898D8D] font-medium whitespace-nowrap">
                    {t('challenge.rivalMoves')}
                  </div>
                  <div className="text-xl font-gameNum font-bold text-[#F4F2EC] mt-1 whitespace-nowrap">
                    {challenge.clearMoves}
                  </div>
                  {stage && (
                    <div className="text-[10px] text-[#626667] mt-1 leading-snug">
                      {t('result.movesCompare', { par: stage.parMoves, gold: stage.goldMoves })}
                    </div>
                  )}
                </div>

                <div className="rounded-[6px] bg-[#151617] border border-[#292B2D] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <div className="text-[11px] text-[#898D8D] font-medium whitespace-nowrap">
                    {t('challenge.rivalScore')}
                  </div>
                  <div className="text-xl font-gameNum font-bold text-[#F4F2EC] mt-1 whitespace-nowrap">
                    {challenge.clearScore.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#626667] mt-1 leading-snug">
                    {t('challenge.rivalTotalScore')} {challenge.totalScore.toLocaleString()}
                  </div>
                </div>

                <div className="rounded-[6px] bg-[#151617] border border-[#292B2D] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <span className="text-[11px] text-[#898D8D] font-medium whitespace-nowrap">
                    {t('challenge.rivalBurst')}
                  </span>
                  <span className="text-base font-gameNum font-bold text-[#F4F2EC] mt-1 whitespace-nowrap">
                    {challenge.maxSingleMoveScore.toLocaleString()}
                  </span>
                </div>

                <div className="rounded-[6px] bg-[#151617] border border-[#292B2D] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <span className="text-[11px] text-[#898D8D] font-medium whitespace-nowrap">
                    {t('challenge.rivalCombo')}
                  </span>
                  <span className="text-base font-gameNum font-bold text-[#F4F2EC] mt-1 whitespace-nowrap">
                    C{challenge.maxCombo}
                  </span>
                </div>
              </div>
            </div>

            {/* 不暴雷 Wordle 步數節奏色條（L2） */}
            {challenge.mode === 'L2' && challenge.rhythm.length > 0 && (
              <div className="mt-3">
                <RhythmBarStrip
                  rhythm={challenge.rhythm}
                  title={t('challenge.rhythmTitle')}
                  compact={challenge.rhythm.length > 18}
                />
              </div>
            )}

            {/* 戰帖碼完整顯示（自動換行，不截斷不出現 ...） */}
            <div className="mt-3 rounded-[6px] bg-[#0d0e0f] border border-[#343638] px-3 py-2 flex flex-col gap-1 text-[11px]">
              <span className="text-[#898D8D] font-medium">
                {t('challenge.codeLabel')}
              </span>
              <span className="font-mono text-[#F4F2EC] break-all leading-relaxed select-all">
                {challenge.code}
              </span>
            </div>

            {/* 行動按鈕區（對齊主頁暖白主按鈕 + 深黑次按鈕） */}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onAcceptChallenge(challenge)}
                className="w-full h-11 px-4 rounded-[5px] bg-[#F4F2EC] hover:bg-white text-[#151617] font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition"
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span>{t('challenge.accept')}</span>
              </button>

              {challenge.mode === 'L2' && onWatchReplay && (
                <div className="flex flex-col gap-1.5">
                  {confirmSpoilerReplay && !hasClearedStage && (
                    <p className="text-[11px] text-[#BBBDBA] text-center bg-[#1e2022] border border-[#414345] rounded-[5px] px-2.5 py-1.5 leading-relaxed">
                      {t('challenge.watchReplayHintSpoiler')}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleWatchClick}
                    className={`w-full py-2.5 px-4 rounded-[5px] font-medium text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] transition ${
                      confirmSpoilerReplay && !hasClearedStage
                        ? 'bg-[#292B2D] hover:bg-[#37393B] border border-[#F4F2EC]/60 text-[#F4F2EC]'
                        : 'bg-[#1e2022] hover:bg-[#292B2D] border border-[#343638] text-[#BBBDBA] hover:text-[#F4F2EC]'
                    }`}
                  >
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>
                      {confirmSpoilerReplay && !hasClearedStage
                        ? t('challenge.watchReplayConfirm')
                        : t('challenge.watchReplay')}
                    </span>
                  </button>

                  {hasClearedStage && (
                    <p className="text-[10px] text-[#626667] text-center">
                      {t('challenge.watchReplayHintUnlocked')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

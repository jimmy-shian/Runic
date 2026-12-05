import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  Crown,
  Diamond,
  Eye,
  Flame,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BADGE_META, getStageById, StageBadgeId } from '../src/game/stageCatalog';
import { VerifiedChallenge, VerifiedL2Challenge } from '../src/game/shareCode';
import { isStageMainlineUnlocked, StageStorageData } from '../src/lib/stageStorage';
import { StarRating } from './StageResultModal';

const renderBadgeIcon = (badgeId: StageBadgeId) => {
  switch (badgeId) {
    case 'step_master':
      return <Crown className="w-3.5 h-3.5 shrink-0 text-[#E6C272]" />;
    case 'rival_breaker':
      return <Swords className="w-3.5 h-3.5 shrink-0 text-[#E6C272]" />;
    case 'alchemy_burst':
      return <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#B695F8]" />;
    case 'over_300':
      return <Flame className="w-3.5 h-3.5 shrink-0 text-[#E6C272]" />;
    case 'chain_mage':
      return <Zap className="w-3.5 h-3.5 shrink-0 text-[#B695F8]" />;
    case 'multi_expert':
      return <Diamond className="w-3.5 h-3.5 shrink-0 text-[#E6C272]" />;
    case 'zero_discard':
      return <Shield className="w-3.5 h-3.5 shrink-0 text-[#CBBFA9]" />;
    default:
      return <Award className="w-3.5 h-3.5 shrink-0 text-[#CBBFA9]" />;
  }
};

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
            className="w-full max-w-md max-h-[90vh] overflow-y-auto no-scrollbar rounded-xl bg-[#14110E] border border-[#3D3126] shadow-2xl p-4 sm:p-5 text-[#F3EAD8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#3D3126]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[7px] bg-[#211B16] border border-[#D4B475]/35 text-[#EBD5A7] flex items-center justify-center shrink-0">
                  <Swords className="w-[18px] h-[18px]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-gameSerif font-bold text-[#F3EAD8] leading-tight truncate">
                    {t('challenge.previewTitle')}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {stage && (
                      <span className="px-1.5 py-0.5 rounded-[3px] bg-[#211B16] border border-[#433629] text-[#F3EAD8] font-gameNum text-[11px] font-bold leading-none">
                        {stage.code}
                      </span>
                    )}
                    <span className="text-xs font-medium text-[#CBBFA9] leading-none">{stageName}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-[6px] bg-[#211B16] hover:bg-[#27211B] text-[#CBBFA9] hover:text-[#F3EAD8] border border-[#3D3126] flex items-center justify-center transition shrink-0"
                title={t('common.close')}
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {challenge.mode === 'L2' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] bg-[#211B16] border border-[#433629] text-[#F3EAD8] text-[11px] font-medium leading-none whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#E6C272]" />
                  <span>{t('challenge.verifiedL2')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] bg-[#211B16] border border-[#433629] text-[#CBBFA9] text-[11px] font-medium leading-none whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#9B8D7A]" />
                  <span>{t('challenge.verifiedL1')}</span>
                </span>
              )}

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] bg-[#211B16] border border-[#D4B475]/35 text-[#F3EAD8] text-[11px] font-medium leading-none whitespace-nowrap">
                {renderBadgeIcon(challenge.badgeId)}
                <span>{badgeLabel}</span>
              </span>
            </div>

            {/* 跳級挑戰提示（若主線尚未解鎖） */}
            {!isUnlockedMainline && (
              <div className="mt-3 rounded-[6px] bg-[#211B16] border border-[#594734] px-3 py-2.5 flex items-start gap-2.5 text-[#CBBFA9]">
                <AlertTriangle className="w-4 h-4 text-[#F3EAD8] shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <p className="font-bold text-[#F3EAD8]">{t('challenge.jumpNoticeTitle')}</p>
                  <p className="text-[#9B8D7A] mt-0.5">{t('challenge.jumpNoticeDesc')}</p>
                </div>
              </div>
            )}

            {/* 對手戰績卡片（4 格皆採 label 在上、數值在下，杜絕垂直折字） */}
            <div className="mt-3.5 rounded-lg bg-[#1B1612] border border-[#3D3126] p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#CBBFA9]">
                  {t('challenge.rivalRecord')}
                </span>
                <StarRating stars={challenge.stars} sizeClassName="w-4 h-4" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[6px] bg-[#14110E] border border-[#27211B] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <div className="text-[11px] text-[#9B8D7A] font-medium whitespace-nowrap">
                    {t('challenge.rivalMoves')}
                  </div>
                  <div className="text-xl font-gameNum font-bold text-[#F3EAD8] mt-1 whitespace-nowrap">
                    {challenge.clearMoves}
                  </div>
                  {stage && (
                    <div className="text-[10px] text-[#736654] mt-1 leading-snug">
                      {t('result.movesCompare', { par: stage.parMoves, gold: stage.goldMoves })}
                    </div>
                  )}
                </div>

                <div className="rounded-[6px] bg-[#14110E] border border-[#27211B] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <div className="text-[11px] text-[#9B8D7A] font-medium whitespace-nowrap">
                    {t('challenge.rivalScore')}
                  </div>
                  <div className="text-xl font-gameNum font-bold text-[#F3EAD8] mt-1 whitespace-nowrap">
                    {challenge.clearScore.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#736654] mt-1 leading-snug">
                    {t('challenge.rivalTotalScore')} {challenge.totalScore.toLocaleString()}
                  </div>
                </div>

                <div className="rounded-[6px] bg-[#14110E] border border-[#27211B] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <span className="text-[11px] text-[#9B8D7A] font-medium whitespace-nowrap">
                    {t('challenge.rivalBurst')}
                  </span>
                  <span className="text-base font-gameNum font-bold text-[#F3EAD8] mt-1 whitespace-nowrap">
                    {challenge.maxSingleMoveScore.toLocaleString()}
                  </span>
                </div>

                <div className="rounded-[6px] bg-[#14110E] border border-[#27211B] px-3 py-2.5 text-center flex flex-col items-center justify-center">
                  <span className="text-[11px] text-[#9B8D7A] font-medium whitespace-nowrap">
                    {t('challenge.rivalCombo')}
                  </span>
                  <span className="text-base font-gameNum font-bold text-[#F3EAD8] mt-1 whitespace-nowrap">
                    C{challenge.maxCombo}
                  </span>
                </div>
              </div>
            </div>

            {/* 戰帖碼完整顯示（自動換行，不截斷不出現 ...） */}
            <div className="mt-3 rounded-[6px] bg-[#0d0e0f] border border-[#3D3126] px-3 py-2 flex flex-col gap-1 text-[11px]">
              <span className="text-[#9B8D7A] font-medium">
                {t('challenge.codeLabel')}
              </span>
              <span className="font-mono text-[#F3EAD8] break-all leading-relaxed select-all">
                {challenge.code}
              </span>
            </div>

            {/* 行動按鈕區（對齊主頁暖白主按鈕 + 深黑次按鈕） */}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onAcceptChallenge(challenge)}
                className="w-full h-11 px-4 rounded-[5px] bg-[#F3EAD8] hover:bg-white text-[#14110E] font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition"
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span>{t('challenge.accept')}</span>
              </button>

              {challenge.mode === 'L2' && onWatchReplay && (
                <div className="flex flex-col gap-1.5">
                  {confirmSpoilerReplay && !hasClearedStage && (
                    <p className="text-[11px] text-[#CBBFA9] text-center bg-[#211B16] border border-[#594734] rounded-[5px] px-2.5 py-1.5 leading-relaxed">
                      {t('challenge.watchReplayHintSpoiler')}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleWatchClick}
                    className={`w-full py-2.5 px-4 rounded-[5px] font-medium text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] transition ${
                      confirmSpoilerReplay && !hasClearedStage
                        ? 'bg-[#27211B] hover:bg-[#433629] border border-[#F3EAD8]/60 text-[#F3EAD8]'
                        : 'bg-[#211B16] hover:bg-[#27211B] border border-[#3D3126] text-[#CBBFA9] hover:text-[#F3EAD8]'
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
                    <p className="text-[10px] text-[#736654] text-center">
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

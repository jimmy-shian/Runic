import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HelpCircle, Move, Shuffle, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LV5_BONUS_SCORE } from '../constants';

export interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            className="bg-[#151617] border border-[#343638] p-5 rounded-xl max-w-md w-full shadow-2xl overflow-y-auto max-h-[85vh] text-[#F4F2EC]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-gameSerif font-bold mb-4 pb-3 border-b border-[#343638] flex items-center gap-2.5 text-[#F4F2EC]">
              <HelpCircle className="text-[#BBBDBA] w-5 h-5 shrink-0" /> {t('help.title')}
            </h2>
            <ul className="space-y-4 text-[#BBBDBA] text-xs leading-relaxed">
              <li className="flex gap-3 items-start">
                <div className="p-2 bg-[#1e2022] border border-[#343638] rounded-[6px] text-[#F4F2EC] shrink-0">
                  <Move className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-[#F4F2EC] block tracking-wide mb-0.5">
                    {t('help.scoreTitle')}
                  </strong>
                  <p>{t('help.scoreDesc')}</p>
                  <ul className="list-disc list-inside mt-1.5 text-[11px] text-[#898D8D] space-y-0.5">
                    <li>{t('help.ruleLv')}</li>
                    <li>
                      <span className="text-[#F4F2EC] font-medium">{t('help.ruleLv5')}</span>
                    </li>
                    <li>
                      {t('help.ruleBonus', {
                        bonus: t('help.bonusPts', { n: LV5_BONUS_SCORE }),
                      })}
                    </li>
                  </ul>
                </div>
              </li>
              <li className="flex gap-3 items-start">
                <div className="p-2 bg-[#1e2022] border border-[#343638] rounded-[6px] text-[#F4F2EC] shrink-0">
                  <Shuffle className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-[#F4F2EC] block tracking-wide mb-0.5">
                    {t('help.reshuffleTitle')}
                  </strong>
                  {t('help.reshuffleDesc')}
                </div>
              </li>
              <li className="flex gap-3 items-start">
                <div className="p-2 bg-[#1e2022] border border-[#343638] rounded-[6px] text-[#F4F2EC] shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-[#F4F2EC] block tracking-wide mb-0.5">
                    {t('help.voidTitle')}
                  </strong>
                  {t('help.voidDesc')}
                </div>
              </li>
            </ul>
            <button
              onClick={onClose}
              className="mt-5 w-full h-11 bg-[#F4F2EC] hover:bg-white rounded-[5px] font-bold text-sm transition-colors text-[#151617]"
            >
              {t('help.confirm', { defaultValue: '了解，開始遊玩' })}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

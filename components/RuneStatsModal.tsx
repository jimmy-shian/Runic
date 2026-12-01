import React from 'react';
import { useTranslation } from 'react-i18next';
import { RuneImage } from './RunePiece';
import { BarChart3 } from 'lucide-react';
import { RuneLevel, RuneType } from '../types';
import { LEVEL_CONFIG } from '../constants';
import { RuneMatrixModal } from './RuneMatrixModal';

interface RuneStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: Record<RuneType, Record<RuneLevel, number>>;
}

export const RuneStatsModal: React.FC<RuneStatsModalProps> = ({ isOpen, onClose, stats }) => {
  const { t } = useTranslation();

  return (
    <RuneMatrixModal
      isOpen={isOpen}
      onClose={onClose}
      title={t('stats.title')}
      titleGradientClassName=""
      icon={<BarChart3 className="text-[#BBBDBA] w-5 h-5" />}
      closeTitle={t('common.close')}
      firstColumnHeader={t('stats.elementLevel')}
      renderLevelHeader={(level) => (
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs font-gameNum font-bold text-[#BBBDBA]">Lv.{level}</span>
          {React.createElement(LEVEL_CONFIG[level].icon, {
            className: 'w-3 h-3 md:w-3.5 md:h-3.5 text-[#626667]',
          })}
        </div>
      )}
      renderTypeCell={(type) => {
        return (
          <div className="flex items-center justify-center">
            <div className="p-1.5 rounded-lg bg-[#1e2022] border border-[#343638]">
              <span className="block w-6 h-6"><RuneImage type={type} level={1} /></span>
            </div>
          </div>
        );
      }}
      renderDataCell={(type, level) => {
        const count = stats[type][level];
        const isZero = count === 0;
        return (
          <span
            className={`
              font-gameNum text-base md:text-lg font-bold transition-all inline-block min-w-[20px]
              ${isZero ? 'text-[#414345]' : 'text-[#F4F2EC]'}
            `}
          >
            {count > 0 ? count : '-'}
          </span>
        );
      }}
      footerHint={`* ${t('stats.hint')}`}
    />
  );
};

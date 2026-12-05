import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { RuneLevel, RuneType } from '../types';

const DEFAULT_MATRIX_LEVELS: RuneLevel[] = [
  RuneLevel.Gem,
  RuneLevel.Crystal,
  RuneLevel.Tome,
  RuneLevel.Blade,
];

export interface RuneMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  titleGradientClassName: string;
  icon: React.ReactNode;
  closeTitle?: string;
  firstColumnHeader: string;
  levels?: RuneLevel[];
  renderLevelHeader: (level: RuneLevel) => React.ReactNode;
  renderTypeCell: (type: RuneType) => React.ReactNode;
  renderDataCell: (type: RuneType, level: RuneLevel) => React.ReactNode;
  footerHint: React.ReactNode;
  backdropClassName?: string;
  cardClassName?: string;
  headerClassName?: string;
  contentClassName?: string;
  closeButtonClassName?: string;
  tableMinWidthClassName?: string;
  headerRowClassName?: string;
  firstColumnHeaderClassName?: string;
  levelHeaderCellClassName?: string;
  tbodyClassName?: string;
  stickyTypeCellClassName?: string;
  dataCellClassName?: string;
  footerClassName?: string;
  headerExtra?: React.ReactNode;
  overlay?: React.ReactNode;
}

/** 共用符文屬性×等級矩陣彈窗外殼，供 RuneStatsModal（煉金手札）與 CollectionModal（符文圖鑑）複用。 */
export const RuneMatrixModal: React.FC<RuneMatrixModalProps> = ({
  isOpen,
  onClose,
  title,
  titleGradientClassName,
  icon,
  closeTitle,
  firstColumnHeader,
  levels = DEFAULT_MATRIX_LEVELS,
  renderLevelHeader,
  renderTypeCell,
  renderDataCell,
  footerHint,
  backdropClassName = 'fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-2.5 md:p-4 backdrop-blur-md',
  cardClassName = 'bg-[#14110E] border border-[#3D3126] rounded-xl w-full max-w-2xl shadow-2xl relative max-h-[90vh] flex flex-col overflow-hidden text-[#F3EAD8]',
  headerClassName = 'flex justify-between items-center p-4 md:p-5 border-b border-[#3D3126] shrink-0 bg-[#14110E] z-30',
  contentClassName = 'flex-1 overflow-y-auto custom-scrollbar p-4 md:p-5',
  closeButtonClassName = 'p-1.5 rounded-[5px] bg-[#211B16] hover:bg-[#27211B] border border-[#3D3126] text-[#CBBFA9] hover:text-[#F3EAD8] transition',
  tableMinWidthClassName = 'min-w-[300px]',
  headerRowClassName = 'border-b border-[#3D3126]',
  firstColumnHeaderClassName = 'p-2 md:p-3 text-center text-[#9B8D7A] text-xs tracking-wider whitespace-nowrap sticky left-0 z-20 bg-[#14110E] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.6)]',
  levelHeaderCellClassName = 'p-2 md:p-3 text-center whitespace-nowrap min-w-[50px]',
  tbodyClassName = 'divide-y divide-[#27211B]',
  stickyTypeCellClassName = 'p-2 md:p-3 whitespace-nowrap sticky left-0 z-10 bg-[#14110E] group-hover:bg-[#211B16] transition-colors shadow-[2px_0_5px_-2px_rgba(0,0,0,0.6)] border-r border-[#27211B]',
  dataCellClassName = 'p-2 md:p-3 text-center whitespace-nowrap',
  footerClassName = 'mt-5 text-center text-xs text-[#9B8D7A] leading-relaxed',
  headerExtra,
  overlay,
}) => {
  if (!isOpen) return null;

  const runeTypes = Object.values(RuneType);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={backdropClassName}
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 12 }}
        transition={{ duration: 0.18 }}
        className={cardClassName}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={headerClassName}>
          <h2 className="text-lg md:text-xl font-gameSerif font-bold flex items-center gap-2.5 text-[#F3EAD8]">
            {icon}
            <span className={titleGradientClassName ? `bg-clip-text text-transparent bg-gradient-to-r ${titleGradientClassName}` : 'text-[#F3EAD8]'}>
              {title}
            </span>
          </h2>
          <div className="flex items-center gap-2">
            {headerExtra}
            <button
              onClick={onClose}
              className={closeButtonClassName}
              title={closeTitle}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Container */}
        <div className={contentClassName}>
          {/* Scrollable Table Wrapper */}
          <div className="overflow-x-auto pb-2 -mx-2 md:mx-0">
            <table className={`w-full text-left border-collapse ${tableMinWidthClassName}`}>
              <thead>
                <tr className={headerRowClassName}>
                  <th className={firstColumnHeaderClassName}>
                    {firstColumnHeader}
                  </th>
                  {levels.map((level) => (
                    <th key={`col-lv${level}`} className={levelHeaderCellClassName}>
                      {renderLevelHeader(level)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={tbodyClassName}>
                {runeTypes.map((type) => (
                  <tr key={type} className="group hover:bg-[#211B16]/60 transition-colors">
                    {/* Sticky First Column */}
                    <td className={stickyTypeCellClassName}>
                      {renderTypeCell(type)}
                    </td>

                    {/* Data Cells */}
                    {levels.map((level) => (
                      <td key={`${type}-${level}`} className={dataCellClassName}>
                        {renderDataCell(type, level)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={footerClassName}>
            {footerHint}
          </div>
        </div>
      </motion.div>

      {overlay}
    </motion.div>
  );
};

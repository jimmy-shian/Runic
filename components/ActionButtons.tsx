import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  BookOpen,
  HelpCircle,
  Maximize2,
  Minimize2,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SoundType } from '../types';

export interface UnifiedMenuProps {
  /** 是否顯示遊戲局內操作（重新開始、戰術重洗、全螢幕） */
  inGame?: boolean;
  isFullscreen?: boolean;
  soundEnabled: boolean;
  hideReshuffle?: boolean;
  onOpenCollection: () => void;
  onOpenStats: () => void;
  onOpenHelp: () => void;
  onToggleSound: () => void;
  onReset?: () => void;
  onReshuffle?: () => void;
  onToggleFullscreen?: () => void;
  playSound?: (type: SoundType) => void;
  /** 選擇需要關閉抽屜的項目後呼叫 */
  onItemSelect?: () => void;
}

/**
 * 主頁與遊戲盤面共用的統一選單項目清單：
 * - 視覺全面對齊新版深黑極簡風格（#1e2022 / #292B2D / #343638 / #F4F2EC）
 * - 合併取捨：移除與頂部 HUD 重複的「回首頁」，統一音效／符文圖鑑／煉金手札／操作說明，
 *   局內模式才在上方顯示「重新開始」「戰術重洗（無盡）」「全螢幕／退出」。
 */
export const UnifiedMenuItems: React.FC<UnifiedMenuProps> = ({
  inGame = false,
  isFullscreen = false,
  soundEnabled,
  hideReshuffle = false,
  onOpenCollection,
  onOpenStats,
  onOpenHelp,
  onToggleSound,
  onReset,
  onReshuffle,
  onToggleFullscreen,
  playSound,
  onItemSelect,
}) => {
  const { t } = useTranslation();

  const runAction = (fn?: () => void, closeAfter = true) => {
    playSound?.('click');
    if (closeAfter) onItemSelect?.();
    fn?.();
  };

  const itemClass =
    'w-full text-left px-2.5 py-2 rounded-[4px] hover:bg-[#292B2D] text-[#BBBDBA] hover:text-[#F4F2EC] transition flex items-center justify-between gap-2 text-xs whitespace-nowrap active:scale-[0.98]';

  const hasGameActions =
    inGame && Boolean(onReset || (!hideReshuffle && onReshuffle) || onToggleFullscreen);

  return (
    <div className="flex flex-col gap-0.5 select-none">
      {hasGameActions && (
        <>
          {onReset && (
            <button
              type="button"
              onClick={() => runAction(onReset)}
              className="w-full text-left px-2.5 py-2 rounded-[4px] hover:bg-[#292B2D] text-[#F4F2EC] transition flex items-center justify-between gap-2 text-xs font-medium whitespace-nowrap active:scale-[0.98]"
            >
              <span className="flex items-center gap-2">
                <RotateCcw className="w-3.5 h-3.5 text-[#BBBDBA] shrink-0" />
                <span>{t('common.restart', { defaultValue: '重新開始' })}</span>
              </span>
            </button>
          )}

          {!hideReshuffle && onReshuffle && (
            <button
              type="button"
              onClick={() => runAction(onReshuffle)}
              className={itemClass}
            >
              <span className="flex items-center gap-2">
                <Shuffle className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
                <span>{t('menu.reshuffle', { defaultValue: '戰術重洗' })}</span>
              </span>
            </button>
          )}

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={() => runAction(onToggleFullscreen)}
              className={itemClass}
            >
              <span className="flex items-center gap-2">
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
                )}
                <span>
                  {isFullscreen
                    ? t('common.exitFullscreen', { defaultValue: '退出全螢幕' })
                    : t('common.fullscreen', { defaultValue: '全螢幕' })}
                </span>
              </span>
            </button>
          )}

          <div className="w-full h-[1px] bg-[#343638] my-1" />
        </>
      )}

      {/* 通用設定與百科（主頁與盤面完全統一） */}
      <button
        type="button"
        aria-pressed={soundEnabled}
        onClick={() => runAction(onToggleSound, false)}
        className={itemClass}
      >
        <span className="flex items-center gap-2">
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-[#626667] shrink-0" />
          )}
          <span>{t('menu.sound', { defaultValue: '音效' })}</span>
        </span>
        <span className="font-mono-num text-[10px] text-[#898D8D]">
          {soundEnabled
            ? t('common.on', { defaultValue: '開' })
            : t('common.off', { defaultValue: '關' })}
        </span>
      </button>

      <button
        type="button"
        onClick={() => runAction(onOpenCollection)}
        className={itemClass}
      >
        <span className="flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
          <span>{t('menu.collection', { defaultValue: '符文圖鑑' })}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => runAction(onOpenStats)}
        className={itemClass}
      >
        <span className="flex items-center gap-2">
          <BarChart3 className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
          <span>{t('menu.alchemy', { defaultValue: '煉金手札' })}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => runAction(onOpenHelp)}
        className={itemClass}
      >
        <span className="flex items-center gap-2">
          <HelpCircle className="w-3.5 h-3.5 text-[#898D8D] shrink-0" />
          <span>{t('menu.howto', { defaultValue: '操作說明' })}</span>
        </span>
      </button>
    </div>
  );
};

export interface UnifiedMenuDropdownProps extends UnifiedMenuProps {
  /** 按鈕顯示文字（預設「設定」） */
  buttonLabel?: string;
  /** 外部可控開關（選填） */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 緊湊按鈕樣式（供全螢幕導覽列使用） */
  compact?: boolean;
}

/** 共用下拉式設定選單按鈕 + 浮層抽屜（供首頁、盤面直式、全螢幕共用）。 */
export const UnifiedMenuDropdown: React.FC<UnifiedMenuDropdownProps> = ({
  buttonLabel,
  isOpen: controlledOpen,
  onOpenChange,
  compact = false,
  playSound,
  ...menuProps
}) => {
  const { t } = useTranslation();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = typeof controlledOpen === 'boolean';
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  const label = buttonLabel ?? t('common.settings', { defaultValue: '設定' });

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          playSound?.('click');
          setOpen(!open);
        }}
        className={`rounded-[4px] border transition shrink-0 whitespace-nowrap active:scale-95 ${
          open
            ? 'bg-[#292B2D] border-[#414345] text-[#F4F2EC]'
            : 'bg-[#1e2022] hover:bg-[#292B2D] border-[#343638] text-[#BBBDBA] hover:text-[#F4F2EC]'
        } ${compact ? 'text-[11px] px-2 py-1' : 'text-xs px-2.5 py-1 tracking-wider'}`}
      >
        {label}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-[190]"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full mt-1.5 z-[200] w-44 bg-[#1e2022] border border-[#343638] rounded-md shadow-2xl p-1.5">
            <UnifiedMenuItems
              {...menuProps}
              playSound={playSound}
              onItemSelect={() => setOpen(false)}
            />
          </div>
        </>
      )}
    </div>
  );
};

export interface ActionButtonsProps {
  isMobile?: boolean;
  isFullscreen: boolean;
  soundEnabled: boolean;
  onOpenCollection: () => void;
  onOpenStats: () => void;
  onReshuffle?: () => void;
  onReset: () => void;
  onOpenHelp: () => void;
  onToggleFullscreen: () => void;
  onToggleSound: () => void;
  onGoHome?: () => void;
  hideReshuffle?: boolean;
  playSound?: (type: SoundType) => void;
}

/** 橫向側邊欄與寬螢幕操作列（樣式與 UnifiedMenuItems 完全統一）。 */
export const ActionButtons: React.FC<ActionButtonsProps> = ({
  isMobile = false,
  isFullscreen,
  soundEnabled,
  onOpenCollection,
  onOpenStats,
  onReshuffle,
  onReset,
  onOpenHelp,
  onToggleFullscreen,
  onToggleSound,
  hideReshuffle = false,
  playSound,
}) => {
  if (isMobile) {
    return (
      <div className="w-full rounded-md bg-[#1a1c1e] border border-[#343638] p-1.5">
        <UnifiedMenuItems
          inGame={true}
          isFullscreen={isFullscreen}
          soundEnabled={soundEnabled}
          hideReshuffle={hideReshuffle}
          onOpenCollection={onOpenCollection}
          onOpenStats={onOpenStats}
          onReshuffle={onReshuffle}
          onReset={onReset}
          onOpenHelp={onOpenHelp}
          onToggleFullscreen={onToggleFullscreen}
          onToggleSound={onToggleSound}
          playSound={playSound}
        />
      </div>
    );
  }

  return (
    <UnifiedMenuDropdown
      inGame={true}
      isFullscreen={isFullscreen}
      soundEnabled={soundEnabled}
      hideReshuffle={hideReshuffle}
      onOpenCollection={onOpenCollection}
      onOpenStats={onOpenStats}
      onReshuffle={onReshuffle}
      onReset={onReset}
      onOpenHelp={onOpenHelp}
      onToggleFullscreen={onToggleFullscreen}
      onToggleSound={onToggleSound}
      playSound={playSound}
    />
  );
};

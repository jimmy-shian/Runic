import React, { useState, useEffect } from 'react';
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  TouchSensor,
  DragStartEvent,
  DragMoveEvent,
  pointerWithin,
} from '@dnd-kit/core';
import { GridState, Rune, RuneLevel, SoundType, SwapSignal } from '../types';
import { RunePiece } from './RunePiece';
import { GRID_SIZE } from '../constants';
import { AlertTriangle, X } from 'lucide-react';
import { DraggableRune, DroppableCell } from './DndComponents';
import { useBoardLayout } from '../hooks/useBoardLayout';
import { useSwapAnimation } from '../hooks/useSwapAnimation';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { resolveDragTarget } from '../src/game/dragTarget';
import { BoardFeedbackEvent } from '../src/game/scoring';
import { BoardFeedbackOverlay } from './BoardFeedbackOverlay';
import { useTranslation } from 'react-i18next';

interface GameBoardProps {
  grid: GridState;
  isProcessing: boolean;
  onInteraction: (fromId: number, toId: number) => void;
  onDiscard: (fromId: number) => void;
  isFullscreen: boolean;
  isLandscape?: boolean;
  onSound?: (type: SoundType) => void;
  swapSignal?: SwapSignal | null;
  swappingPair?: { cellA: number; cellB: number } | null;
  feedbackEvent?: BoardFeedbackEvent | null;
  feedbackSpeedScale?: number;
  presetGlowIds?: ReadonlySet<number>;
  warnHighLevelDiscard?: boolean;
  readOnly?: boolean;
}

interface VoidSlotProps {
  id: string;
  isCorner?: boolean;
  isActive: boolean;
  isFullscreen: boolean;
  isHighLevelWarning?: boolean;
}

const VoidSlot: React.FC<VoidSlotProps> = ({
  id,
  isCorner = false,
  isActive,
  isFullscreen,
  isHighLevelWarning = false,
}) => {
  if (isCorner) return <div className="invisible w-full h-full" />;
  return (
    <DroppableCell
      id={`void-${id}`}
      className={`
        flex items-center justify-center rounded-md w-full h-full
        border transition-all duration-150
        ${isActive
          ? isHighLevelWarning
            ? 'border-rose-400 bg-red-600/50 shadow-[0_0_16px_rgba(239,68,68,0.85)] z-20'
            : 'border-red-400 bg-red-500/30 shadow-[0_0_12px_rgba(239,68,68,0.5)] z-10'
          : 'border-[#45382B] bg-[#14110E]'
        }
      `}
    >
      {isActive &&
        (isHighLevelWarning ? (
          <AlertTriangle
            className={`text-amber-200 animate-bounce shrink-0 ${isFullscreen ? 'w-3.5 h-3.5' : 'w-4 h-4'}`}
          />
        ) : (
          <X className={`text-red-400 animate-bounce shrink-0 ${isFullscreen ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
        ))}
    </DroppableCell>
  );
};

export const GameBoard: React.FC<GameBoardProps> = ({
  grid,
  isProcessing,
  onInteraction,
  onDiscard,
  isFullscreen,
  isLandscape = false,
  swapSignal,
  feedbackEvent = null,
  feedbackSpeedScale = 1,
  onSound,
  presetGlowIds,
  warnHighLevelDiscard = false,
  readOnly = false,
}) => {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotionPreference();
  const [isBoardShaking, setIsBoardShaking] = useState(false);

  useEffect(() => {
    if (!feedbackEvent || feedbackEvent.kind !== 'wave' || !feedbackEvent.isLv5Blast || reducedMotion) {
      return;
    }
    setIsBoardShaking(true);
    const timer = setTimeout(() => {
      setIsBoardShaking(false);
    }, Math.max(120, Math.round(230 / Math.max(0.5, feedbackSpeedScale))));
    return () => clearTimeout(timer);
  }, [feedbackEvent?.id, feedbackEvent?.kind, feedbackEvent?.isLv5Blast, feedbackSpeedScale, reducedMotion]);
  const interactionLocked = isProcessing || readOnly;
  const { outerBoxRef, boardRef, cellSize, outerBoxStyle } = useBoardLayout({
    isLandscape,
    isFullscreen,
  });

  // --- State ---
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [activeRune, setActiveRune] = useState<Rune | null>(null);
  const [activeVoidId, setActiveVoidId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { markCommittedSwap } = useSwapAnimation({
    boardRef,
    swapSignal,
    activeId,
    overId,
  });

  // --- Sensors ---
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 40, tolerance: 5 } })
  );

  const handleClick = (id: number) => {
    if (interactionLocked) return;
    onSound?.('click');
    setSelectedId(prev => (prev === id ? null : id));
  };

  useEffect(() => {
    if (selectedId !== null && !grid[selectedId]?.rune) setSelectedId(null);
  }, [grid, selectedId]);

  useEffect(() => {
    if (!readOnly) return;
    setSelectedId(null);
    setActiveId(null);
    setOverId(null);
    setActiveRune(null);
    setActiveVoidId(null);
  }, [readOnly]);

  const selectedRune = selectedId !== null ? grid[selectedId]?.rune : null;

  const resetDrag = () => {
    setActiveId(null);
    setOverId(null);
    setActiveRune(null);
    setActiveVoidId(null);
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (interactionLocked) return;
    if ('vibrate' in navigator) navigator.vibrate(8);
    setActiveId(event.active.id as string);
    setActiveRune(event.active.data.current as Rune);
    onSound?.('click');
    setSelectedId(null);
  };

  const handleDragMove = (event: DragMoveEvent) => {
    if (interactionLocked) return;
    const dragId = parseInt(event.active.id as string);
    const { target, voidZone } = resolveDragTarget(dragId, event.delta, cellSize, isFullscreen);
    const nextOver = target !== null && grid[target]?.rune ? String(target) : null;
    if (nextOver !== overId) {
      setOverId(nextOver);
      if (nextOver !== null && 'vibrate' in navigator) navigator.vibrate(5);
    }
    if (voidZone !== activeVoidId) setActiveVoidId(voidZone);
  };

  const handleDragEnd = () => {
    const dragId = activeId !== null ? parseInt(activeId) : null;
    if (dragId !== null && !interactionLocked) {
      if (activeVoidId) {
        onDiscard(dragId);
      } else if (overId !== null) {
        const targetId = parseInt(overId);
        const sourceRune = grid[dragId]?.rune;
        const targetRune = grid[targetId]?.rune;
        const isIdenticalSwap = Boolean(
          sourceRune &&
            targetRune &&
            sourceRune.type === targetRune.type &&
            sourceRune.level === targetRune.level,
        );
        if (!isIdenticalSwap) {
          markCommittedSwap();
        }
        onInteraction(dragId, targetId);
      }
    }
    resetDrag();
  };

  const previewTargetRune = overId !== null ? grid[Number(overId)]?.rune ?? null : null;
  const hasPreview = !!activeRune && !!previewTargetRune;
  const isHighLevelDiscardWarning = Boolean(
    warnHighLevelDiscard &&
      activeVoidId !== null &&
      activeRune &&
      activeRune.level >= RuneLevel.Crystal,
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={resetDrag}
    >
      <div
        ref={outerBoxRef}
        className="relative flex items-center justify-center"
        style={outerBoxStyle}
      >
        {isHighLevelDiscardWarning && activeRune && (
          <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 rounded-full bg-red-950/95 border border-rose-400/90 px-3 py-1 text-[11px] font-bold text-rose-100 shadow-[0_0_20px_rgba(239,68,68,0.75)] whitespace-nowrap animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              {t('stage.hud.highLevelDiscardWarn', { defaultValue: '高階符石銷毀提醒' })} (Lv.{activeRune.level})
            </span>
          </div>
        )}

        <div
          ref={boardRef}
          className={`grid ${isFullscreen ? 'rounded-lg' : 'rounded-[9px]'} bg-[#1E1915] shadow-2xl transition-colors duration-300 touch-none border ${
            isBoardShaking ? 'runic-board-shake' : ''
          } ${
            isHighLevelDiscardWarning
              ? 'border-rose-500 ring-2 ring-rose-500/80 shadow-[0_0_28px_rgba(239,68,68,0.65)]'
              : 'border-[#594734]'
          } ${
            isLandscape
              ? (isFullscreen ? 'p-1 gap-0.5' : 'p-2 gap-1.5')
              : (isFullscreen ? 'p-0.5 gap-0.5' : 'p-1 gap-[3px] md:p-2 md:gap-1')
          }`}
          style={{
            gridTemplateColumns: isLandscape
              ? (isFullscreen
                  ? `clamp(6px, 1.4vmin, 10px) repeat(${GRID_SIZE}, minmax(0, 1fr)) clamp(6px, 1.4vmin, 10px)`
                  : `clamp(10px, 2vmin, 16px) repeat(${GRID_SIZE}, minmax(0, 1fr)) clamp(10px, 2vmin, 16px)`)
              : (isFullscreen
                  ? `7px repeat(${GRID_SIZE}, minmax(0, 1fr)) 7px`
                  : `9px repeat(${GRID_SIZE}, minmax(0, 1fr)) 9px`),
            gridTemplateRows: isLandscape
              ? (isFullscreen
                  ? `clamp(6px, 1.4vmin, 10px) repeat(${GRID_SIZE}, minmax(0, 1fr)) clamp(6px, 1.4vmin, 10px)`
                  : `clamp(12px, 2.5vmin, 20px) repeat(${GRID_SIZE}, minmax(0, 1fr)) clamp(12px, 2.5vmin, 20px)`)
              : (isFullscreen
                  ? `7px repeat(${GRID_SIZE}, minmax(0, 1fr)) 7px`
                  : `10px repeat(${GRID_SIZE}, minmax(0, 1fr)) 10px`),
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            aspectRatio: '1/1',
            backgroundColor: isHighLevelDiscardWarning
              ? 'rgba(80, 12, 18, 0.96)'
              : activeVoidId
                ? 'rgba(50, 15, 15, 0.95)'
                : undefined,
          }}
        >
          {Array.from({ length: GRID_SIZE + 2 }).map((_, i) => {
            const slotId = `top-${i}`;
            return (
              <VoidSlot
                key={`void-${slotId}`}
                id={slotId}
                isCorner={i === 0 || i === GRID_SIZE + 1}
                isActive={activeVoidId === slotId}
                isFullscreen={isFullscreen}
                isHighLevelWarning={isHighLevelDiscardWarning}
              />
            );
          })}

          {Array.from({ length: GRID_SIZE }).map((_, rowIdx) => (
            <React.Fragment key={`row-${rowIdx}`}>
              <VoidSlot
                id={`left-${rowIdx}`}
                isActive={activeVoidId === `left-${rowIdx}`}
                isFullscreen={isFullscreen}
                isHighLevelWarning={isHighLevelDiscardWarning}
              />

              {Array.from({ length: GRID_SIZE }).map((_, colIdx) => {
                const cell = grid[rowIdx * GRID_SIZE + colIdx];
                const isActiveSource = activeId === cell.id.toString();
                const isOverTarget = overId === cell.id.toString();

                let displayRune = cell.rune;
                if (hasPreview && isActiveSource) displayRune = previewTargetRune;
                if (hasPreview && isOverTarget) displayRune = activeRune;
                const isPreviewCell = hasPreview && (isActiveSource || isOverTarget);

                const isAboutToDelete = isActiveSource && activeVoidId !== null;
                const isSelected = selectedId === cell.id;
                const realRune = cell.rune;
                const isMatch = selectedRune && realRune
                  && realRune.type === selectedRune.type
                  && realRune.level === selectedRune.level && !isSelected;
                const isPresetGlow = Boolean(presetGlowIds?.has(cell.id));

                const isSourceHighlight = isActiveSource && !isAboutToDelete;
                const isTargetHighlight = isOverTarget && hasPreview;

                // 視覺重整：依 redesign 規範採用暖灰階 #27211B 格子與 #433629 細框
                let cellHighlightStyle = 'bg-[#27211B] border border-[#433629]';
                if (isTargetHighlight) {
                  cellHighlightStyle = 'bg-[#27211B] border-2 border-sky-400 ring-2 ring-sky-400/60 z-30 animate-pulse';
                } else if (isSourceHighlight) {
                  cellHighlightStyle = 'bg-[#27211B] border-2 border-indigo-400 ring-1 ring-indigo-400/50 z-20';
                } else if (isSelected) {
                  cellHighlightStyle = 'bg-[#27211B] border-2 border-[#C89B54] ring-1 ring-[#C89B54]/45 z-40';
                } else if (isMatch) {
                  cellHighlightStyle = 'bg-[#27211B] border border-amber-400/70 ring-1 ring-amber-400/40 z-30';
                } else if (isPresetGlow) {
                  cellHighlightStyle = 'bg-[#27211B] border border-amber-300 ring-2 ring-amber-300/60 z-20 animate-pulse';
                }

                return (
                  <DroppableCell
                    key={cell.id}
                    id={cell.id.toString()}
                    className={`
                      relative w-full h-full ${isFullscreen ? 'rounded-md' : 'rounded-[6px]'}
                      transition-all duration-150
                      flex items-center justify-center
                      ${cellHighlightStyle}
                      ${readOnly ? 'cursor-default' : isProcessing ? 'cursor-wait' : 'cursor-grab active:cursor-grabbing'}
                    `}
                  >
                    {displayRune && (
                      <div className="rune-swap-wrapper w-full h-full flex items-center justify-center z-10">
                        <DraggableRune
                          id={cell.id.toString()}
                          data={cell.rune}
                          disabled={interactionLocked}
                          className="w-full h-full"
                          onClick={() => handleClick(cell.id)}
                        >
                          <RunePiece
                            rune={displayRune}
                            cellId={cell.id}
                            cellHeight={cellSize.height}
                            isFullscreen={isFullscreen}
                            isAboutToDelete={isAboutToDelete}
                            isSelected={isSelected}
                            isSwapPreview={isPreviewCell}
                            isMatchHighlighted={!!isMatch}
                            isDeleted={cell.isDeleted}
                            isClearing={cell.clearFx}
                          />
                        </DraggableRune>
                      </div>
                    )}
                  </DroppableCell>
                );
              })}

              <VoidSlot
                id={`right-${rowIdx}`}
                isActive={activeVoidId === `right-${rowIdx}`}
                isFullscreen={isFullscreen}
                isHighLevelWarning={isHighLevelDiscardWarning}
              />
            </React.Fragment>
          ))}

          {Array.from({ length: GRID_SIZE + 2 }).map((_, i) => {
            const slotId = `bottom-${i}`;
            return (
              <VoidSlot
                key={`void-${slotId}`}
                id={slotId}
                isCorner={i === 0 || i === GRID_SIZE + 1}
                isActive={activeVoidId === slotId}
                isFullscreen={isFullscreen}
                isHighLevelWarning={isHighLevelDiscardWarning}
              />
            );
          })}

          <BoardFeedbackOverlay
            feedbackEvent={feedbackEvent}
            speedScale={feedbackSpeedScale}
            isFullscreen={isFullscreen}
          />
        </div>

        {/* 拖曳中的半透明跟手鏡像 */}
        <DragOverlay dropAnimation={null}>
          {activeRune && !hasPreview ? (
            <div className="w-full h-full flex items-center justify-center pointer-events-none scale-105 drop-shadow-[0_12px_24px_rgba(0,0,0,0.7)]">
              <div style={{ width: cellSize.width, height: cellSize.height }}>
                <RunePiece
                  rune={activeRune}
                  cellId={-1}
                  isFullscreen={isFullscreen}
                  isSelected={false}
                  isMatchHighlighted={false}
                  isAboutToDelete={activeVoidId !== null}
                />
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
};

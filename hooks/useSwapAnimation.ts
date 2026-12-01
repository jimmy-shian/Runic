import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { SwapSignal } from '../types';

const SWAP_EASING = 'cubic-bezier(0.25, 1, 0.5, 1)';

interface UseSwapAnimationOptions {
  boardRef: React.RefObject<HTMLDivElement | null>;
  swapSignal?: SwapSignal | null;
  activeId: string | null;
  overId: string | null;
}

/** 管理棋盤交換的 FLIP 滑動互換動畫、拖曳預覽滑動與無效移動晃動回饋。 */
export const useSwapAnimation = ({
  boardRef,
  swapSignal,
  activeId,
  overId,
}: UseSwapAnimationOptions) => {
  const skipSwapFlipRef = useRef(false);
  const committedPreviewRef = useRef(false);
  const previousPreviewRef = useRef('');

  // 滑動互換動畫
  const slidePairFromPartner = useCallback(
    (a: number, b: number, duration: number) => {
      const board = boardRef.current;
      if (!board) return;
      const cellA = board.querySelector<HTMLElement>(`[data-cell-id="${a}"]`);
      const cellB = board.querySelector<HTMLElement>(`[data-cell-id="${b}"]`);
      if (!cellA || !cellB) return;
      const rectA = cellA.getBoundingClientRect();
      const rectB = cellB.getBoundingClientRect();
      const dx = rectB.left - rectA.left;
      const dy = rectB.top - rectA.top;
      const pairs: [HTMLElement, number, number][] = [[cellA, dx, dy], [cellB, -dx, -dy]];
      pairs.forEach(([cell, offsetX, offsetY]) => {
        const wrapper = cell.querySelector<HTMLElement>('.rune-swap-wrapper');
        if (!wrapper) return;
        cell.style.zIndex = '50';
        const animation = wrapper.animate(
          [
            { transform: `translate3d(${offsetX}px, ${offsetY}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          { duration, easing: SWAP_EASING },
        );
        animation.onfinish = animation.oncancel = () => {
          cell.style.zIndex = '';
        };
      });
    },
    [boardRef],
  );

  useLayoutEffect(() => {
    if (!swapSignal?.valid) return;
    if (skipSwapFlipRef.current) {
      skipSwapFlipRef.current = false;
      return;
    }
    slidePairFromPartner(swapSignal.cellA, swapSignal.cellB, 220);
  }, [swapSignal, slidePairFromPartner]);

  const previewKey = activeId !== null && overId !== null ? `${activeId}-${overId}` : '';
  useLayoutEffect(() => {
    const previous = previousPreviewRef.current;
    previousPreviewRef.current = previewKey;
    if (previous === previewKey) return;
    if (previous && !committedPreviewRef.current) {
      const [a, b] = previous.split('-').map(Number);
      slidePairFromPartner(a, b, 180);
    }
    committedPreviewRef.current = false;
    if (previewKey) {
      const [a, b] = previewKey.split('-').map(Number);
      slidePairFromPartner(a, b, 180);
    }
  }, [previewKey, slidePairFromPartner]);

  useEffect(() => {
    if (!swapSignal || swapSignal.valid) return;
    [swapSignal.cellA, swapSignal.cellB].forEach(id => {
      const cell = boardRef.current?.querySelector<HTMLElement>(`[data-cell-id="${id}"]`);
      if (!cell) return;
      cell.animate(
        [
          { transform: 'translateX(0)', boxShadow: '0 0 0 2px #ef4444' },
          { transform: 'translateX(-5px)' },
          { transform: 'translateX(5px)' },
          { transform: 'translateX(0)', boxShadow: 'none' },
        ],
        { duration: 250, easing: 'ease-out' },
      );
    });
  }, [swapSignal, boardRef]);

  /** 拖曳釋放並直接確認交換時呼叫，略過重複 FLIP 動畫並避免預覽還原。 */
  const markCommittedSwap = useCallback(() => {
    skipSwapFlipRef.current = true;
    committedPreviewRef.current = true;
  }, []);

  return { markCommittedSwap };
};

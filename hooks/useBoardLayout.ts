import React, { useLayoutEffect, useRef, useState } from 'react';

interface UseBoardLayoutOptions {
  isLandscape: boolean;
  isFullscreen: boolean;
}

/** 量測棋盤容器可用空間與單格實際像素尺寸，並隨視窗與父容器尺寸變化同步更新。 */
export const useBoardLayout = ({ isLandscape, isFullscreen }: UseBoardLayoutOptions) => {
  const outerBoxRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [boardSide, setBoardSide] = useState(0);
  const [cellSize, setCellSize] = useState({ width: 64, height: 64 });

  useLayoutEffect(() => {
    const outer = outerBoxRef.current;
    const parent = outer?.parentElement;
    if (!parent) return;

    const updateSize = () => {
      const style = getComputedStyle(parent);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      let siblingH = 0;
      let visibleSiblings = 0;
      if (style.flexDirection.startsWith('column')) {
        for (const child of Array.from(parent.children)) {
          if (child === outer) continue;
          if ((child as HTMLElement).dataset?.layoutSpacer !== undefined) continue;
          const childStyle = getComputedStyle(child);
          if (
            childStyle.position === 'absolute' ||
            childStyle.position === 'fixed' ||
            childStyle.display === 'none'
          ) {
            continue;
          }
          siblingH +=
            (child as HTMLElement).offsetHeight +
            (parseFloat(childStyle.marginTop) || 0) +
            (parseFloat(childStyle.marginBottom) || 0);
          visibleSiblings += 1;
        }
      }
      const rowGap = visibleSiblings > 0 ? (parseFloat(style.rowGap) || 0) * visibleSiblings : 0;
      const availW = Math.max(0, parent.clientWidth - padX);
      const availH = Math.max(0, parent.clientHeight - padY - siblingH - rowGap);
      const cap = isLandscape ? Infinity : (isFullscreen ? 600 : 480);
      const side = Math.floor(Math.min(availW, availH, cap));
      setBoardSide((prev) => (prev !== side ? side : prev));
    };

    updateSize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    observer?.observe(parent);
    if (observer) {
      for (const child of Array.from(parent.children)) {
        if (child !== outer && (child as HTMLElement).dataset?.layoutSpacer === undefined) {
          observer.observe(child);
        }
      }
    }
    window.addEventListener('resize', updateSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [isLandscape, isFullscreen]);

  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measureCell = () => {
      const rect = board.querySelector('[data-cell-id="0"]')?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        setCellSize((prev) =>
          Math.abs(prev.width - rect.width) > 0.5 || Math.abs(prev.height - rect.height) > 0.5
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };
    measureCell();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureCell) : null;
    observer?.observe(board);
    const firstCell = board.querySelector('[data-cell-id="0"]');
    if (firstCell) observer?.observe(firstCell);
    return () => observer?.disconnect();
  }, [boardSide, isFullscreen, isLandscape]);

  const outerBoxStyle: React.CSSProperties = boardSide > 0
    ? {
        width: `${boardSide}px`,
        height: `${boardSide}px`,
        aspectRatio: '1 / 1',
        flexShrink: 0,
      }
    : {
        width: '100%',
        maxWidth: isLandscape ? '100%' : (isFullscreen ? '600px' : '480px'),
        maxHeight: '100%',
        aspectRatio: '1 / 1',
        flexShrink: 0,
      };

  return {
    outerBoxRef,
    boardRef,
    boardSide,
    cellSize,
    outerBoxStyle,
  };
};

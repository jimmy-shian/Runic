import { GRID_SIZE } from '../../constants';

export interface DragTargetResult {
  target: number | null;
  voidZone: string | null;
}

/**
 * 依拖曳位移量與單格尺寸計算目標鄰格或外圍虛空銷毀槽。
 * 純函式，便於單元測試與跨裝置手勢調校。
 */
export const resolveDragTarget = (
  dragId: number,
  delta: { x: number; y: number },
  cellSize: { width: number; height: number },
  isFullscreen: boolean,
  gridSize = GRID_SIZE,
): DragTargetResult => {
  const x = dragId % gridSize;
  const y = Math.floor(dragId / gridSize);
  const horizontal = Math.abs(delta.x) >= Math.abs(delta.y);
  const distance = horizontal ? Math.abs(delta.x) : Math.abs(delta.y);
  const size = horizontal ? cellSize.width : cellSize.height;
  if (distance < size * 0.3) return { target: null, voidZone: null };

  const step = horizontal ? Math.sign(delta.x) : Math.sign(delta.y);
  const nx = horizontal ? x + step : x;
  const ny = horizontal ? y : y + step;
  if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize) {
    return { target: ny * gridSize + nx, voidZone: null };
  }
  if (distance < size * (isFullscreen ? 0.45 : 0.5)) return { target: null, voidZone: null };
  const voidZone = horizontal
    ? (step < 0 ? `left-${y}` : `right-${y}`)
    : (step < 0 ? `top-${x + 1}` : `bottom-${x + 1}`);
  return { target: null, voidZone };
};

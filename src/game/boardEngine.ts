import { GridState, Rune, RuneLevel, RuneType } from '../../types';
import { GRID_SIZE, RUNE_TYPES, SCORE_TABLE, LV5_BONUS_SCORE } from '../../constants';
import { createEmptyCounters, RuneCounters } from '../lib/saveState';

export interface MatchCluster {
  type: RuneType;
  level: RuneLevel;
  indices: number[];
}

export interface RuneMatrixUpdate {
  type: RuneType;
  level: RuneLevel;
}

export interface GravityStepResult {
  grid: GridState;
  applied: boolean;
  spawned: Rune[];
}

export interface ResolveClustersResult {
  grid: GridState;
  gainedScore: number;
  hasHighLevelUpgrade: boolean;
  hasLv5Blast: boolean;
  statsUpdates: RuneMatrixUpdate[];
}

export const createInitialStats = (): RuneCounters => createEmptyCounters();

export const generateRandomRune = (isNew = false): Rune => ({
  id: crypto.randomUUID(),
  type: RUNE_TYPES[Math.floor(Math.random() * RUNE_TYPES.length)],
  level: RuneLevel.Drop,
  isNew,
});

/** 不可變累加符文屬性×等級計數矩陣（供 collection 與 runeStats 共用）。 */
export const incrementRuneMatrix = (
  prev: RuneCounters,
  updates: readonly RuneMatrixUpdate[],
): RuneCounters => {
  if (updates.length === 0) return prev;
  const next = { ...prev };
  RUNE_TYPES.forEach(type => {
    next[type] = { ...prev[type] };
  });
  updates.forEach(({ type, level }) => {
    next[type][level] += 1;
  });
  return next;
};

// BFS based match finding for strict Orthogonal connectivity
// 改良後的 Match-3 邏輯：嚴格檢查橫向與直向連線
export const findMatches = (currentGrid: GridState): MatchCluster[] => {
  const matchedIndices = new Set<number>();
  const clusters: MatchCluster[] = [];

  const getRune = (idx: number) => (idx >= 0 && idx < currentGrid.length ? currentGrid[idx].rune : null);

  // Helper: 檢查兩個 Rune 是否完全相同（類型與等級）
  const isSame = (idx1: number, idx2: number) => {
    const r1 = getRune(idx1);
    const r2 = getRune(idx2);
    return !!(r1 && r2 && r1.type === r2.type && r1.level === r2.level);
  };

  // 1. 橫向掃描 (Horizontal Scan)
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE - 2; x++) {
      const idx = y * GRID_SIZE + x;
      if (isSame(idx, idx + 1) && isSame(idx + 1, idx + 2)) {
        // 發現至少 3 個橫向相連，標記它們
        matchedIndices.add(idx);
        matchedIndices.add(idx + 1);
        matchedIndices.add(idx + 2);

        // 如果後面還有相同的，繼續標記 (例如 4 或 5 連線)
        let k = x + 3;
        while (k < GRID_SIZE && isSame(idx, y * GRID_SIZE + k)) {
          matchedIndices.add(y * GRID_SIZE + k);
          k++;
        }
      }
    }
  }

  // 2. 直向掃描 (Vertical Scan)
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE - 2; y++) {
      const idx = y * GRID_SIZE + x;
      const next1 = (y + 1) * GRID_SIZE + x;
      const next2 = (y + 2) * GRID_SIZE + x;

      if (isSame(idx, next1) && isSame(next1, next2)) {
        // 發現至少 3 個直向相連，標記它們
        matchedIndices.add(idx);
        matchedIndices.add(next1);
        matchedIndices.add(next2);

        // 如果後面還有相同的，繼續標記
        let k = y + 3;
        while (k < GRID_SIZE && isSame(idx, k * GRID_SIZE + x)) {
          matchedIndices.add(k * GRID_SIZE + x);
          k++;
        }
      }
    }
  }

  // 3. 將標記的消除格分組 (Clustering)
  // 雖然我們找出了所有連線，但相鄰的連線應該視為同一個消除事件 (例如 T 型或 L 型)
  const visited = new Set<number>();

  // 定義相鄰查找函式 (用於將相連的 Match 合併)
  const getNeighbors = (idx: number) => {
    const x = idx % GRID_SIZE;
    const y = Math.floor(idx / GRID_SIZE);
    const neighbors: number[] = [];
    if (x > 0) neighbors.push(idx - 1);
    if (x < GRID_SIZE - 1) neighbors.push(idx + 1);
    if (y > 0) neighbors.push(idx - GRID_SIZE);
    if (y < GRID_SIZE - 1) neighbors.push(idx + GRID_SIZE);
    return neighbors;
  };

  matchedIndices.forEach(startIdx => {
    if (visited.has(startIdx)) return;

    const rootRune = getRune(startIdx);
    if (!rootRune) return;

    const currentCluster: number[] = [];
    const queue = [startIdx];
    visited.add(startIdx);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      currentCluster.push(curr);

      const neighbors = getNeighbors(curr);
      for (const nIdx of neighbors) {
        // 條件：必須是被標記為 Match 的格子，且尚未訪問過，且類型等級相同
        if (matchedIndices.has(nIdx) && !visited.has(nIdx) && isSame(curr, nIdx)) {
          visited.add(nIdx);
          queue.push(nIdx);
        }
      }
    }

    clusters.push({
      type: rootRune.type,
      level: rootRune.level,
      indices: currentCluster,
    });
  });

  return clusters;
};

export const createInitialGrid = (): GridState => {
  const grid: GridState = [];
  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    const x = i % GRID_SIZE;
    const y = Math.floor(i / GRID_SIZE);
    const forbidden = new Set<RuneType>();
    if (x >= 2 && grid[i - 1].rune && grid[i - 2].rune && grid[i - 1].rune!.type === grid[i - 2].rune!.type) {
      forbidden.add(grid[i - 1].rune!.type);
    }
    if (
      y >= 2 &&
      grid[i - GRID_SIZE].rune &&
      grid[i - 2 * GRID_SIZE].rune &&
      grid[i - GRID_SIZE].rune!.type === grid[i - 2 * GRID_SIZE].rune!.type
    ) {
      forbidden.add(grid[i - GRID_SIZE].rune!.type);
    }
    const available = RUNE_TYPES.filter(type => !forbidden.has(type));
    grid.push({
      id: i,
      x,
      y,
      rune: {
        ...generateRandomRune(),
        type: available[Math.floor(Math.random() * available.length)],
      },
    });
  }
  return grid;
};

/** 計算單輪重力下落與頂部補齊（Phase C）。 */
export const applyGravity = (activeGrid: GridState): GravityStepResult => {
  const gridAfterGravity = [...activeGrid];
  let applied = false;
  const spawned: Rune[] = [];

  for (let col = 0; col < GRID_SIZE; col++) {
    const runesInColumn: Rune[] = [];
    for (let row = 0; row < GRID_SIZE; row++) {
      const idx = row * GRID_SIZE + col;
      if (gridAfterGravity[idx].rune !== null) {
        runesInColumn.push(gridAfterGravity[idx].rune!);
      }
    }
    const emptyCount = GRID_SIZE - runesInColumn.length;
    if (!emptyCount) continue;

    applied = true;

    // Refill logic (Phase C)
    const newRunes: Rune[] = [];
    for (let k = 0; k < emptyCount; k++) {
      const r = generateRandomRune(true);
      spawned.push(r);
      newRunes.push(r);
    }

    const finalColumn = [...newRunes, ...runesInColumn];
    for (let row = 0; row < GRID_SIZE; row++) {
      const idx = row * GRID_SIZE + col;
      const rune = finalColumn[row];
      const previousRow = rune?.isNew
        ? -1
        : Math.floor(activeGrid.findIndex(cell => cell.rune?.id === rune?.id) / GRID_SIZE);
      gridAfterGravity[idx] = {
        ...gridAfterGravity[idx],
        rune: rune ? { ...rune, fallRows: row - previousRow } : null,
      };
    }
  }

  return { grid: gridAfterGravity, applied, spawned };
};

/** 依連線分組結算消除、合成升級與 Lv5 全行列爆破。 */
export const resolveMatchClusters = (
  activeGrid: GridState,
  clusters: readonly MatchCluster[],
): ResolveClustersResult => {
  const gridWithMerges = [...activeGrid];
  let gainedScore = 0;
  let hasHighLevelUpgrade = false;
  let hasLv5Blast = false;
  const statsUpdates: RuneMatrixUpdate[] = [];

  for (const cluster of clusters) {
    // --- 特殊規則：Lv5 觸發行列消除 ---
    if (cluster.level === RuneLevel.Blade) {
      hasLv5Blast = true;
      hasHighLevelUpgrade = true; // Play fancy sound

      // 找出涉及的行與列
      const involvedRows = new Set<number>();
      const involvedCols = new Set<number>();

      cluster.indices.forEach(idx => {
        involvedRows.add(Math.floor(idx / GRID_SIZE));
        involvedCols.add(idx % GRID_SIZE);
      });

      // 判斷消除方向
      const rowsArr = Array.from(involvedRows);
      const colsArr = Array.from(involvedCols);

      const isHorizontal = rowsArr.length === 1;
      const isVertical = colsArr.length === 1;

      const indicesToBlast = new Set<number>();

      if (isHorizontal) {
        const r = rowsArr[0];
        for (let c = 0; c < GRID_SIZE; c++) indicesToBlast.add(r * GRID_SIZE + c);
      } else if (isVertical) {
        const c = colsArr[0];
        for (let r = 0; r < GRID_SIZE; r++) indicesToBlast.add(r * GRID_SIZE + c);
      } else {
        rowsArr.forEach(r => {
          for (let c = 0; c < GRID_SIZE; c++) indicesToBlast.add(r * GRID_SIZE + c);
        });
        colsArr.forEach(c => {
          for (let r = 0; r < GRID_SIZE; r++) indicesToBlast.add(r * GRID_SIZE + c);
        });
      }

      // 執行消除並計分
      gainedScore += LV5_BONUS_SCORE;
      gainedScore += indicesToBlast.size;

      indicesToBlast.forEach(idx => {
        gridWithMerges[idx] = { ...gridWithMerges[idx], rune: null };
      });
    } else {
      // --- 一般規則：Lv1-4 合成 ---
      const sortedIndices = [...cluster.indices].sort((a, b) => a - b);

      const count = sortedIndices.length;
      const upgradeIndices = sortedIndices.slice(1, count - 1);
      const removeIndices = [sortedIndices[0], sortedIndices[count - 1]];

      const nextLevel = Math.min(cluster.level + 1, RuneLevel.Blade) as RuneLevel;
      if (nextLevel >= RuneLevel.Tome) hasHighLevelUpgrade = true;

      gainedScore += SCORE_TABLE[cluster.level] * count;

      upgradeIndices.forEach(() => {
        statsUpdates.push({ type: cluster.type, level: nextLevel });
      });

      upgradeIndices.forEach(idx => {
        gridWithMerges[idx] = {
          ...gridWithMerges[idx],
          rune: {
            id: crypto.randomUUID(),
            type: cluster.type,
            level: nextLevel,
            justMerged: true,
          },
        };
      });

      removeIndices.forEach(idx => {
        gridWithMerges[idx] = { ...gridWithMerges[idx], rune: null };
      });
    }
  }

  return {
    grid: gridWithMerges,
    gainedScore,
    hasHighLevelUpgrade,
    hasLv5Blast,
    statsUpdates,
  };
};

// Helper: 依 index 取得內部鄰格（不會超界）
export const getInnerNeighbors = (id: number): number[] => {
  const x = id % GRID_SIZE;
  const y = Math.floor(id / GRID_SIZE);
  const neighbors: number[] = [];
  // 內側鄰格是指朝向棋盤中心的相鄰兩格（角落只有 2 個內側鄰格）
  if (x === 0) {
    // left column -> right is inner
    neighbors.push(id + 1);
  } else if (x === GRID_SIZE - 1) {
    // right column -> left is inner
    neighbors.push(id - 1);
  }
  if (y === 0) {
    // top row -> down is inner
    neighbors.push(id + GRID_SIZE);
  } else if (y === GRID_SIZE - 1) {
    // bottom row -> up is inner
    neighbors.push(id - GRID_SIZE);
  }
  // 角落情形會回傳兩個數（上/左 之類）
  return neighbors.filter(n => n >= 0 && n < GRID_SIZE * GRID_SIZE);
};

/** 清除下落／合成等過場動畫旗標。 */
export const clearTransientRuneFlags = (grid: GridState, includeMerged = false): GridState =>
  grid.map(cell => ({
    ...cell,
    rune: cell.rune
      ? includeMerged
        ? { ...cell.rune, justMerged: false, isNew: false, fallRows: 0 }
        : { ...cell.rune, isNew: false, fallRows: 0 }
      : null,
  }));

/** 戰術重洗：隨機打亂盤面現有符文並補滿空位。 */
export const shuffleGridRunes = (grid: GridState): GridState => {
  const currentRunes = grid.map(cell => cell.rune).filter((r): r is Rune => r !== null);
  for (let i = currentRunes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [currentRunes[i], currentRunes[j]] = [currentRunes[j], currentRunes[i]];
  }
  while (currentRunes.length < GRID_SIZE * GRID_SIZE) {
    currentRunes.push(generateRandomRune());
  }
  return grid.map((cell, index) => ({
    ...cell,
    rune: { ...currentRunes[index], isNew: false, justMerged: false },
  }));
};

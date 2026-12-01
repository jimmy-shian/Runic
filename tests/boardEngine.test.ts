import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGravity,
  createInitialStats,
  getInnerNeighbors,
  incrementRuneMatrix,
  resolveMatchClusters,
} from '../src/game/boardEngine';
import { resolveDragTarget } from '../src/game/dragTarget';
import { GRID_SIZE, LV5_BONUS_SCORE, SCORE_TABLE } from '../constants';
import { GridState, RuneLevel, RuneType } from '../types';

const makeGrid = (): GridState =>
  Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, id) => ({
    id,
    x: id % GRID_SIZE,
    y: Math.floor(id / GRID_SIZE),
    rune: {
      id: `r-${id}`,
      type: Object.values(RuneType)[(id % GRID_SIZE + Math.floor(id / GRID_SIZE) * 2) % 5],
      level: RuneLevel.Drop,
    },
  }));

test('incrementRuneMatrix updates counts immutably and handles empty updates', () => {
  const initial = createInitialStats();
  assert.equal(incrementRuneMatrix(initial, []), initial);

  const updated = incrementRuneMatrix(initial, [
    { type: RuneType.Fire, level: RuneLevel.Gem },
    { type: RuneType.Fire, level: RuneLevel.Gem },
    { type: RuneType.Water, level: RuneLevel.Blade },
  ]);

  assert.notEqual(updated, initial);
  assert.equal(initial[RuneType.Fire][RuneLevel.Gem], 0);
  assert.equal(updated[RuneType.Fire][RuneLevel.Gem], 2);
  assert.equal(updated[RuneType.Water][RuneLevel.Blade], 1);
  assert.equal(updated[RuneType.Wood][RuneLevel.Drop], 0);
});

test('applyGravity collapses empty slots, spawns Lv1 runes, and computes fallRows', () => {
  const fullGrid = makeGrid();
  const noop = applyGravity(fullGrid);
  assert.equal(noop.applied, false);
  assert.equal(noop.spawned.length, 0);

  const gapped = makeGrid();
  // 清空第 0 欄最底部兩格（row 4, row 5）
  gapped[4 * GRID_SIZE].rune = null;
  gapped[5 * GRID_SIZE].rune = null;

  const result = applyGravity(gapped);
  assert.equal(result.applied, true);
  assert.equal(result.spawned.length, 2);
  assert.ok(result.spawned.every(r => r.level === RuneLevel.Drop && r.isNew));
  assert.equal(result.grid[5 * GRID_SIZE].rune?.id, 'r-18'); // 原 row 3 下落 2 格到 row 5
  assert.equal(result.grid[5 * GRID_SIZE].rune?.fallRows, 2);
  assert.equal(result.grid[0].rune?.isNew, true);
  assert.equal(result.grid[0].rune?.fallRows, 1); // previousRow=-1 -> row 0
  assert.equal(result.grid[GRID_SIZE].rune?.fallRows, 2); // previousRow=-1 -> row 1
});

test('resolveMatchClusters upgrades Lv1-4 clusters and blasts full lines for Lv5', () => {
  const grid = makeGrid();
  const resolved = resolveMatchClusters(grid, [
    { type: RuneType.Fire, level: RuneLevel.Drop, indices: [0, 1, 2] },
  ]);
  assert.equal(resolved.hasLv5Blast, false);
  assert.equal(resolved.gainedScore, SCORE_TABLE[RuneLevel.Drop] * 3);
  assert.equal(resolved.grid[0].rune, null);
  assert.equal(resolved.grid[2].rune, null);
  assert.equal(resolved.grid[1].rune?.type, RuneType.Fire);
  assert.equal(resolved.grid[1].rune?.level, RuneLevel.Gem);
  assert.equal(resolved.grid[1].rune?.justMerged, true);
  assert.deepEqual(resolved.statsUpdates, [{ type: RuneType.Fire, level: RuneLevel.Gem }]);

  // Lv5 橫向消除整列
  const lv5Grid = makeGrid();
  const blast = resolveMatchClusters(lv5Grid, [
    { type: RuneType.Lightning, level: RuneLevel.Blade, indices: [6, 7, 8] },
  ]);
  assert.equal(blast.hasLv5Blast, true);
  assert.equal(blast.hasHighLevelUpgrade, true);
  assert.equal(blast.gainedScore, LV5_BONUS_SCORE + GRID_SIZE);
  for (let c = 0; c < GRID_SIZE; c++) {
    assert.equal(blast.grid[6 + c].rune, null);
  }
  assert.notEqual(blast.grid[0].rune, null);
});

test('getInnerNeighbors returns inward neighbors for corners, edges, and empty for interior', () => {
  assert.deepEqual(getInnerNeighbors(0).sort((a, b) => a - b), [1, 6]);
  assert.deepEqual(getInnerNeighbors(5).sort((a, b) => a - b), [4, 11]);
  assert.deepEqual(getInnerNeighbors(35).sort((a, b) => a - b), [29, 34]);
  assert.deepEqual(getInnerNeighbors(2), [8]);
  assert.deepEqual(getInnerNeighbors(14), []);
});

test('resolveDragTarget resolves neighbor swaps and outer void zones with fullscreen thresholds', () => {
  const cellSize = { width: 100, height: 100 };
  // 低於 30% 不觸發
  assert.deepEqual(resolveDragTarget(7, { x: 25, y: 0 }, cellSize, false), { target: null, voidZone: null });
  // 盤內向右拖曳
  assert.deepEqual(resolveDragTarget(7, { x: 40, y: 10 }, cellSize, false), { target: 8, voidZone: null });
  // 邊界往外拖曳：非全螢幕 0.46 不觸發，全螢幕 0.46 觸發
  assert.deepEqual(resolveDragTarget(0, { x: -46, y: 0 }, cellSize, false), { target: null, voidZone: null });
  assert.deepEqual(resolveDragTarget(0, { x: -46, y: 0 }, cellSize, true), { target: null, voidZone: 'left-0' });
  assert.deepEqual(resolveDragTarget(0, { x: 0, y: -55 }, cellSize, false), { target: null, voidZone: 'top-1' });
  assert.deepEqual(resolveDragTarget(35, { x: 60, y: 0 }, cellSize, false), { target: null, voidZone: 'right-5' });
  assert.deepEqual(resolveDragTarget(35, { x: 0, y: 60 }, cellSize, false), { target: null, voidZone: 'bottom-6' });
});

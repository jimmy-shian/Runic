import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGravity,
  createInitialStats,
  getInnerNeighbors,
  incrementRuneMatrix,
  resolveMatchClusters,
} from '../src/game/boardEngine';
import {
  computeEndlessComboMult100,
  computeEndlessMultiMult100,
  computeEndlessShapeMult100,
  ENDLESS_SCORING_CONFIG,
} from '../src/game/scoring';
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
  assert.equal(resolved.gainedScore, 3);
  assert.equal(resolved.grid[0].rune, null);
  assert.equal(resolved.grid[2].rune, null);
  assert.equal(resolved.grid[1].rune?.type, RuneType.Fire);
  assert.equal(resolved.grid[1].rune?.level, RuneLevel.Gem);
  assert.equal(resolved.grid[1].rune?.justMerged, true);
  assert.deepEqual(resolved.statsUpdates, [{ type: RuneType.Fire, level: RuneLevel.Gem }]);
  assert.deepEqual(resolved.lv5ProducedCells, []);
  assert.equal(resolved.popups.reduce((s, p) => s + p.score, 0), resolved.gainedScore);

  const lv4Grid = makeGrid();
  [0, 1, 2].forEach(id => {
    lv4Grid[id].rune = { id: `lv4-${id}`, type: RuneType.Water, level: RuneLevel.Tome };
  });
  const produceLv5 = resolveMatchClusters(lv4Grid, [
    { type: RuneType.Water, level: RuneLevel.Tome, indices: [0, 1, 2] },
  ]);
  assert.equal(produceLv5.hasLv5Blast, false);
  assert.equal(produceLv5.gainedScore, 15);
  assert.equal(produceLv5.grid[1].rune?.level, RuneLevel.Blade);
  assert.deepEqual(produceLv5.lv5ProducedCells, [1]);

  const lv5Grid = makeGrid();
  [6, 7, 8].forEach(id => {
    lv5Grid[id].rune = { id: `lv5-${id}`, type: RuneType.Lightning, level: RuneLevel.Blade };
  });
  const blast = resolveMatchClusters(lv5Grid, [
    { type: RuneType.Lightning, level: RuneLevel.Blade, indices: [6, 7, 8] },
  ]);
  assert.equal(blast.hasLv5Blast, true);
  assert.equal(blast.hasHighLevelUpgrade, true);
  assert.equal(blast.gainedScore, 68);
  assert.deepEqual(blast.blastRows, [1]);
  assert.deepEqual(blast.blastCols, []);
  for (let c = 0; c < GRID_SIZE; c++) {
    assert.equal(blast.grid[6 + c].rune, null);
  }
  assert.notEqual(blast.grid[0].rune, null);
  assert.equal(blast.popups.reduce((s, p) => s + p.score, 0), blast.gainedScore);
});

test('endless fixed-point scoring scales length, multi-clear, combo, and Lv5 collateral/overlap accurately', () => {
  assert.equal(LV5_BONUS_SCORE, 10);
  assert.equal(ENDLESS_SCORING_CONFIG.lv5BlastBase, 50);
  assert.equal(computeEndlessShapeMult100(3), 100);
  assert.equal(computeEndlessShapeMult100(4), 115);
  assert.equal(computeEndlessShapeMult100(5), 130);
  assert.equal(computeEndlessShapeMult100(6), 145);
  assert.equal(computeEndlessShapeMult100(7), 160);
  assert.equal(computeEndlessShapeMult100(9), 160);
  assert.equal(computeEndlessMultiMult100(1), 100);
  assert.equal(computeEndlessMultiMult100(2), 110);
  assert.equal(computeEndlessMultiMult100(6), 150);
  assert.equal(computeEndlessMultiMult100(9), 150);
  assert.equal(computeEndlessComboMult100(1), 100);
  assert.equal(computeEndlessComboMult100(2), 120);
  assert.equal(computeEndlessComboMult100(6), 200);
  assert.equal(computeEndlessComboMult100(10), 200);

  const g4 = makeGrid();
  const res4 = resolveMatchClusters(g4, [
    { type: RuneType.Fire, level: RuneLevel.Drop, indices: [0, 1, 2, 3] },
  ]);
  assert.equal(res4.gainedScore, 5);

  const g5 = makeGrid();
  const res5 = resolveMatchClusters(g5, [
    { type: RuneType.Wood, level: RuneLevel.Crystal, indices: [0, 1, 2, 3, 4] },
  ]);
  assert.equal(res5.gainedScore, 20);

  const gMulti = makeGrid();
  const resMulti = resolveMatchClusters(
    gMulti,
    [
      { type: RuneType.Fire, level: RuneLevel.Gem, indices: [0, 1, 2] },
      { type: RuneType.Water, level: RuneLevel.Crystal, indices: [6, 7, 8] },
    ],
    3,
  );
  assert.equal(resMulti.multiMult100, 110);
  assert.equal(resMulti.comboMult100, 140);
  assert.equal(resMulti.gainedScore, 23);
  assert.equal(resMulti.popups.length, 2);
  assert.equal(resMulti.popups.reduce((s, p) => s + p.score, 0), 23);

  const gCollateral = makeGrid();
  [6, 7, 8, 9].forEach(id => {
    gCollateral[id].rune = { id: `c5-${id}`, type: RuneType.Fire, level: RuneLevel.Blade };
  });
  gCollateral[10].rune = { id: 'c-lv4', type: RuneType.Water, level: RuneLevel.Tome };
  gCollateral[11].rune = { id: 'c-lv5-other', type: RuneType.Earth, level: RuneLevel.Blade };
  const resCollateral = resolveMatchClusters(gCollateral, [
    { type: RuneType.Fire, level: RuneLevel.Blade, indices: [6, 7, 8, 9] },
  ]);
  assert.equal(resCollateral.gainedScore, 90);

  const gOverlap = makeGrid();
  [6, 7, 8].forEach(id => {
    gOverlap[id].rune = { id: `h5-${id}`, type: RuneType.Fire, level: RuneLevel.Blade };
  });
  [21, 27, 33].forEach(id => {
    gOverlap[id].rune = { id: `v5-${id}`, type: RuneType.Water, level: RuneLevel.Blade };
  });
  const resOverlap = resolveMatchClusters(gOverlap, [
    { type: RuneType.Fire, level: RuneLevel.Blade, indices: [6, 7, 8] },
    { type: RuneType.Water, level: RuneLevel.Blade, indices: [21, 27, 33] },
  ]);
  assert.equal(resOverlap.blastCells.length, 11);
  assert.equal(resOverlap.gainedScore, 146);
  assert.equal(resOverlap.popups.reduce((s, p) => s + p.score, 0), 146);

  const gPhaseOrder = makeGrid();
  [0, 6, 12].forEach(id => {
    gPhaseOrder[id].rune = { id: `m4-${id}`, type: RuneType.Wood, level: RuneLevel.Tome };
  });
  [8, 9, 10].forEach(id => {
    gPhaseOrder[id].rune = { id: `b5-${id}`, type: RuneType.Lightning, level: RuneLevel.Blade };
  });
  const resPhaseOrder = resolveMatchClusters(gPhaseOrder, [
    { type: RuneType.Lightning, level: RuneLevel.Blade, indices: [8, 9, 10] },
    { type: RuneType.Wood, level: RuneLevel.Tome, indices: [0, 6, 12] },
  ]);
  assert.equal(resPhaseOrder.grid[6].rune, null);
  assert.deepEqual(resPhaseOrder.lv5ProducedCells, []);
  assert.equal(resPhaseOrder.gainedScore, 100);

  const gEmptyBlastCell = makeGrid();
  [6, 7, 8].forEach(id => {
    gEmptyBlastCell[id].rune = { id: `e5-${id}`, type: RuneType.Fire, level: RuneLevel.Blade };
  });
  gEmptyBlastCell[10].rune = null;
  const resWithEmpty = resolveMatchClusters(
    gEmptyBlastCell,
    [{ type: RuneType.Fire, level: RuneLevel.Blade, indices: [6, 7, 8] }],
    6,
  );
  assert.equal(resWithEmpty.gainedScore, 130);

  const gSeven = makeGrid();
  const resSeven = resolveMatchClusters(gSeven, [
    { type: RuneType.Earth, level: RuneLevel.Tome, indices: [0, 1, 2, 3, 4, 5, 11] },
  ]);
  assert.equal(resSeven.gainedScore, 56);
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

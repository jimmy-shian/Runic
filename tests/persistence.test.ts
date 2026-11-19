import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { clearRunicSave, loadRunicSave, saveRunicSave, SAVE_KEY } from '../src/lib/saveState';
import { createInitialGrid, useGameLogic } from '../hooks/useGameLogic';
import { RuneLevel, RuneType } from '../types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// Node 測試環境沒有 localStorage：建立符合規格的 stub 供本測試使用
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

const installStorage = (): MemoryStorage => {
  const storage = new MemoryStorage();
  (globalThis as any).localStorage = storage;
  return storage;
};

const removeStorage = (): void => {
  delete (globalThis as any).localStorage;
};

const essence = (grid: { rune: { id: string; type: RuneType; level: number } | null }[]) =>
  grid.map(cell => (cell.rune ? { id: cell.rune.id, type: cell.rune.type, level: cell.rune.level } : null));

test('save → load round-trip preserves state and strips transient flags; clear empties the record', () => {
  const storage = installStorage();
  try {
    assert.equal(loadRunicSave(), null);

    const grid = createInitialGrid();
    const counters = {
      [RuneType.Fire]: { [RuneLevel.Drop]: 3 },
    } as any;
    saveRunicSave({ grid, score: 123, moves: 7, runeStats: counters, collection: counters });

    const loaded = loadRunicSave();
    assert.ok(loaded);
    assert.equal(loaded!.score, 123);
    assert.equal(loaded!.moves, 7);
    assert.equal(loaded!.grid.length, 36);
    assert.deepEqual(essence(loaded!.grid), essence(grid));
    assert.equal(loaded!.collection[RuneType.Fire][RuneLevel.Drop], 3);
    assert.equal(loaded!.collection[RuneType.Water][RuneLevel.Gem], 0);

    // 過場動畫旗標不得被保存（還原時應被剝除）
    const transientGrid = grid.map((cell, i) =>
      i === 0 ? { ...cell, rune: { ...cell.rune!, isNew: true, justMerged: true, fallRows: 3 } } : cell
    );
    saveRunicSave({ grid: transientGrid, score: 5, moves: 2, runeStats: counters, collection: counters });
    const reloaded = loadRunicSave()!;
    assert.equal(reloaded.grid[0].rune!.isNew, undefined);
    assert.equal(reloaded.grid[0].rune!.justMerged, undefined);
    assert.equal(reloaded.grid[0].rune!.fallRows, undefined);

    // 損壞資料 → 視同無紀錄
    storage.setItem(SAVE_KEY, '{not-json');
    assert.equal(loadRunicSave(), null);

    clearRunicSave();
    assert.equal(loadRunicSave(), null);
    assert.equal(storage.getItem(SAVE_KEY), null);
  } finally {
    removeStorage();
  }
});

test('hook restores the last settled board on remount; resetGame is the only path that clears the record', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const storage = installStorage();
  let game: ReturnType<typeof useGameLogic>;
  const Probe = () => {
    game = useGameLogic(() => {});
    return null;
  };
  let renderer: ReturnType<typeof create>;
  const originalRandom = Math.random;
  try {
    Math.random = () => 0;
    await act(async () => {
      renderer = create(React.createElement(Probe));
    });
  } finally {
    Math.random = originalRandom;
  }

  // 完成一步有效移動，讓分數／步數／圖鑑產生變化
  await act(async () => game.handleInteraction(2, 3));
  await act(async () => context.mock.timers.tick(200));
  for (let round = 0; round < 100 && game.isProcessing; round++) {
    await act(async () => context.mock.timers.tick(1000));
  }
  assert.equal(game.isProcessing, false);
  assert.ok(game.score > 0);
  assert.equal(game.moves, 1);

  // 節流 500ms 後寫入本機紀錄
  await act(async () => context.mock.timers.tick(600));
  assert.ok(storage.getItem(SAVE_KEY));
  const savedJson = JSON.parse(storage.getItem(SAVE_KEY)!);
  assert.equal(savedJson.score, game.score);
  assert.equal(savedJson.moves, game.moves);

  // 模擬「完整關閉後重開」：重新掛載 hook，應還原上次的版面與進度
  let restored: ReturnType<typeof useGameLogic>;
  const Probe2 = () => {
    restored = useGameLogic(() => {});
    return null;
  };
  let renderer2: ReturnType<typeof create>;
  await act(async () => {
    renderer2 = create(React.createElement(Probe2));
  });
  assert.equal(restored.score, game.score);
  assert.equal(restored.moves, game.moves);
  assert.deepEqual(essence(restored.grid), essence(game.grid));
  assert.deepEqual(restored.collection, game.collection);
  assert.deepEqual(restored.runeStats, game.runeStats);
  await act(async () => renderer2.unmount());

  // 重置：紀錄檔被清除，回到全新棋局
  await act(async () => game.resetGame());
  assert.equal(storage.getItem(SAVE_KEY), null);
  await act(async () => context.mock.timers.tick(600));
  const afterReset = loadRunicSave();
  assert.ok(afterReset);
  assert.equal(afterReset.score, 0);
  assert.equal(afterReset.moves, 0);
  assert.equal(afterReset.collection[RuneType.Fire][RuneLevel.Gem], 0);

  await act(async () => renderer.unmount());
});

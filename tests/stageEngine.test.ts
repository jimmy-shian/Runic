import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMulberry32, deriveDropSeed } from '../src/game/deterministicRng';
import {
  compareStageRecords,
  computeBadgeId,
  computeStageStars,
  computeStageTotalScore,
  evaluateStageGoals,
  getStageById,
  STAGES,
} from '../src/game/stageCatalog';
import {
  applyStageGravity,
  BORDER_CELL_INDICES,
  classifyMoveRhythm,
  createStageInitialGrid,
  createStageState,
  decodeStageAction,
  encodeStageAction,
  formatRhythmBar,
  replayStageActions,
  resolveStageWave,
  simulateStageMove,
  STAGE_ACTION_COUNT,
  validateStageActionOnGrid,
} from '../src/game/stageEngine';
import {
  clearStageStorage,
  getStageProgressSummary,
  isStageMainlineUnlocked,
  loadActiveStageRun,
  loadStageStorage,
  recordStageClear,
  saveActiveStageRun,
  saveStageStorage,
  STAGE_STORAGE_KEY,
} from '../src/lib/stageStorage';
import { GRID_SIZE } from '../constants';
import { GridState, RuneLevel, RuneType } from '../types';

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

const makeBlankGrid = (): GridState =>
  Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, id) => ({
    id,
    x: id % GRID_SIZE,
    y: Math.floor(id / GRID_SIZE),
    rune: null,
  }));

test('Mulberry32 deterministic PRNG produces bit-exact sequence and supports state resumption', () => {
  const rngA = createMulberry32(101012);
  const seqA = [rngA.nextUint32(), rngA.nextUint32(), rngA.nextUint32()];
  const midState = rngA.getState();
  const tailA = [rngA.nextUint32(), rngA.nextUint32()];

  // 同種子完全一致
  const rngB = createMulberry32(101012);
  assert.deepEqual([rngB.nextUint32(), rngB.nextUint32(), rngB.nextUint32()], seqA);

  // 從中斷 state 還原完全無漂移
  const rngResumed = createMulberry32(midState);
  assert.deepEqual([rngResumed.nextUint32(), rngResumed.nextUint32()], tailA);

  // deriveDropSeed 符合無號 32-bit XOR
  assert.equal(deriveDropSeed(101012), (101012 ^ 0x9e3779b9) >>> 0);
});

test('all 80 stage actions round-trip encode/decode and reject invalid actions', () => {
  assert.equal(BORDER_CELL_INDICES.length, 20);
  const seen = new Set<number>();

  for (let actionId = 0; actionId < STAGE_ACTION_COUNT; actionId++) {
    const decoded = decodeStageAction(actionId);
    assert.ok(decoded, `action ${actionId} should decode`);
    const reencoded = encodeStageAction(decoded);
    assert.equal(reencoded, actionId, `action ${actionId} round-trip mismatch`);
    seen.add(reencoded);

    if (decoded.kind === 'swap') {
      // 交換對調前後順序須編出同一個 actionId
      assert.equal(encodeStageAction({ kind: 'swap', from: decoded.to, to: decoded.from }), actionId);
    }
  }
  assert.equal(seen.size, 80);

  // 非法動作應回傳 -1 或 null
  assert.equal(decodeStageAction(-1), null);
  assert.equal(decodeStageAction(80), null);
  assert.equal(encodeStageAction({ kind: 'swap', from: 0, to: 7 }), -1); // 斜向
  assert.equal(encodeStageAction({ kind: 'swap', from: 5, to: 6 }), -1); // 跨列
  assert.equal(encodeStageAction({ kind: 'discard', index: 14 }), -1); // 內格不可銷毀
});

test('all 8 official stages have zero initial matches and honor presetCells', () => {
  assert.equal(STAGES.length, 8);
  for (const stage of STAGES) {
    const init = createStageInitialGrid(stage);
    assert.equal(init.grid.length, 36);
    assert.equal(init.hasInitialMatch, false, `Stage S${stage.id} must have no initial matches`);

    for (const preset of stage.presetCells) {
      const rune = init.grid[preset.index].rune;
      assert.ok(rune, `S${stage.id} preset cell ${preset.index} should exist`);
      assert.equal(rune.type, preset.type);
      assert.equal(rune.level, preset.level);
    }
  }
});

test('fixed-point scoring matches Core v1.1 for straight 5-match auto C2, Phase A/B Lv5 blast, and Lv5 discard', () => {
  // 1) 直線 5 連 Lv1：波 1 得 125 分（10*5*250/100），自動觸發 C2 三連 Lv2 得 floor((25*3*100*10*15+5000)/10000)=113 分，合計 238 分
  const grid5 = makeBlankGrid();
  for (let i = 0; i < 36; i++) {
    grid5[i].rune = {
      id: `g-${i}`,
      type: [RuneType.Water, RuneType.Wood, RuneType.Earth, RuneType.Lightning][(i + Math.floor(i / 6) * 2) % 4],
      level: RuneLevel.Drop,
    };
  }
  // 在 row 5 放 5 顆 Fire Lv1，但先讓 (0,5) 換位觸發直線 5 連
  for (const col of [0, 1, 2, 3, 4]) {
    grid5[5 * 6 + col].rune = { id: `f-${col}`, type: RuneType.Fire, level: RuneLevel.Drop };
  }
  const wave1 = resolveStageWave(
    grid5,
    [{ type: RuneType.Fire, level: RuneLevel.Drop, indices: [30, 31, 32, 33, 34] }],
    1,
    100,
    1,
  );
  assert.equal(wave1.waveScore, 125);
  assert.equal(wave1.statsUpdates.length, 3);
  assert.equal(wave1.bigShapeCount, 1);

  const wave2 = resolveStageWave(
    wave1.grid,
    [{ type: RuneType.Fire, level: RuneLevel.Gem, indices: [31, 32, 33] }],
    2,
    wave1.nextRuneSeq,
    1,
  );
  assert.equal(wave2.waveScore, 113);
  assert.equal(wave1.waveScore + wave2.waveScore, 238);
  assert.equal(wave2.grid[32].rune?.level, RuneLevel.Crystal);

  // 2) 同波「普通合成 + Lv5 爆破」：階段 A 先計分記次寫盤，階段 B 爆破清空且保留階段 A 統計與分數
  const mixGrid = makeBlankGrid();
  for (let i = 0; i < 36; i++) {
    mixGrid[i].rune = { id: `m-${i}`, type: RuneType.Earth, level: RuneLevel.Drop };
  }
  // row 0: Lv5 橫向 3 連 -> 爆破整列 0..5（6 格）
  for (const idx of [0, 1, 2]) {
    mixGrid[idx].rune = { id: `b-${idx}`, type: RuneType.Lightning, level: RuneLevel.Blade };
  }
  // col 5: Fire Lv1 3 連在 5, 11, 17（升階在 11，但 5 在 row 0 會被爆破）
  // 改放在 0..2 與 3, 9, 15（升階在 9，3 被階段 B 清空，兩組不相重疊於升階格；另測穿過升階格：col 3 的 3, 9, 15 vs col 4）
  // 測穿過階段 A 升階格：row 0 是 Lv5 橫向 0,1,2（爆破 0..5），再放 row 0 的 3,4,5 改用 Fire Lv1 3 連（升階格 4 正好在爆破路徑上）
  for (const idx of [3, 4, 5]) {
    mixGrid[idx].rune = { id: `f2-${idx}`, type: RuneType.Fire, level: RuneLevel.Drop };
  }
  const mixWave = resolveStageWave(
    mixGrid,
    [
      { type: RuneType.Fire, level: RuneLevel.Drop, indices: [3, 4, 5] },
      { type: RuneType.Lightning, level: RuneLevel.Blade, indices: [0, 1, 2] },
    ],
    1,
    200,
    8,
  );
  // 階段 A: 10*3*100 = 3000; 階段 B: (400 + 30*6)*100 = 58000; 總和 61000
  // M=2 -> MultiMult10=14, C=1 -> ComboMult10=10
  // floor((61000 * 14 * 10 + 5000) / 10000) = floor(8545000 / 10000) = 854
  assert.equal(mixWave.waveScore, 854);
  assert.equal(mixWave.statsUpdates.length, 1);
  assert.deepEqual(mixWave.statsUpdates[0], { type: RuneType.Fire, level: RuneLevel.Gem });
  assert.equal(mixWave.grid[4].rune, null); // 階段 B 爆破清空了階段 A 升階的 4 號格
  assert.equal(mixWave.lv5BlastCount, 1);

  // 3) 邊界銷毀：同色同級交換無效；銷毀 Lv5 得 +50 分並計入單步最高分
  const s1 = getStageById(1)!;
  const st = createStageState(s1);
  // 強制 0 與 1 同色同級
  st.grid[0] = { ...st.grid[0], rune: { id: 'same-a', type: RuneType.Fire, level: RuneLevel.Drop } };
  st.grid[1] = { ...st.grid[1], rune: { id: 'same-b', type: RuneType.Fire, level: RuneLevel.Drop } };
  const swapAction01 = encodeStageAction({ kind: 'swap', from: 0, to: 1 });
  assert.equal(validateStageActionOnGrid(st.grid, swapAction01).valid, false);
  const invalidSwap = simulateStageMove(st, swapAction01);
  assert.equal(invalidSwap.valid, false);
  assert.equal(invalidSwap.errorReason, 'identical_swap');

  // 放一顆 Lv5 在外框格 0 並銷毀
  st.grid[0] = { ...st.grid[0], rune: { id: 'blade-0', type: RuneType.Lightning, level: RuneLevel.Blade } };
  const discard0 = encodeStageAction({ kind: 'discard', index: 0 });
  const discardRes = simulateStageMove(st, discard0);
  assert.equal(discardRes.valid, true);
  assert.ok(discardRes.stepSummary.stepScore >= 50);
  assert.equal(discardRes.state.metrics.discardsUsed, 1);
  assert.equal(discardRes.state.metrics.maxSingleMoveScore, discardRes.stepSummary.stepScore);
});

test('Wordle rhythm tiers, star ratings, record comparison, and 7-tier badge priority match spec', () => {
  assert.equal(
    formatRhythmBar([
      classifyMoveRhythm({ stepScore: 0, stepCombo: 0, maxClusterCount: 0, maxMulti: 0, maxProducedLevel: 0, lv5Blasts: 0 }),
      classifyMoveRhythm({ stepScore: 30, stepCombo: 1, maxClusterCount: 3, maxMulti: 1, maxProducedLevel: 2, lv5Blasts: 0 }),
      classifyMoveRhythm({ stepScore: 70, stepCombo: 1, maxClusterCount: 4, maxMulti: 1, maxProducedLevel: 2, lv5Blasts: 0 }),
      classifyMoveRhythm({ stepScore: 210, stepCombo: 1, maxClusterCount: 3, maxMulti: 1, maxProducedLevel: 2, lv5Blasts: 0 }),
      classifyMoveRhythm({ stepScore: 90, stepCombo: 1, maxClusterCount: 3, maxMulti: 1, maxProducedLevel: 4, lv5Blasts: 0 }),
    ]),
    '⬜🟦🟩🟨🟪',
  );

  const s1 = getStageById(1)!;
  assert.equal(computeStageStars(s1, 7), 3);
  assert.equal(computeStageStars(s1, 12), 2);
  assert.equal(computeStageStars(s1, 18), 1);
  assert.equal(computeStageStars(s1, 19), 0);
  assert.equal(computeStageTotalScore(s1, 7, 1500), 1500 + 11 * 50);

  // 勝負排序：步數少 > 分數高 > 單步最高
  assert.equal(
    compareStageRecords(
      { clearMoves: 6, clearScore: 1200, maxSingleMoveScore: 200 },
      { clearMoves: 7, clearScore: 2500, maxSingleMoveScore: 900 },
    ),
    1,
  );
  assert.equal(
    compareStageRecords(
      { clearMoves: 6, clearScore: 1500, maxSingleMoveScore: 200 },
      { clearMoves: 6, clearScore: 1400, maxSingleMoveScore: 900 },
    ),
    1,
  );
  assert.equal(
    compareStageRecords(
      { clearMoves: 6, clearScore: 1500, maxSingleMoveScore: 450 },
      { clearMoves: 6, clearScore: 1500, maxSingleMoveScore: 400 },
    ),
    1,
  );
  assert.equal(
    compareStageRecords(
      { clearMoves: 6, clearScore: 1500, maxSingleMoveScore: 450 },
      { clearMoves: 6, clearScore: 1500, maxSingleMoveScore: 450 },
    ),
    0,
  );

  // 七階稱號優先序
  assert.equal(
    computeBadgeId({ stars: 3, maxSingleMoveScore: 600, maxCombo: 5, bigMergeCount: 4, discardsUsed: 0 }, true),
    'rival_breaker',
  );
  assert.equal(
    computeBadgeId({ stars: 3, maxSingleMoveScore: 600, maxCombo: 5, bigMergeCount: 4, discardsUsed: 0 }, false),
    'step_master',
  );
  assert.equal(
    computeBadgeId({ stars: 2, maxSingleMoveScore: 500, maxCombo: 5, bigMergeCount: 4, discardsUsed: 0 }, false),
    'alchemy_burst',
  );
  assert.equal(
    computeBadgeId({ stars: 2, maxSingleMoveScore: 300, maxCombo: 5, bigMergeCount: 4, discardsUsed: 0 }, false),
    'over_300',
  );
  assert.equal(
    computeBadgeId({ stars: 2, maxSingleMoveScore: 250, maxCombo: 3, bigMergeCount: 4, discardsUsed: 0 }, false),
    'chain_mage',
  );
  assert.equal(
    computeBadgeId({ stars: 2, maxSingleMoveScore: 250, maxCombo: 2, bigMergeCount: 3, discardsUsed: 0 }, false),
    'multi_expert',
  );
  assert.equal(
    computeBadgeId({ stars: 1, maxSingleMoveScore: 100, maxCombo: 1, bigMergeCount: 0, discardsUsed: 0 }, false),
    'zero_discard',
  );
  assert.equal(
    computeBadgeId({ stars: 1, maxSingleMoveScore: 100, maxCombo: 1, bigMergeCount: 0, discardsUsed: 1 }, false),
    'none',
  );
});

test('stageStorage handles mainline sequential unlock, challenge skip-ahead, and zero-drift active run resume', () => {
  const storage = installStorage();
  try {
    let store = loadStageStorage();
    assert.equal(isStageMainlineUnlocked(1, store), true);
    assert.equal(isStageMainlineUnlocked(2, store), false);
    assert.equal(isStageMainlineUnlocked(5, store), false);

    // 1) 透過好友戰帖跳級通關 S5：保留最佳與星級，但 S2 與 S6 主線仍未解鎖
    const skipS5 = recordStageClear(store, {
      stageId: 5,
      clearMoves: 8,
      clearScore: 1350,
      maxSingleMoveScore: 420,
      maxCombo: 3,
      replayCode: 'RN1-R-TEST',
      viaChallenge: true,
    });
    store = skipS5.store;
    assert.equal(skipS5.isNewBest, true);
    assert.equal(skipS5.record.stars, 3);
    assert.equal(skipS5.record.clearedViaChallenge, true);
    assert.equal(skipS5.record.clearedMainline, false);
    assert.equal(isStageMainlineUnlocked(2, store), false);
    assert.equal(isStageMainlineUnlocked(6, store), false);

    // 2) 主線通關 S1：解鎖 S2
    const clearS1 = recordStageClear(store, {
      stageId: 1,
      clearMoves: 10,
      clearScore: 1300,
      maxSingleMoveScore: 280,
      maxCombo: 2,
      replayCode: 'RN1-R-S1A',
    });
    store = clearS1.store;
    assert.equal(clearS1.record.clearedMainline, true);
    assert.equal(isStageMainlineUnlocked(2, store), true);
    assert.equal(isStageMainlineUnlocked(3, store), false);

    // 更差成績不覆寫最佳紀錄
    const worseS1 = recordStageClear(store, {
      stageId: 1,
      clearMoves: 12,
      clearScore: 1800,
      maxSingleMoveScore: 400,
      maxCombo: 4,
      replayCode: 'RN1-R-S1B',
    });
    store = worseS1.store;
    assert.equal(worseS1.isNewBest, false);
    assert.equal(worseS1.record.bestMoves, 10);
    assert.equal(worseS1.record.bestReplayCode, 'RN1-R-S1A');

    saveStageStorage(store);
    const reloaded = loadStageStorage();
    const summary = getStageProgressSummary(reloaded);
    assert.equal(summary.clearedCount, 2);
    assert.equal(summary.totalStars, 5); // S1 2★ + S5 3★

    // 3) 進行中關卡中斷續玩零漂移驗證
    const s1 = getStageById(1)!;
    let runtime = createStageState(s1);
    const step1 = simulateStageMove(runtime, 0);
    assert.equal(step1.valid, true);
    runtime = step1.state;

    saveActiveStageRun({
      stageId: runtime.stageId,
      grid: runtime.grid,
      dropRngState: runtime.dropRngState,
      nextRuneSeq: runtime.nextRuneSeq,
      metrics: runtime.metrics,
      actions: runtime.actions,
      rhythm: runtime.rhythm,
      viaChallenge: false,
      rivalChallenge: null,
      savedAt: Date.now(),
    });

    const restoredRun = loadActiveStageRun();
    assert.ok(restoredRun);
    const continued = simulateStageMove(
      {
        stageId: restoredRun.stageId,
        grid: restoredRun.grid,
        dropRngState: restoredRun.dropRngState,
        nextRuneSeq: restoredRun.nextRuneSeq,
        metrics: restoredRun.metrics,
        actions: restoredRun.actions,
        rhythm: restoredRun.rhythm,
        cleared: false,
        failed: false,
      },
      1,
    );
    const direct = replayStageActions(1, [0, 1]);
    assert.equal(continued.valid, true);
    assert.equal(direct.valid, true);
    assert.equal(continued.state.metrics.score, direct.metrics.score);
    assert.equal(continued.state.dropRngState, direct.finalState!.dropRngState);
    assert.deepEqual(
      continued.state.grid.map(c => (c.rune ? `${c.rune.type}:${c.rune.level}` : null)),
      direct.finalState!.grid.map(c => (c.rune ? `${c.rune.type}:${c.rune.level}` : null)),
    );

    // 損壞存檔容錯
    storage.setItem(STAGE_STORAGE_KEY, '{broken-json');
    const fallback = loadStageStorage();
    assert.equal(Object.keys(fallback.records).length, 0);
    assert.equal(fallback.activeRun, null);

    // applyStageGravity 無空位不消耗 RNG
    const fullInit = createStageInitialGrid(s1);
    const gNoop = applyStageGravity(fullInit.grid, s1, fullInit.dropRngState, fullInit.nextRuneSeq);
    assert.equal(gNoop.applied, false);
    assert.equal(gNoop.dropRngState, fullInit.dropRngState);
    assert.equal(evaluateStageGoals(s1, runtime.metrics).goals.length, 1);

    clearStageStorage();
    assert.equal(storage.getItem(STAGE_STORAGE_KEY), null);
  } finally {
    removeStorage();
  }
});

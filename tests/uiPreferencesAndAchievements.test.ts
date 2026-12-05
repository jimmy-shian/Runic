import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRuneVisualSize, getSelectionOverlayPlacement } from '../components/RunePiece';
import { STAGE_HUD_ROTATE_MS } from '../components/StageHud';
import {
  FULLSCREEN_PREFERENCE_KEY,
  loadFullscreenPreference,
  saveFullscreenPreference,
} from '../hooks/useFullscreen';
import { buildStageAchievementChecklist } from '../src/lib/stageAchievements';
import { getStageById } from '../src/game/stageCatalog';
import { createEmptyCounters } from '../src/lib/saveState';
import { RuneLevel } from '../types';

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
}

test('non-fullscreen rune visual sizes are enlarged yet remain strictly smaller than fullscreen sizes', () => {
  const levels: RuneLevel[] = [
    RuneLevel.Drop,
    RuneLevel.Gem,
    RuneLevel.Crystal,
    RuneLevel.Tome,
    RuneLevel.Blade,
  ];

  for (const lv of levels) {
    const normalPct = parseFloat(getRuneVisualSize(lv, false).width);
    const fullPct = parseFloat(getRuneVisualSize(lv, true).width);
    assert.ok(normalPct >= 98, `Lv${lv} normal width should be enlarged (>=98%), got ${normalPct}%`);
    assert.ok(
      normalPct < fullPct,
      `Lv${lv} normal width (${normalPct}%) must not exceed fullscreen (${fullPct}%)`,
    );
    assert.ok(
      fullPct - normalPct <= 7,
      `Lv${lv} normal width (${normalPct}%) should stay close to fullscreen (${fullPct}%)`,
    );
  }
});

test('fullscreen preference persists across reloads via localStorage', () => {
  const storage = new MemoryStorage();
  (globalThis as any).localStorage = storage;
  try {
    assert.equal(loadFullscreenPreference(), false);

    saveFullscreenPreference(true);
    assert.equal(storage.getItem(FULLSCREEN_PREFERENCE_KEY), 'true');
    assert.equal(loadFullscreenPreference(), true);

    saveFullscreenPreference(false);
    assert.equal(storage.getItem(FULLSCREEN_PREFERENCE_KEY), 'false');
    assert.equal(loadFullscreenPreference(), false);
  } finally {
    delete (globalThis as any).localStorage;
  }
});

test('buildStageAchievementChecklist reports 3-star breakdown and unlocked honors accurately', () => {
  const s1 = getStageById(1)!;
  const baseMetrics = {
    score: 1238,
    moves: 4,
    maxSingleMoveScore: 1004,
    maxCombo: 5,
    bigMergeCount: 3,
    discardsUsed: 0,
    lv5Blasts: 0,
    runeStats: createEmptyCounters(),
  };

  const fullClear = buildStageAchievementChecklist({
    stage: s1,
    metrics: baseMetrics,
    clearMoves: 4,
    isCleared: true,
    beatRival: false,
  });

  assert.equal(fullClear.stars, 3);
  assert.equal(fullClear.primaryBadgeId, 'step_master');
  assert.deepEqual(
    fullClear.starCriteria.map(c => c.achieved),
    [true, true, true],
  );
  assert.deepEqual(
    fullClear.unlockedHonors.map(h => h.id),
    ['step_master', 'alchemy_burst', 'chain_mage', 'multi_expert', 'zero_discard'],
  );
  assert.equal(fullClear.unlockedHonors[0].isPrimary, true);
  assert.equal(fullClear.unlockedHonors[1].isPrimary, false);

  const twoStar = buildStageAchievementChecklist({
    stage: s1,
    metrics: { ...baseMetrics, moves: 10, maxSingleMoveScore: 220, maxCombo: 2, bigMergeCount: 1, discardsUsed: 2 },
    clearMoves: 10,
    isCleared: true,
    beatRival: false,
  });

  assert.equal(twoStar.stars, 2);
  assert.equal(twoStar.starCriteria[0].achieved, true);
  assert.equal(twoStar.starCriteria[1].achieved, true);
  assert.equal(twoStar.starCriteria[2].achieved, false);
  assert.equal(twoStar.starCriteria[2].overMoves, 10 - s1.goldMoves);
  assert.deepEqual(
    twoStar.unlockedHonors.map(h => h.id),
    ['none'],
  );
});

test('getSelectionOverlayPlacement keeps tooltip inside board edges for all 36 cells', () => {
  assert.deepEqual(getSelectionOverlayPlacement(0, 6), { horizontal: 'left', vertical: 'bottom' });
  assert.deepEqual(getSelectionOverlayPlacement(3, 6), { horizontal: 'center', vertical: 'bottom' });
  assert.deepEqual(getSelectionOverlayPlacement(5, 6), { horizontal: 'right', vertical: 'bottom' });
  assert.deepEqual(getSelectionOverlayPlacement(24, 6), { horizontal: 'left', vertical: 'top' });
  assert.deepEqual(getSelectionOverlayPlacement(26, 6), { horizontal: 'center', vertical: 'top' });
  assert.deepEqual(getSelectionOverlayPlacement(29, 6), { horizontal: 'right', vertical: 'top' });
  assert.deepEqual(getSelectionOverlayPlacement(35, 6), { horizontal: 'right', vertical: 'top' });
  assert.deepEqual(getSelectionOverlayPlacement(-1, 6), { horizontal: 'center', vertical: 'top' });
});

test('STAGE_HUD_ROTATE_MS stays at least 3 seconds per view', () => {
  assert.ok(STAGE_HUD_ROTATE_MS >= 3000, `Expected >= 3000ms, got ${STAGE_HUD_ROTATE_MS}ms`);
});

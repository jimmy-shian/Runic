import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getStageById, StageBadgeId, STAGES } from '../src/game/stageCatalog';
import { MoveRhythmTier } from '../src/game/stageEngine';
import {
  buildShareCardLayout,
  resolveCoreAchievement,
  resolveSecondaryStats,
  ShareCardData,
  wrapShareCodeLines,
} from '../src/lib/shareCard/layoutModel';
import { renderShareCardToCanvas } from '../src/lib/shareCard/renderer';
import { CARD_DIMENSIONS, CARD_FONTS } from '../src/lib/shareCard/tokens';

const makeCardData = (overrides: Partial<ShareCardData> = {}): ShareCardData => {
  const stage = overrides.stage ?? getStageById(1)!;
  return {
    stage,
    stageName: stage.defaultName,
    clearMoves: 4,
    clearScore: 1238,
    totalScore: 1938,
    maxSingleMoveScore: 1004,
    maxCombo: 5,
    bigMergeCount: 1,
    stars: 3,
    badgeId: 'step_master',
    badgeLabel: '省步大師',
    rhythm: ['good', 'epic', 'good', 'good'],
    shareCode: 'RN1-R-648G-G72G-DXMR-R',
    ...overrides,
  };
};

const createMockCanvas = () => {
  const fontsUsed = new Set<string>();
  const drawnTexts: Array<{ text: string; x: number; y: number }> = [];
  const drawnImages: Array<{ img: unknown; x: number; y: number; w: number; h: number }> = [];
  let currentFont = '';
  const stubGradient = { addColorStop: () => {} };

  const ctx = {
    get font() {
      return currentFont;
    },
    set font(value: string) {
      currentFont = value;
      fontsUsed.add(value);
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    arcTo: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: () => {},
    drawImage: (img: unknown, x: number, y: number, w: number, h: number) => {
      drawnImages.push({ img, x, y, w, h });
    },
    createLinearGradient: () => stubGradient,
    createRadialGradient: () => stubGradient,
    measureText: (text: string) => ({ width: text.length * 14 }),
    fillText: (text: string, x: number, y: number) => {
      drawnTexts.push({ text, x, y });
    },
  };

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;

  return { canvas, fontsUsed, drawnTexts, drawnImages };
};

test('resolveCoreAchievement dynamically selects the representative metric based on achievement and avoids duplicate secondary stats', () => {
  const cases: Array<{
    badgeId: StageBadgeId;
    stageId: number;
    stars: 1 | 2 | 3;
    beatRival?: boolean;
    expectedKind: string;
  }> = [
    { badgeId: 'rival_breaker', stageId: 1, stars: 2, beatRival: true, expectedKind: 'clearMoves' },
    { badgeId: 'step_master', stageId: 1, stars: 3, expectedKind: 'clearMoves' },
    { badgeId: 'alchemy_burst', stageId: 5, stars: 2, expectedKind: 'maxSingleMoveScore' },
    { badgeId: 'over_300', stageId: 3, stars: 2, expectedKind: 'maxSingleMoveScore' },
    { badgeId: 'chain_mage', stageId: 8, stars: 2, expectedKind: 'maxCombo' },
    { badgeId: 'multi_expert', stageId: 2, stars: 2, expectedKind: 'bigMergeCount' },
    { badgeId: 'zero_discard', stageId: 4, stars: 1, expectedKind: 'clearMoves' },
    { badgeId: 'none', stageId: 7, stars: 1, expectedKind: 'avgScorePerMove' },
  ];

  for (const item of cases) {
    const stage = getStageById(item.stageId)!;
    const data = makeCardData({
      stage,
      stars: item.stars,
      badgeId: item.badgeId,
      beatRival: item.beatRival,
      clearMoves: item.stars === 3 ? stage.goldMoves : stage.parMoves,
      bigMergeCount: 4,
    });
    const core = resolveCoreAchievement(data);
    assert.equal(core.kind, item.expectedKind, `badge ${item.badgeId} should highlight ${item.expectedKind}`);

    const secondary = resolveSecondaryStats(data, core.kind);
    assert.equal(secondary.length, 3);
    assert.equal(
      secondary.some(stat => stat.key === core.kind),
      false,
      `secondary stats must not duplicate hero metric ${core.kind}`,
    );
  }
});

test('buildShareCardLayout maintains strict non-overlapping bands within inner frame across extreme names, scores, rhythms, and codes', () => {
  const longRhythm: MoveRhythmTier[] = Array.from({ length: 45 }, (_, idx) => {
    const tiers: MoveRhythmTier[] = ['none', 'basic', 'good', 'great', 'epic'];
    return tiers[idx % tiers.length];
  });

  const scenarios: ShareCardData[] = [
    makeCardData(),
    makeCardData({
      stage: STAGES[7],
      stageName: '魂刃終章超長試煉名稱極限版面壓力測試驗證',
      badgeId: 'alchemy_burst',
      badgeLabel: '煉金大爆發榮譽稱號超長測試版',
      clearMoves: 30,
      clearScore: 9876543,
      totalScore: 12345678,
      maxSingleMoveScore: 654321,
      maxCombo: 15,
      bigMergeCount: 28,
      stars: 1,
      rhythm: longRhythm,
      shareCode: 'RN1-R-7095-EEB6-ASMC-E4JD-228G-9QRT-8KMN-4WXY-7ZPA-3BCD-6EFG',
    }),
    makeCardData({
      stage: STAGES[1],
      stageName: 'S2',
      clearMoves: 1,
      clearScore: 100,
      totalScore: 1050,
      maxSingleMoveScore: 100,
      maxCombo: 1,
      bigMergeCount: 0,
      stars: 3,
      rhythm: [],
      shareCode: 'RN1-S-42AB-CD34',
    }),
    makeCardData({
      stage: STAGES[4],
      rhythm: longRhythm.slice(0, 24),
      badgeId: 'chain_mage',
      stars: 2,
      clearMoves: 12,
    }),
  ];

  for (const data of scenarios) {
    const layout = buildShareCardLayout(data);
    const bands = [
      layout.headerBand,
      layout.honorBand,
      layout.coreBand,
      layout.scoreBand,
      layout.secondaryBand,
      layout.footer.band,
    ];

    assert.ok(bands[0].top > CARD_DIMENSIONS.frameInnerInset);
    for (let i = 0; i < bands.length; i++) {
      assert.ok(bands[i].height > 0);
      assert.equal(bands[i].bottom, bands[i].top + bands[i].height);
      if (i > 0) {
        assert.ok(bands[i].top >= bands[i - 1].bottom, `band ${i} must not overlap previous band`);
      }
    }
    assert.ok(bands[bands.length - 1].bottom < CARD_DIMENSIONS.height - CARD_DIMENSIONS.frameInnerInset);
    assert.ok(layout.footer.lines.length >= 1 && layout.footer.lines.length <= 2);
  }

  const extremeTitleLayout = buildShareCardLayout(scenarios[1]);
  assert.equal(extremeTitleLayout.showSideRunes, false);
  assert.equal(wrapShareCodeLines('RN1-R-648G-G72G-DXMR-R', 31).length, 1);
  assert.equal(wrapShareCodeLines('RN1-R-7095-EEB6-ASMC-E4JD-228G', 31).length, 1);
  assert.equal(
    wrapShareCodeLines('RN1-R-7095-EEB6-ASMC-E4JD-228G-9QRT-8KMN-4WXY', 31).length,
    2,
  );
});

test('renderShareCardToCanvas renders all layers cleanly using only the two primary font families and optional backdrop image', () => {
  const { canvas, fontsUsed, drawnTexts, drawnImages } = createMockCanvas();
  const data = makeCardData();
  const fakeBackdrop = { tag: 'backdrop' } as unknown as HTMLImageElement;
  const layout = renderShareCardToCanvas(canvas, data, {
    frameImage: null,
    backdropImage: fakeBackdrop,
    leftRuneImage: null,
    rightRuneImage: null,
  });

  assert.equal(canvas.width, CARD_DIMENSIONS.width * CARD_DIMENSIONS.renderScale);
  assert.equal(canvas.height, CARD_DIMENSIONS.height * CARD_DIMENSIONS.renderScale);
  assert.ok(drawnTexts.length > 10);
  assert.ok(drawnTexts.some(entry => entry.text.includes('RUNIC') || entry.text === 'R'));
  assert.ok(layout.secondaryStats.length === 3);
  assert.equal(drawnImages.length, 1);
  assert.equal(drawnImages[0].img, fakeBackdrop);
  assert.equal(drawnImages[0].w, CARD_DIMENSIONS.width);
  assert.equal(drawnImages[0].h, CARD_DIMENSIONS.height);

  for (const font of fontsUsed) {
    assert.equal(font.includes('Orbitron'), false, `card must not use Orbitron: ${font}`);
    assert.ok(
      font.includes(CARD_FONTS.serif) || font.includes(CARD_FONTS.sans),
      `font must belong to the two primary families: ${font}`,
    );
  }
});

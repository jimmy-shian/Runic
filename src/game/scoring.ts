import { GridState, RuneLevel, RuneType } from '../../types';

const DEFAULT_GRID_SIZE = 6;

export interface ScoringModeConfig {
  readonly baseLevelScore: Readonly<Record<number, number>>;
  readonly shapeMult100: (count: number) => number;
  readonly multiMult100: (clusterCount: number) => number;
  readonly comboMult100: (combo: number) => number;
  readonly lv5BlastBase: number;
  readonly lv5BlastPerCell: number;
  readonly lv5ExtraClusterBonus: number;
  readonly lv5CollateralLevelBonus: Readonly<Record<number, number>> | null;
  readonly lv5DiscardBonus: number;
  readonly dedupeBlastCells: boolean;
  readonly countOnlyOccupiedBlastCells: boolean;
}

export interface Lv5BlastGeometry {
  readonly rows: number[];
  readonly cols: number[];
  readonly cells: Set<number>;
}

export interface FeedbackScorePopup {
  readonly cellIndex: number;
  readonly score: number;
  readonly isLv5Blast: boolean;
  readonly isLv5Produce: boolean;
  readonly runeType?: RuneType;
}

export interface BoardFeedbackEvent {
  readonly id: number;
  readonly kind: 'wave' | 'discard' | 'moveSummary';
  readonly score: number;
  readonly combo: number;
  readonly multiCount: number;
  readonly comboMult100: number;
  readonly multiMult100: number;
  readonly isLv5Blast: boolean;
  readonly lv5ProducedCells: readonly number[];
  readonly blastRows: readonly number[];
  readonly blastCols: readonly number[];
  readonly blastCells: readonly number[];
  readonly popups: readonly FeedbackScorePopup[];
}

export interface PopupWeightDraft {
  readonly cellIndex: number;
  readonly weight: number;
  readonly isLv5Blast: boolean;
  readonly isLv5Produce: boolean;
  readonly runeType?: RuneType;
}

export const computeEndlessShapeMult100 = (count: number): number => {
  if (count <= 3) return 100;
  if (count === 4) return 115;
  if (count === 5) return 130;
  if (count === 6) return 145;
  return 160;
};

export const computeEndlessMultiMult100 = (clusterCount: number): number =>
  Math.min(150, 100 + 10 * Math.max(0, clusterCount - 1));

export const computeEndlessComboMult100 = (combo: number): number =>
  Math.min(200, 100 + 20 * Math.max(0, combo - 1));

export const computeStageShapeMult100 = (count: number): number => {
  if (count <= 3) return 100;
  if (count === 4) return 175;
  if (count === 5) return 250;
  return Math.min(500, 300 + 50 * (count - 6));
};

export const computeStageMultiMult10 = (clusterCount: number): number =>
  Math.min(26, 10 + 4 * Math.max(0, clusterCount - 1));

export const computeStageComboMult10 = (combo: number): number =>
  Math.min(40, 10 + 5 * Math.max(0, combo - 1));

export const ENDLESS_BASE_LEVEL_SCORE: Readonly<Record<number, number>> = {
  [RuneLevel.Drop]: 1,
  [RuneLevel.Gem]: 2,
  [RuneLevel.Crystal]: 3,
  [RuneLevel.Tome]: 5,
};

export const ENDLESS_LV5_COLLATERAL_BONUS: Readonly<Record<number, number>> = {
  [RuneLevel.Drop]: 0,
  [RuneLevel.Gem]: 1,
  [RuneLevel.Crystal]: 2,
  [RuneLevel.Tome]: 4,
  [RuneLevel.Blade]: 8,
};

export const ENDLESS_SCORING_CONFIG: ScoringModeConfig = {
  baseLevelScore: ENDLESS_BASE_LEVEL_SCORE,
  shapeMult100: computeEndlessShapeMult100,
  multiMult100: computeEndlessMultiMult100,
  comboMult100: computeEndlessComboMult100,
  lv5BlastBase: 50,
  lv5BlastPerCell: 3,
  lv5ExtraClusterBonus: 10,
  lv5CollateralLevelBonus: ENDLESS_LV5_COLLATERAL_BONUS,
  lv5DiscardBonus: 10,
  dedupeBlastCells: true,
  countOnlyOccupiedBlastCells: true,
};

export const STAGE_BASE_LEVEL_SCORE: Readonly<Record<number, number>> = {
  [RuneLevel.Drop]: 10,
  [RuneLevel.Gem]: 25,
  [RuneLevel.Crystal]: 60,
  [RuneLevel.Tome]: 150,
};

export const STAGE_SCORING_CONFIG: ScoringModeConfig = {
  baseLevelScore: STAGE_BASE_LEVEL_SCORE,
  shapeMult100: computeStageShapeMult100,
  multiMult100: (clusterCount: number) => computeStageMultiMult10(clusterCount) * 10,
  comboMult100: (combo: number) => computeStageComboMult10(combo) * 10,
  lv5BlastBase: 400,
  lv5BlastPerCell: 30,
  lv5ExtraClusterBonus: 0,
  lv5CollateralLevelBonus: null,
  lv5DiscardBonus: 50,
  dedupeBlastCells: false,
  countOnlyOccupiedBlastCells: false,
};

export const computeFixedPointWaveScore = (
  weightedSum100: number,
  multiMult100: number,
  comboMult100: number,
): number => {
  if (weightedSum100 <= 0) return 0;
  return Math.floor((weightedSum100 * multiMult100 * comboMult100 + 500_000) / 1_000_000);
};

export const collectLv5BlastGeometry = (
  clusterIndices: readonly number[],
  gridSize = DEFAULT_GRID_SIZE,
): Lv5BlastGeometry => {
  const rowSet = new Set<number>();
  const colSet = new Set<number>();

  for (const idx of clusterIndices) {
    rowSet.add(Math.floor(idx / gridSize));
    colSet.add(idx % gridSize);
  }

  const cells = new Set<number>();
  const rows: number[] = [];
  const cols: number[] = [];

  if (rowSet.size === 1) {
    const r = Array.from(rowSet)[0];
    rows.push(r);
    for (let c = 0; c < gridSize; c++) cells.add(r * gridSize + c);
  } else if (colSet.size === 1) {
    const c = Array.from(colSet)[0];
    cols.push(c);
    for (let r = 0; r < gridSize; r++) cells.add(r * gridSize + c);
  } else {
    rowSet.forEach(r => {
      rows.push(r);
      for (let c = 0; c < gridSize; c++) cells.add(r * gridSize + c);
    });
    colSet.forEach(c => {
      cols.push(c);
      for (let r = 0; r < gridSize; r++) cells.add(r * gridSize + c);
    });
  }

  rows.sort((a, b) => a - b);
  cols.sort((a, b) => a - b);
  return { rows, cols, cells };
};

export const computeLv5DeduplicatedBlastPoints = (
  gridBeforeBlast: GridState,
  blastedCells: ReadonlySet<number>,
  participatingLv5Cells: ReadonlySet<number>,
  config: ScoringModeConfig,
): number => {
  let points = 0;
  blastedCells.forEach(idx => {
    const rune = gridBeforeBlast[idx]?.rune ?? null;
    if (config.countOnlyOccupiedBlastCells && !rune) return;
    points += config.lv5BlastPerCell;
    if (rune && !participatingLv5Cells.has(idx) && config.lv5CollateralLevelBonus) {
      points += config.lv5CollateralLevelBonus[rune.level] ?? 0;
    }
  });
  return points;
};

export const pickClusterAnchorCell = (sortedIndices: readonly number[]): number =>
  sortedIndices[Math.floor(sortedIndices.length / 2)] ?? sortedIndices[0] ?? 0;

export const allocateFeedbackPopups = (
  drafts: readonly PopupWeightDraft[],
  totalWaveScore: number,
): FeedbackScorePopup[] => {
  if (drafts.length === 0 || totalWaveScore <= 0) return [];
  if (drafts.length === 1) {
    const only = drafts[0];
    return [
      {
        cellIndex: only.cellIndex,
        score: totalWaveScore,
        isLv5Blast: only.isLv5Blast,
        isLv5Produce: only.isLv5Produce,
        runeType: only.runeType,
      },
    ];
  }

  const totalWeight = drafts.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  if (totalWeight <= 0) {
    return [
      {
        cellIndex: drafts[0].cellIndex,
        score: totalWaveScore,
        isLv5Blast: drafts[0].isLv5Blast,
        isLv5Produce: drafts[0].isLv5Produce,
        runeType: drafts[0].runeType,
      },
    ];
  }

  const shares = drafts.map((draft, order) => {
    const numerator = totalWaveScore * Math.max(0, draft.weight);
    return {
      draft,
      order,
      floor: Math.floor(numerator / totalWeight),
      remainder: numerator % totalWeight,
    };
  });

  let remaining = totalWaveScore - shares.reduce((sum, item) => sum + item.floor, 0);
  const byRemainder = [...shares].sort((a, b) => b.remainder - a.remainder || a.order - b.order);
  for (let i = 0; i < remaining; i++) {
    byRemainder[i % byRemainder.length].floor += 1;
  }

  return shares
    .filter(item => item.floor > 0)
    .map(item => ({
      cellIndex: item.draft.cellIndex,
      score: item.floor,
      isLv5Blast: item.draft.isLv5Blast,
      isLv5Produce: item.draft.isLv5Produce,
      runeType: item.draft.runeType,
    }));
};

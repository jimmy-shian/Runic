import { BADGE_META, computeStageTotalScore, StageBadgeId, StageDefinition } from '../../game/stageCatalog';
import { MoveRhythmTier } from '../../game/stageEngine';
import { CARD_CONTENT_WIDTH, CARD_DIMENSIONS, CARD_PALETTE } from './tokens';

export interface ShareCardData {
  stage: StageDefinition;
  stageName?: string;
  clearMoves: number;
  clearScore: number;
  totalScore?: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  bigMergeCount?: number;
  stars: 0 | 1 | 2 | 3;
  badgeId: StageBadgeId;
  badgeLabel?: string;
  rhythm: readonly MoveRhythmTier[];
  shareCode: string;
  beatRival?: boolean;
  rivalSummaryText?: string;
  footerHint?: string;
}

export type CoreAchievementKind =
  | 'clearMoves'
  | 'maxSingleMoveScore'
  | 'maxCombo'
  | 'bigMergeCount'
  | 'avgScorePerMove';

export interface CoreAchievementView {
  readonly kind: CoreAchievementKind;
  readonly eyebrow: string;
  readonly valueText: string;
  readonly unitText: string;
  readonly subText: string;
  readonly accentColor: string;
}

export interface SecondaryStatView {
  readonly key: string;
  readonly label: string;
  readonly valueText: string;
  readonly color: string;
}

export interface SectionBand {
  readonly top: number;
  readonly height: number;
  readonly bottom: number;
}

export interface CodeLayoutPlan {
  readonly caption: string;
  readonly lines: readonly string[];
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly footerHint: string;
  readonly band: SectionBand;
}

export interface ShareCardLayoutPlan {
  readonly width: number;
  readonly height: number;
  readonly contentX: number;
  readonly contentWidth: number;
  readonly brandText: string;
  readonly stageTitleText: string;
  readonly stageTitleFontSize: number;
  readonly stageTitleMaxWidth: number;
  readonly showSideRunes: boolean;
  readonly stars: 0 | 1 | 2 | 3;
  readonly badgeId: StageBadgeId;
  readonly badgeLabel: string;
  readonly badgeFontSize: number;
  readonly core: CoreAchievementView;
  readonly clearScoreText: string;
  readonly totalScoreLabel: string;
  readonly totalScoreText: string;
  readonly moveBonusTag: string;
  readonly secondaryStats: readonly SecondaryStatView[];
  readonly headerBand: SectionBand;
  readonly honorBand: SectionBand;
  readonly coreBand: SectionBand;
  readonly scoreBand: SectionBand;
  readonly secondaryBand: SectionBand;
  readonly footer: CodeLayoutPlan;
}

const formatNumber = (value: number): string => {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return safe.toLocaleString('en-US');
};

const estimateDisplayLength = (text: string): number => {
  let len = 0;
  for (const ch of text) {
    len += ch.charCodeAt(0) > 255 ? 1.85 : 1;
  }
  return len;
};

export const resolveCoreAchievement = (data: ShareCardData): CoreAchievementView => {
  const safeMoves = Math.max(1, Math.round(data.clearMoves));
  const bigMerges = Math.max(0, Math.round(data.bigMergeCount ?? 0));
  const avgPerMove = Math.round(Math.max(0, data.clearScore) / safeMoves);

  if (data.beatRival || data.badgeId === 'rival_breaker') {
    return {
      kind: 'clearMoves',
      eyebrow: '核心戰績 · 同盤面勝出',
      valueText: `${safeMoves}`,
      unitText: '步',
      subText: `標準 ${data.stage.parMoves} 步 · 金牌 ${data.stage.goldMoves} 步`,
      accentColor: CARD_PALETTE.goldBright,
    };
  }

  if (data.badgeId === 'step_master' || data.stars >= 3) {
    return {
      kind: 'clearMoves',
      eyebrow: '核心成績 · 通關步數',
      valueText: `${safeMoves}`,
      unitText: '步',
      subText: `超越金牌線 ≤ ${data.stage.goldMoves} 步 · 標準 ${data.stage.parMoves} 步`,
      accentColor: CARD_PALETTE.goldBright,
    };
  }

  if (data.badgeId === 'alchemy_burst' || data.badgeId === 'over_300') {
    return {
      kind: 'maxSingleMoveScore',
      eyebrow: '核心成績 · 單步爆發',
      valueText: formatNumber(data.maxSingleMoveScore),
      unitText: '分',
      subText: `通關 ${safeMoves} 步 · 最高連鎖 C${Math.max(1, data.maxCombo)}`,
      accentColor: CARD_PALETTE.semanticGold,
    };
  }

  if (data.badgeId === 'chain_mage') {
    return {
      kind: 'maxCombo',
      eyebrow: '核心成績 · 最高連鎖',
      valueText: `C${Math.max(1, data.maxCombo)}`,
      unitText: '',
      subText: `通關 ${safeMoves} 步 · 單步最高 ${formatNumber(data.maxSingleMoveScore)}`,
      accentColor: CARD_PALETTE.semanticPurple,
    };
  }

  if (data.badgeId === 'multi_expert') {
    return {
      kind: 'bigMergeCount',
      eyebrow: '核心成績 · 大消次數',
      valueText: `${bigMerges}`,
      unitText: '次',
      subText: `通關 ${safeMoves} 步 · 單步最高 ${formatNumber(data.maxSingleMoveScore)}`,
      accentColor: CARD_PALETTE.semanticGreen,
    };
  }

  if (data.badgeId === 'zero_discard') {
    return {
      kind: 'clearMoves',
      eyebrow: '核心成績 · 零棄石精準通關',
      valueText: `${safeMoves}`,
      unitText: '步',
      subText: `零棄石達成 · 標準 ${data.stage.parMoves} 步 · 金牌 ${data.stage.goldMoves} 步`,
      accentColor: CARD_PALETTE.ivoryPrimary,
    };
  }

  switch (data.stage.highlightMetric) {
    case 'maxSingleMoveScore':
      return {
        kind: 'maxSingleMoveScore',
        eyebrow: '核心成績 · 單步最高',
        valueText: formatNumber(data.maxSingleMoveScore),
        unitText: '分',
        subText: `通關 ${safeMoves} 步 · 標準 ${data.stage.parMoves} 步`,
        accentColor: CARD_PALETTE.semanticGold,
      };
    case 'maxCombo':
      return {
        kind: 'maxCombo',
        eyebrow: '核心成績 · 最高連鎖',
        valueText: `C${Math.max(1, data.maxCombo)}`,
        unitText: '',
        subText: `通關 ${safeMoves} 步 · 單步最高 ${formatNumber(data.maxSingleMoveScore)}`,
        accentColor: CARD_PALETTE.semanticPurple,
      };
    case 'bigMergeCount':
      return {
        kind: 'bigMergeCount',
        eyebrow: '核心成績 · 大消次數',
        valueText: `${bigMerges}`,
        unitText: '次',
        subText: `通關 ${safeMoves} 步 · 標準 ${data.stage.parMoves} 步`,
        accentColor: CARD_PALETTE.semanticGreen,
      };
    case 'avgScorePerMove':
      return {
        kind: 'avgScorePerMove',
        eyebrow: '核心成績 · 步均得分',
        valueText: formatNumber(avgPerMove),
        unitText: '分/步',
        subText: `通關 ${safeMoves} 步 · 標準 ${data.stage.parMoves} 步`,
        accentColor: CARD_PALETTE.goldBright,
      };
    case 'clearMoves':
    default:
      return {
        kind: 'clearMoves',
        eyebrow: '核心成績 · 通關步數',
        valueText: `${safeMoves}`,
        unitText: '步',
        subText: `標準 ${data.stage.parMoves} 步 · 金牌 ${data.stage.goldMoves} 步`,
        accentColor: CARD_PALETTE.ivoryPrimary,
      };
  }
};

export const resolveSecondaryStats = (
  data: ShareCardData,
  coreKind: CoreAchievementKind,
): SecondaryStatView[] => {
  const safeMoves = Math.max(1, Math.round(data.clearMoves));
  const bigMerges = Math.max(0, Math.round(data.bigMergeCount ?? 0));

  const moveStat: SecondaryStatView = {
    key: 'clearMoves',
    label: '通關步數',
    valueText: `${safeMoves} 步`,
    color: safeMoves <= data.stage.goldMoves ? CARD_PALETTE.semanticGold : CARD_PALETTE.ivoryPrimary,
  };

  const singleMoveStat: SecondaryStatView = {
    key: 'maxSingleMoveScore',
    label: '單步最高',
    valueText: formatNumber(data.maxSingleMoveScore),
    color: data.maxSingleMoveScore >= 300 ? CARD_PALETTE.semanticGold : CARD_PALETTE.ivoryPrimary,
  };

  const comboStat: SecondaryStatView = {
    key: 'maxCombo',
    label: '最高連鎖',
    valueText: `C${Math.max(1, data.maxCombo)}`,
    color: data.maxCombo >= 3 ? CARD_PALETTE.semanticPurple : CARD_PALETTE.ivoryPrimary,
  };

  const bigMergeStat: SecondaryStatView = {
    key: 'bigMergeCount',
    label: '大消次數',
    valueText: `${bigMerges}`,
    color: bigMerges >= 2 ? CARD_PALETTE.semanticGreen : CARD_PALETTE.ivoryPrimary,
  };

  switch (coreKind) {
    case 'maxSingleMoveScore':
      return [moveStat, comboStat, bigMergeStat];
    case 'maxCombo':
      return [moveStat, singleMoveStat, bigMergeStat];
    case 'bigMergeCount':
      return [moveStat, singleMoveStat, comboStat];
    case 'avgScorePerMove':
      return [moveStat, singleMoveStat, comboStat];
    case 'clearMoves':
    default:
      return [singleMoveStat, comboStat, bigMergeStat];
  }
};

export const wrapShareCodeLines = (code: string, maxCharsPerLine = 28): string[] => {
  const trimmed = code.trim();
  if (!trimmed) return [''];
  if (trimmed.length <= maxCharsPerLine) return [trimmed];

  const segments = trimmed.split('-');
  if (segments.length > 1) {
    const lines: string[] = [];
    let current = '';
    for (const segment of segments) {
      const candidate = current ? `${current}-${segment}` : segment;
      if (current && candidate.length > maxCharsPerLine) {
        lines.push(`${current}-`);
        current = segment;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    if (lines.length <= 2) return lines;
  }

  const mid = Math.ceil(trimmed.length / 2);
  const hyphenNearMid = trimmed.lastIndexOf('-', mid + 2);
  const splitAt = hyphenNearMid >= Math.floor(trimmed.length * 0.35) ? hyphenNearMid + 1 : mid;
  return [trimmed.slice(0, splitAt), trimmed.slice(splitAt)];
};

const makeBand = (top: number, height: number): SectionBand => ({
  top,
  height,
  bottom: top + height,
});

export const buildShareCardLayout = (data: ShareCardData): ShareCardLayoutPlan => {
  const stageName = (data.stageName ?? data.stage.defaultName).trim();
  const stageTitleText = `${data.stage.code}  ${stageName}`;
  const titleVisualLen = estimateDisplayLength(stageTitleText);
  const showSideRunes = titleVisualLen <= 22;
  const stageTitleMaxWidth = showSideRunes ? CARD_CONTENT_WIDTH - 144 : CARD_CONTENT_WIDTH - 24;
  const stageTitleFontSize =
    titleVisualLen > 24 ? 26 : titleVisualLen > 18 ? 30 : titleVisualLen > 13 ? 34 : 38;

  const badgeMeta = BADGE_META[data.badgeId] ?? BADGE_META.none;
  const badgeLabel = (data.badgeLabel ?? badgeMeta.defaultLabel).trim();
  const badgeVisualLen = estimateDisplayLength(badgeLabel);
  const badgeFontSize = badgeVisualLen > 18 ? 16 : badgeVisualLen > 12 ? 18 : 20;

  const core = resolveCoreAchievement(data);
  const secondaryStats = resolveSecondaryStats(data, core.kind);

  const computedTotal =
    typeof data.totalScore === 'number' && Number.isFinite(data.totalScore)
      ? data.totalScore
      : computeStageTotalScore(data.stage, data.clearMoves, data.clearScore);
  const bonusDelta = Math.max(0, Math.round(computedTotal - data.clearScore));

  const headerBand = makeBand(74, 104);
  const honorBand = makeBand(186, 94);
  const coreBand = makeBand(294, 196);
  const scoreBand = makeBand(506, 118);
  const secondaryBand = makeBand(640, 102);
  const footerBand = makeBand(758, CARD_DIMENSIONS.contentBottom - 758);

  const codeLines = wrapShareCodeLines(data.shareCode, 31);
  const longestLine = codeLines.reduce((acc, line) => Math.max(acc, line.length), 0);
  const codeFontSize =
    codeLines.length > 1
      ? longestLine > 26
        ? 17
        : 19
      : longestLine > 26
        ? 18
        : longestLine > 22
          ? 20
          : 22;

  return {
    width: CARD_DIMENSIONS.width,
    height: CARD_DIMENSIONS.height,
    contentX: CARD_DIMENSIONS.contentInsetX,
    contentWidth: CARD_CONTENT_WIDTH,
    brandText: 'RUNIC  ·  ALCHEMY TRIAL',
    stageTitleText,
    stageTitleFontSize,
    stageTitleMaxWidth,
    showSideRunes,
    stars: Math.max(0, Math.min(3, data.stars)) as 0 | 1 | 2 | 3,
    badgeId: data.badgeId,
    badgeLabel,
    badgeFontSize,
    core,
    clearScoreText: formatNumber(data.clearScore),
    totalScoreLabel: '含省步總分',
    totalScoreText: formatNumber(computedTotal),
    moveBonusTag: bonusDelta > 0 ? `+${formatNumber(bonusDelta)} 省步加成` : `上限 ${data.stage.moveLimit} 步`,
    secondaryStats,
    headerBand,
    honorBand,
    coreBand,
    scoreBand,
    secondaryBand,
    footer: {
      caption: data.rivalSummaryText ?? 'L2 真跡戰帖碼  ·  貼入遊戲同盤面對決',
      lines: codeLines,
      fontSize: codeFontSize,
      lineHeight: codeFontSize + 7,
      footerHint: data.footerHint ?? 'RUNIC  ·  YESOLVE STUDIO',
      band: footerBand,
    },
  };
};

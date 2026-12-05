import { RuneLevel, RuneType } from '../../../types';

export const CARD_DIMENSIONS = {
  width: 720,
  height: 960,
  renderScale: 2,
  frameOuterInset: 24,
  frameInnerInset: 34,
  contentInsetX: 64,
  contentTop: 58,
  contentBottom: 906,
} as const;

export const CARD_CONTENT_WIDTH = CARD_DIMENSIONS.width - CARD_DIMENSIONS.contentInsetX * 2;

export const CARD_PALETTE = {
  bgDeep: '#090D16',
  bgMid: '#0F1626',
  bgCenter: '#141D30',
  surfaceTint: 'rgba(18, 26, 44, 0.56)',
  surfaceSubtle: 'rgba(12, 18, 31, 0.72)',

  goldBright: '#EBD5A7',
  goldPrimary: '#D4B475',
  goldMuted: '#9E824D',
  goldLine: 'rgba(212, 180, 117, 0.42)',
  goldLineSoft: 'rgba(212, 180, 117, 0.20)',
  goldLineStrong: 'rgba(235, 213, 167, 0.72)',
  goldGlowSoft: 'rgba(212, 180, 117, 0.14)',

  ivoryPrimary: '#F5F0E6',
  ivorySoft: '#DCD5C8',
  ivoryMuted: '#9C968B',
  ivoryDim: '#6E6B64',

  semanticGold: '#E6C272',
  semanticPurple: '#B695F8',
  semanticGreen: '#5BC290',
  semanticBlue: '#6FA9CE',
  semanticSlate: '#394356',
} as const;

export const CARD_FONTS = {
  serif: '"Cinzel", "Noto Serif TC", Georgia, serif',
  sans: '"Noto Sans TC", system-ui, -apple-system, sans-serif',
} as const;

export const CARD_SPACING = {
  sectionGap: 16,
  hairlinePad: 14,
  statColGap: 20,
} as const;

export interface StageAmbientProfile {
  readonly ambientRgba: string;
  readonly secondaryRgba: string;
  readonly leftRune: { readonly type: RuneType; readonly level: RuneLevel };
  readonly rightRune: { readonly type: RuneType; readonly level: RuneLevel };
}

export const STAGE_AMBIENT_PROFILES: Record<number, StageAmbientProfile> = {
  1: {
    ambientRgba: 'rgba(212, 180, 117, 0.11)',
    secondaryRgba: 'rgba(94, 134, 180, 0.08)',
    leftRune: { type: RuneType.Fire, level: RuneLevel.Crystal },
    rightRune: { type: RuneType.Water, level: RuneLevel.Crystal },
  },
  2: {
    ambientRgba: 'rgba(91, 194, 144, 0.10)',
    secondaryRgba: 'rgba(212, 180, 117, 0.08)',
    leftRune: { type: RuneType.Wood, level: RuneLevel.Crystal },
    rightRune: { type: RuneType.Earth, level: RuneLevel.Crystal },
  },
  3: {
    ambientRgba: 'rgba(111, 169, 206, 0.10)',
    secondaryRgba: 'rgba(182, 149, 248, 0.08)',
    leftRune: { type: RuneType.Water, level: RuneLevel.Tome },
    rightRune: { type: RuneType.Wood, level: RuneLevel.Tome },
  },
  4: {
    ambientRgba: 'rgba(218, 138, 92, 0.11)',
    secondaryRgba: 'rgba(212, 180, 117, 0.08)',
    leftRune: { type: RuneType.Fire, level: RuneLevel.Tome },
    rightRune: { type: RuneType.Fire, level: RuneLevel.Blade },
  },
  5: {
    ambientRgba: 'rgba(182, 149, 248, 0.11)',
    secondaryRgba: 'rgba(111, 169, 206, 0.08)',
    leftRune: { type: RuneType.Lightning, level: RuneLevel.Crystal },
    rightRune: { type: RuneType.Water, level: RuneLevel.Tome },
  },
  6: {
    ambientRgba: 'rgba(91, 194, 144, 0.10)',
    secondaryRgba: 'rgba(111, 169, 206, 0.08)',
    leftRune: { type: RuneType.Wood, level: RuneLevel.Tome },
    rightRune: { type: RuneType.Water, level: RuneLevel.Tome },
  },
  7: {
    ambientRgba: 'rgba(132, 152, 214, 0.10)',
    secondaryRgba: 'rgba(212, 180, 117, 0.08)',
    leftRune: { type: RuneType.Earth, level: RuneLevel.Tome },
    rightRune: { type: RuneType.Lightning, level: RuneLevel.Tome },
  },
  8: {
    ambientRgba: 'rgba(182, 149, 248, 0.12)',
    secondaryRgba: 'rgba(212, 180, 117, 0.09)',
    leftRune: { type: RuneType.Lightning, level: RuneLevel.Tome },
    rightRune: { type: RuneType.Lightning, level: RuneLevel.Blade },
  },
};

export const DEFAULT_STAGE_AMBIENT = STAGE_AMBIENT_PROFILES[1];

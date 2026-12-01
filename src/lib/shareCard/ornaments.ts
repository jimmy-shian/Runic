import { StageBadgeId } from '../../game/stageCatalog';
import {
  CARD_DIMENSIONS,
  CARD_FONTS,
  CARD_PALETTE,
  StageAmbientProfile,
} from './tokens';

const drawDiamond = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void => {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
};

export const drawAlchemyBackdrop = (
  ctx: CanvasRenderingContext2D,
  seedInput: number,
  ambient: StageAmbientProfile,
  backdropImage?: HTMLImageElement | null,
): void => {
  const { width, height } = CARD_DIMENSIONS;

  const baseGrad = ctx.createLinearGradient(0, 0, width * 0.25, height);
  baseGrad.addColorStop(0, CARD_PALETTE.bgMid);
  baseGrad.addColorStop(0.45, CARD_PALETTE.bgCenter);
  baseGrad.addColorStop(1, CARD_PALETTE.bgDeep);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  if (backdropImage) {
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(backdropImage, 0, 0, width, height);
    ctx.restore();
  }

  const topAmbient = ctx.createRadialGradient(width * 0.5, 220, 20, width * 0.5, 220, 360);
  topAmbient.addColorStop(0, ambient.ambientRgba);
  topAmbient.addColorStop(0.65, ambient.secondaryRgba);
  topAmbient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topAmbient;
  ctx.fillRect(0, 0, width, height * 0.62);

  const centerAmbient = ctx.createRadialGradient(width * 0.5, 390, 12, width * 0.5, 390, 240);
  centerAmbient.addColorStop(0, CARD_PALETTE.goldGlowSoft);
  centerAmbient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = centerAmbient;
  ctx.fillRect(0, 140, width, 500);

  ctx.save();
  const cx = width * 0.5;
  const cy = 392;
  ctx.strokeStyle = 'rgba(212, 180, 117, 0.065)';
  ctx.lineWidth = 1;

  for (const r of [210, 198, 144, 136, 76]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3 - Math.PI / 2 + pass * Math.PI;
      const px = cx + Math.cos(angle) * 198;
      const py = cy + Math.sin(angle) * 198;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(212, 180, 117, 0.045)';
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI * 2) / 12;
    const x1 = cx + Math.cos(angle) * 198;
    const y1 = cy + Math.sin(angle) * 198;
    const x2 = cx + Math.cos(angle) * 210;
    const y2 = cy + Math.sin(angle) * 210;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  let s = (seedInput * 2654435761) >>> 0;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  ctx.save();
  for (let i = 0; i < 24; i++) {
    const x = 44 + next() * (width - 88);
    const y = 48 + next() * (height - 96);
    const dx = Math.abs(x - width * 0.5);
    if (dx < 190 && y > 260 && y < 740) continue;
    const r = 0.7 + next() * 1.1;
    ctx.globalAlpha = 0.08 + next() * 0.16;
    ctx.fillStyle = i % 4 === 0 ? CARD_PALETTE.goldBright : CARD_PALETTE.ivoryPrimary;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

export const drawClassicalFrame = (ctx: CanvasRenderingContext2D): void => {
  const { width, height, frameOuterInset: outer, frameInnerInset: inner } = CARD_DIMENSIONS;
  const cornerCut = 18;

  ctx.save();

  const outerGrad = ctx.createLinearGradient(outer, outer, width - outer, height - outer);
  outerGrad.addColorStop(0, CARD_PALETTE.goldBright);
  outerGrad.addColorStop(0.28, CARD_PALETTE.goldMuted);
  outerGrad.addColorStop(0.5, CARD_PALETTE.goldPrimary);
  outerGrad.addColorStop(0.75, CARD_PALETTE.goldMuted);
  outerGrad.addColorStop(1, CARD_PALETTE.goldBright);

  ctx.beginPath();
  ctx.moveTo(outer + cornerCut, outer);
  ctx.lineTo(width - outer - cornerCut, outer);
  ctx.lineTo(width - outer, outer + cornerCut);
  ctx.lineTo(width - outer, height - outer - cornerCut);
  ctx.lineTo(width - outer - cornerCut, height - outer);
  ctx.lineTo(outer + cornerCut, height - outer);
  ctx.lineTo(outer, height - outer - cornerCut);
  ctx.lineTo(outer, outer + cornerCut);
  ctx.closePath();
  ctx.strokeStyle = outerGrad;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const innerCut = 12;
  ctx.beginPath();
  ctx.moveTo(inner + innerCut, inner);
  ctx.lineTo(width - inner - innerCut, inner);
  ctx.lineTo(width - inner, inner + innerCut);
  ctx.lineTo(width - inner, height - inner - innerCut);
  ctx.lineTo(width - inner - innerCut, height - inner);
  ctx.lineTo(inner + innerCut, height - inner);
  ctx.lineTo(inner, height - inner - innerCut);
  ctx.lineTo(inner, inner + innerCut);
  ctx.closePath();
  ctx.strokeStyle = CARD_PALETTE.goldLine;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  const corners = [
    { x: outer, y: outer, sx: 1, sy: 1 },
    { x: width - outer, y: outer, sx: -1, sy: 1 },
    { x: width - outer, y: height - outer, sx: -1, sy: -1 },
    { x: outer, y: height - outer, sx: 1, sy: -1 },
  ];

  for (const c of corners) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.sx, c.sy);

    ctx.strokeStyle = CARD_PALETTE.goldPrimary;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(0, 44);
    ctx.moveTo(26, 0);
    ctx.lineTo(44, 0);
    ctx.stroke();

    drawDiamond(ctx, 13, 13, 4.5, 4.5);
    ctx.fillStyle = CARD_PALETTE.goldBright;
    ctx.fill();

    drawDiamond(ctx, 13, 13, 8.5, 8.5);
    ctx.strokeStyle = CARD_PALETTE.goldLine;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.restore();
  }

  const midpoints = [
    { x: width * 0.5, y: outer, rx: 7, ry: 4.5 },
    { x: width * 0.5, y: height - outer, rx: 7, ry: 4.5 },
    { x: outer, y: height * 0.5, rx: 4.5, ry: 7 },
    { x: width - outer, y: height * 0.5, rx: 4.5, ry: 7 },
  ];

  for (const m of midpoints) {
    drawDiamond(ctx, m.x, m.y, m.rx, m.ry);
    ctx.fillStyle = CARD_PALETTE.bgMid;
    ctx.fill();
    ctx.strokeStyle = CARD_PALETTE.goldPrimary;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    drawDiamond(ctx, m.x, m.y, m.rx * 0.42, m.ry * 0.42);
    ctx.fillStyle = CARD_PALETTE.goldBright;
    ctx.fill();
  }

  ctx.restore();
};

export const drawSectionDivider = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  withCenterNode = true,
): void => {
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x + width, y);
  grad.addColorStop(0, 'rgba(212, 180, 117, 0)');
  grad.addColorStop(0.18, CARD_PALETTE.goldLine);
  grad.addColorStop(0.5, CARD_PALETTE.goldLineStrong);
  grad.addColorStop(0.82, CARD_PALETTE.goldLine);
  grad.addColorStop(1, 'rgba(212, 180, 117, 0)');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (withCenterNode) {
    const cx = x + width * 0.5;
    ctx.moveTo(x, y);
    ctx.lineTo(cx - 10, y);
    ctx.moveTo(cx + 10, y);
    ctx.lineTo(x + width, y);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + width, y);
  }
  ctx.stroke();

  if (withCenterNode) {
    drawDiamond(ctx, x + width * 0.5, y, 4.5, 4.5);
    ctx.fillStyle = CARD_PALETTE.goldPrimary;
    ctx.fill();
  }
  ctx.restore();
};

export const drawAlchemyStar = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  filled: boolean,
): void => {
  const innerRadius = outerRadius * 0.44;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  if (filled) {
    const grad = ctx.createLinearGradient(cx, cy - outerRadius, cx, cy + outerRadius);
    grad.addColorStop(0, '#F7E7C0');
    grad.addColorStop(0.5, CARD_PALETTE.goldPrimary);
    grad.addColorStop(1, '#9E7B3B');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(247, 231, 192, 0.75)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(212, 180, 117, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 180, 117, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
};

const drawBadgeInsignia = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  badgeId: StageBadgeId,
): void => {
  ctx.save();
  ctx.strokeStyle = CARD_PALETTE.goldBright;
  ctx.fillStyle = CARD_PALETTE.goldPrimary;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (badgeId) {
    case 'step_master': {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 4);
      ctx.lineTo(cx - 8, cy - 3);
      ctx.lineTo(cx - 3.5, cy);
      ctx.lineTo(cx, cy - 6);
      ctx.lineTo(cx + 3.5, cy);
      ctx.lineTo(cx + 8, cy - 3);
      ctx.lineTo(cx + 7, cy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'rival_breaker': {
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + 6);
      ctx.lineTo(cx + 6, cy - 6);
      ctx.moveTo(cx + 6, cy + 6);
      ctx.lineTo(cx - 6, cy - 6);
      ctx.stroke();
      drawDiamond(ctx, cx, cy, 2.5, 2.5);
      ctx.fill();
      break;
    }
    case 'alchemy_burst':
    case 'over_300': {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 7.5 : 3;
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'chain_mage': {
      ctx.strokeStyle = CARD_PALETTE.semanticPurple;
      ctx.fillStyle = CARD_PALETTE.semanticPurple;
      ctx.beginPath();
      ctx.moveTo(cx + 1.5, cy - 7);
      ctx.lineTo(cx - 4.5, cy + 0.5);
      ctx.lineTo(cx, cy + 0.5);
      ctx.lineTo(cx - 1.5, cy + 7);
      ctx.lineTo(cx + 4.5, cy - 0.5);
      ctx.lineTo(cx, cy - 0.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'multi_expert': {
      ctx.strokeStyle = CARD_PALETTE.semanticGreen;
      ctx.fillStyle = CARD_PALETTE.semanticGreen;
      drawDiamond(ctx, cx, cy, 5.5, 7);
      ctx.stroke();
      drawDiamond(ctx, cx, cy, 2.5, 3.2);
      ctx.fill();
      break;
    }
    case 'zero_discard': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx + 6, cy - 4);
      ctx.lineTo(cx + 5, cy + 2);
      ctx.lineTo(cx, cy + 7);
      ctx.lineTo(cx - 5, cy + 2);
      ctx.lineTo(cx - 6, cy - 4);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'none':
    default: {
      drawDiamond(ctx, cx, cy, 5.5, 5.5);
      ctx.stroke();
      drawDiamond(ctx, cx, cy, 2.2, 2.2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
};

export const drawHonorCrest = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  badgeId: StageBadgeId,
  label: string,
  fontSize: number,
  maxWidth: number,
): void => {
  ctx.save();
  ctx.font = `600 ${fontSize}px ${CARD_FONTS.serif}`;
  const rawWidth = ctx.measureText(label).width;
  const effectiveFontSize =
    rawWidth > maxWidth - 96 ? Math.max(13, Math.floor((fontSize * (maxWidth - 96)) / rawWidth)) : fontSize;
  ctx.font = `600 ${effectiveFontSize}px ${CARD_FONTS.serif}`;

  const textWidth = Math.min(ctx.measureText(label).width, maxWidth - 96);
  const insigniaGap = 14;
  const insigniaWidth = 16;
  const innerGroupWidth = insigniaWidth + insigniaGap + textWidth;
  const ornamentHalfSpan = Math.min(maxWidth * 0.5, innerGroupWidth * 0.5 + 78);
  const lineStartOffset = innerGroupWidth * 0.5 + 18;

  if (ornamentHalfSpan > lineStartOffset + 12) {
    const leftGrad = ctx.createLinearGradient(cx - ornamentHalfSpan, cy, cx - lineStartOffset, cy);
    leftGrad.addColorStop(0, 'rgba(212, 180, 117, 0)');
    leftGrad.addColorStop(1, CARD_PALETTE.goldLineStrong);
    ctx.strokeStyle = leftGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - ornamentHalfSpan, cy);
    ctx.lineTo(cx - lineStartOffset, cy);
    ctx.stroke();

    const rightGrad = ctx.createLinearGradient(cx + lineStartOffset, cy, cx + ornamentHalfSpan, cy);
    rightGrad.addColorStop(0, CARD_PALETTE.goldLineStrong);
    rightGrad.addColorStop(1, 'rgba(212, 180, 117, 0)');
    ctx.strokeStyle = rightGrad;
    ctx.beginPath();
    ctx.moveTo(cx + lineStartOffset, cy);
    ctx.lineTo(cx + ornamentHalfSpan, cy);
    ctx.stroke();

    drawDiamond(ctx, cx - lineStartOffset + 4, cy, 3, 3);
    ctx.fillStyle = CARD_PALETTE.goldPrimary;
    ctx.fill();

    drawDiamond(ctx, cx + lineStartOffset - 4, cy, 3, 3);
    ctx.fill();
  }

  const groupLeft = cx - innerGroupWidth * 0.5;
  drawBadgeInsignia(ctx, groupLeft + insigniaWidth * 0.5, cy, badgeId);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CARD_PALETTE.goldBright;
  ctx.fillText(label, groupLeft + insigniaWidth + insigniaGap, cy + 1, maxWidth - 96);

  ctx.restore();
};

export const drawSubtleRuneMedallion = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  size: number,
): void => {
  if (!img) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.56, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 19, 32, 0.72)';
  ctx.fill();
  ctx.strokeStyle = CARD_PALETTE.goldLine;
  ctx.lineWidth = 1;
  ctx.stroke();

  const innerSize = size * 0.76;
  ctx.globalAlpha = 0.92;
  ctx.drawImage(img, cx - innerSize * 0.5, cy - innerSize * 0.5, innerSize, innerSize);
  ctx.restore();
};

export interface FittedTextOptions {
  readonly fontFamily: string;
  readonly fontWeight: number | string;
  readonly initialFontSize: number;
  readonly minFontSize: number;
  readonly maxWidth: number;
  readonly color: string | CanvasGradient;
  readonly align?: CanvasTextAlign;
  readonly baseline?: CanvasTextBaseline;
  readonly letterSpacing?: number;
}

const measureSpacedText = (ctx: CanvasRenderingContext2D, text: string, letterSpacing: number): number => {
  if (letterSpacing <= 0 || text.length <= 1) {
    return ctx.measureText(text).width;
  }
  let total = 0;
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += letterSpacing;
  }
  return total;
};

export const drawFittedText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: FittedTextOptions,
): number => {
  const spacing = options.letterSpacing ?? 0;
  ctx.save();
  let size = options.initialFontSize;
  ctx.font = `${options.fontWeight} ${size}px ${options.fontFamily}`;

  let measured = measureSpacedText(ctx, text, spacing);
  while (measured > options.maxWidth && size > options.minFontSize) {
    size -= 1;
    ctx.font = `${options.fontWeight} ${size}px ${options.fontFamily}`;
    measured = measureSpacedText(ctx, text, spacing);
  }

  ctx.fillStyle = options.color;
  ctx.textBaseline = options.baseline ?? 'middle';

  if (spacing <= 0 || measured > options.maxWidth) {
    ctx.textAlign = options.align ?? 'center';
    ctx.fillText(text, x, y, options.maxWidth);
    ctx.restore();
    return size;
  }

  const align = options.align ?? 'center';
  let cursorX = x;
  if (align === 'center') cursorX = x - measured * 0.5;
  else if (align === 'right' || align === 'end') cursorX = x - measured;

  ctx.textAlign = 'left';
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += ctx.measureText(chars[i]).width + spacing;
  }

  ctx.restore();
  return size;
};

import {
  drawAlchemyBackdrop,
  drawAlchemyStar,
  drawClassicalFrame,
  drawFittedText,
  drawHonorCrest,
  drawSectionDivider,
  drawSubtleRuneMedallion,
} from './ornaments';
import { buildShareCardLayout, ShareCardData, ShareCardLayoutPlan } from './layoutModel';
import {
  CARD_DIMENSIONS,
  CARD_FONTS,
  CARD_PALETTE,
  DEFAULT_STAGE_AMBIENT,
  STAGE_AMBIENT_PROFILES,
} from './tokens';

export interface ShareCardArtAssets {
  frameImage: HTMLImageElement | null;
  backdropImage?: HTMLImageElement | null;
  leftRuneImage: HTMLImageElement | null;
  rightRuneImage: HTMLImageElement | null;
}

const drawHeaderLayer = (
  ctx: CanvasRenderingContext2D,
  layout: ShareCardLayoutPlan,
  assets: ShareCardArtAssets,
): void => {
  const cx = layout.width * 0.5;
  const { top } = layout.headerBand;

  drawFittedText(ctx, layout.brandText, cx, top + 14, {
    fontFamily: CARD_FONTS.serif,
    fontWeight: 700,
    initialFontSize: 13,
    minFontSize: 11,
    maxWidth: layout.contentWidth - 60,
    color: CARD_PALETTE.goldPrimary,
    letterSpacing: 3.4,
  });

  const titleY = top + 64;
  if (layout.showSideRunes) {
    const runeOffsetX = layout.contentWidth * 0.5 - 32;
    drawSubtleRuneMedallion(ctx, assets.leftRuneImage, cx - runeOffsetX, titleY, 44);
    drawSubtleRuneMedallion(ctx, assets.rightRuneImage, cx + runeOffsetX, titleY, 44);
  }

  drawFittedText(ctx, layout.stageTitleText, cx, titleY, {
    fontFamily: CARD_FONTS.serif,
    fontWeight: 700,
    initialFontSize: layout.stageTitleFontSize,
    minFontSize: 22,
    maxWidth: layout.stageTitleMaxWidth,
    color: CARD_PALETTE.ivoryPrimary,
    letterSpacing: 1.5,
  });
};

const drawHonorLayer = (ctx: CanvasRenderingContext2D, layout: ShareCardLayoutPlan): void => {
  const cx = layout.width * 0.5;
  const { top } = layout.honorBand;

  const starY = top + 22;
  const starSpacing = 46;
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * starSpacing;
    const radius = i === 1 ? 16 : 14;
    drawAlchemyStar(ctx, sx, i === 1 ? starY - 2 : starY + 1, radius, i < layout.stars);
  }

  drawHonorCrest(
    ctx,
    cx,
    top + 66,
    layout.badgeId,
    layout.badgeLabel,
    layout.badgeFontSize,
    layout.contentWidth - 20,
  );
};

const drawHeroCoreLayer = (ctx: CanvasRenderingContext2D, layout: ShareCardLayoutPlan): void => {
  const cx = layout.width * 0.5;
  const { top, bottom, height } = layout.coreBand;

  drawSectionDivider(ctx, layout.contentX, top, layout.contentWidth, true);

  ctx.save();
  const aura = ctx.createRadialGradient(cx, top + height * 0.52, 10, cx, top + height * 0.52, 185);
  aura.addColorStop(0, 'rgba(212, 180, 117, 0.085)');
  aura.addColorStop(1, 'rgba(212, 180, 117, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(layout.contentX, top + 6, layout.contentWidth, height - 12);
  ctx.restore();

  drawFittedText(ctx, layout.core.eyebrow, cx, top + height * 0.19, {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 500,
    initialFontSize: 13,
    minFontSize: 11,
    maxWidth: layout.contentWidth - 40,
    color: CARD_PALETTE.ivoryMuted,
    letterSpacing: 2.2,
  });

  const valueY = top + height * 0.54;
  const hasUnit = layout.core.unitText.length > 0;

  if (!hasUnit) {
    drawFittedText(ctx, layout.core.valueText, cx, valueY, {
      fontFamily: CARD_FONTS.serif,
      fontWeight: 700,
      initialFontSize: 80,
      minFontSize: 40,
      maxWidth: layout.contentWidth - 48,
      color: layout.core.accentColor,
      letterSpacing: 2,
    });
  } else {
    ctx.save();
    let valSize = layout.core.valueText.length > 5 ? 62 : 80;
    const unitSize = 22;
    const gap = 8;
    const maxComboWidth = layout.contentWidth - 48;

    ctx.font = `500 ${unitSize}px ${CARD_FONTS.sans}`;
    const unitWidth = ctx.measureText(layout.core.unitText).width;

    ctx.font = `700 ${valSize}px ${CARD_FONTS.serif}`;
    let valWidth = ctx.measureText(layout.core.valueText).width;

    while (valWidth + gap + unitWidth > maxComboWidth && valSize > 34) {
      valSize -= 2;
      ctx.font = `700 ${valSize}px ${CARD_FONTS.serif}`;
      valWidth = ctx.measureText(layout.core.valueText).width;
    }

    const totalW = valWidth + gap + unitWidth;
    const startX = cx - totalW * 0.5;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const baselineY = valueY + valSize * 0.34;

    ctx.font = `700 ${valSize}px ${CARD_FONTS.serif}`;
    ctx.fillStyle = layout.core.accentColor;
    ctx.fillText(layout.core.valueText, startX, baselineY);

    ctx.font = `500 ${unitSize}px ${CARD_FONTS.sans}`;
    ctx.fillStyle = CARD_PALETTE.goldPrimary;
    ctx.fillText(layout.core.unitText, startX + valWidth + gap, baselineY - 4);
    ctx.restore();
  }

  drawFittedText(ctx, layout.core.subText, cx, bottom - Math.max(20, height * 0.13), {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 400,
    initialFontSize: 14,
    minFontSize: 11,
    maxWidth: layout.contentWidth - 32,
    color: CARD_PALETTE.ivorySoft,
    letterSpacing: 0.6,
  });
};

const drawScoreBandLayer = (ctx: CanvasRenderingContext2D, layout: ShareCardLayoutPlan): void => {
  const { top, height, bottom } = layout.scoreBand;
  const cx = layout.width * 0.5;
  const colW = layout.contentWidth * 0.5;
  const leftCx = layout.contentX + colW * 0.5;
  const rightCx = cx + colW * 0.5;

  drawSectionDivider(ctx, layout.contentX, top, layout.contentWidth, false);

  ctx.save();
  const vGrad = ctx.createLinearGradient(cx, top + 16, cx, bottom - 14);
  vGrad.addColorStop(0, 'rgba(212, 180, 117, 0)');
  vGrad.addColorStop(0.5, CARD_PALETTE.goldLine);
  vGrad.addColorStop(1, 'rgba(212, 180, 117, 0)');
  ctx.strokeStyle = vGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, top + 16);
  ctx.lineTo(cx, bottom - 14);
  ctx.stroke();
  ctx.restore();

  const labelY = top + height * 0.24;
  const valY = top + height * 0.58;
  const subY = bottom - Math.max(14, height * 0.13);

  drawFittedText(ctx, '試煉分數', leftCx, labelY, {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 500,
    initialFontSize: 13,
    minFontSize: 11,
    maxWidth: colW - 24,
    color: CARD_PALETTE.ivoryMuted,
    letterSpacing: 1.6,
  });

  drawFittedText(ctx, layout.clearScoreText, leftCx, valY, {
    fontFamily: CARD_FONTS.serif,
    fontWeight: 700,
    initialFontSize: 34,
    minFontSize: 20,
    maxWidth: colW - 28,
    color: CARD_PALETTE.ivoryPrimary,
    letterSpacing: 1,
  });

  drawFittedText(ctx, '基礎達標分', leftCx, subY, {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 400,
    initialFontSize: 12,
    minFontSize: 10,
    maxWidth: colW - 24,
    color: CARD_PALETTE.ivoryDim,
  });

  drawFittedText(ctx, layout.totalScoreLabel, rightCx, labelY, {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 500,
    initialFontSize: 13,
    minFontSize: 11,
    maxWidth: colW - 24,
    color: CARD_PALETTE.ivoryMuted,
    letterSpacing: 1.6,
  });

  drawFittedText(ctx, layout.totalScoreText, rightCx, valY, {
    fontFamily: CARD_FONTS.serif,
    fontWeight: 700,
    initialFontSize: 34,
    minFontSize: 20,
    maxWidth: colW - 28,
    color: CARD_PALETTE.goldBright,
    letterSpacing: 1,
  });

  drawFittedText(ctx, layout.moveBonusTag, rightCx, subY, {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 400,
    initialFontSize: 12,
    minFontSize: 10,
    maxWidth: colW - 24,
    color: CARD_PALETTE.goldMuted,
  });
};

const drawSecondaryStatsLayer = (ctx: CanvasRenderingContext2D, layout: ShareCardLayoutPlan): void => {
  const { top, height, bottom } = layout.secondaryBand;
  const count = layout.secondaryStats.length;
  if (count === 0) return;

  drawSectionDivider(ctx, layout.contentX, top, layout.contentWidth, false);

  const colW = layout.contentWidth / count;

  layout.secondaryStats.forEach((stat, idx) => {
    const colCx = layout.contentX + colW * (idx + 0.5);

    if (idx > 0) {
      const dividerX = layout.contentX + colW * idx;
      ctx.save();
      ctx.strokeStyle = CARD_PALETTE.goldLineSoft;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dividerX, top + 20);
      ctx.lineTo(dividerX, bottom - 16);
      ctx.stroke();
      ctx.restore();
    }

    drawFittedText(ctx, stat.label, colCx, top + height * 0.31, {
      fontFamily: CARD_FONTS.sans,
      fontWeight: 500,
      initialFontSize: 13,
      minFontSize: 11,
      maxWidth: colW - 18,
      color: CARD_PALETTE.ivoryMuted,
      letterSpacing: 1.2,
    });

    drawFittedText(ctx, stat.valueText, colCx, top + height * 0.69, {
      fontFamily: CARD_FONTS.serif,
      fontWeight: 700,
      initialFontSize: 26,
      minFontSize: 15,
      maxWidth: colW - 20,
      color: stat.color,
      letterSpacing: 0.6,
    });
  });
};

const drawFooterCodeLayer = (ctx: CanvasRenderingContext2D, layout: ShareCardLayoutPlan): void => {
  const { footer } = layout;
  const { top, bottom } = footer.band;
  const cx = layout.width * 0.5;

  drawSectionDivider(ctx, layout.contentX, top, layout.contentWidth, true);

  drawFittedText(ctx, footer.caption, cx, top + 30, {
    fontFamily: CARD_FONTS.sans,
    fontWeight: 500,
    initialFontSize: 13,
    minFontSize: 11,
    maxWidth: layout.contentWidth - 28,
    color: CARD_PALETTE.goldPrimary,
    letterSpacing: 1.2,
  });

  const codeRegionTop = top + 50;
  const codeRegionBottom = bottom - 34;
  const codeBlockCenterY = (codeRegionTop + codeRegionBottom) * 0.5;
  const firstLineY =
    codeBlockCenterY - ((footer.lines.length - 1) * footer.lineHeight) * 0.5;

  footer.lines.forEach((line, idx) => {
    drawFittedText(ctx, line, cx, firstLineY + idx * footer.lineHeight, {
      fontFamily: CARD_FONTS.sans,
      fontWeight: 700,
      initialFontSize: footer.fontSize,
      minFontSize: 13,
      maxWidth: layout.contentWidth - 36,
      color: CARD_PALETTE.ivoryPrimary,
      letterSpacing: 1.8,
    });
  });

  drawFittedText(ctx, footer.footerHint, cx, bottom - 12, {
    fontFamily: CARD_FONTS.serif,
    fontWeight: 600,
    initialFontSize: 12,
    minFontSize: 10,
    maxWidth: layout.contentWidth - 60,
    color: CARD_PALETTE.goldMuted,
    letterSpacing: 3.6,
  });
};

export const renderShareCardToCanvas = (
  canvas: HTMLCanvasElement,
  data: ShareCardData,
  artAssets: ShareCardArtAssets,
): ShareCardLayoutPlan => {
  const layout = buildShareCardLayout(data);
  const scale = CARD_DIMENSIONS.renderScale;
  canvas.width = CARD_DIMENSIONS.width * scale;
  canvas.height = CARD_DIMENSIONS.height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return layout;

  const ambient = STAGE_AMBIENT_PROFILES[data.stage.id] ?? DEFAULT_STAGE_AMBIENT;
  const seed = data.stage.id * 131 + data.clearScore * 7 + data.clearMoves * 19;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }

  drawAlchemyBackdrop(ctx, seed, ambient, artAssets.backdropImage ?? null);
  drawClassicalFrame(ctx);
  drawHeaderLayer(ctx, layout, artAssets);
  drawHonorLayer(ctx, layout);
  drawHeroCoreLayer(ctx, layout);
  drawScoreBandLayer(ctx, layout);
  drawSecondaryStatsLayer(ctx, layout);
  drawFooterCodeLayer(ctx, layout);

  ctx.restore();

  return layout;
};

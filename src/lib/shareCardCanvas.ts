import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { getArtImageUrl, getCachedRuneImage, getRuneImageUrl } from '../../runeAssets';
import { DEFAULT_STAGE_AMBIENT, STAGE_AMBIENT_PROFILES, CARD_DIMENSIONS } from './shareCard/tokens';
import {
  buildShareCardLayout,
  CoreAchievementKind,
  CoreAchievementView,
  resolveCoreAchievement,
  resolveSecondaryStats,
  SecondaryStatView,
  ShareCardData,
  ShareCardLayoutPlan,
  wrapShareCodeLines,
} from './shareCard/layoutModel';
import { renderShareCardToCanvas, ShareCardArtAssets } from './shareCard/renderer';

export type {
  CoreAchievementKind,
  CoreAchievementView,
  SecondaryStatView,
  ShareCardArtAssets,
  ShareCardData,
  ShareCardLayoutPlan,
};

export {
  buildShareCardLayout,
  resolveCoreAchievement,
  resolveSecondaryStats,
  wrapShareCodeLines,
};

interface ShareCardPlugin {
  shareImageWithText(options: {
    dataUrl: string;
    text: string;
    title: string;
    filename: string;
  }): Promise<{ shared?: boolean }>;
  shareText(options: {
    text: string;
    title: string;
  }): Promise<{ shared?: boolean }>;
  saveImageToGallery(options: {
    dataUrl: string;
    filename: string;
  }): Promise<{ saved?: boolean; filename?: string; uri?: string }>;
  getPendingLaunchUrl(): Promise<{ url?: string | null }>;
  addListener(
    eventName: 'appUrlOpen',
    listenerFunc: (event: { url?: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const ShareCard = registerPlugin<ShareCardPlugin>('ShareCard');

export const getPendingLaunchUrl = async (): Promise<string | null> => {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await ShareCard.getPendingLaunchUrl();
    return res?.url ?? null;
  } catch {
    return null;
  }
};

export const addAppUrlOpenListener = async (
  onUrl: (url: string) => void,
): Promise<(() => void) | null> => {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const handle = await ShareCard.addListener('appUrlOpen', event => {
      if (event?.url) {
        onUrl(event.url);
      }
    });
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
};

export interface ShareOrCopyOptions {
  shareText: string;
  cardData?: ShareCardData;
  title?: string;
  filename?: string;
}

export type ShareActionOutcome = 'shared' | 'copied' | 'copied_and_downloaded' | 'downloaded' | 'failed';

const imageAssetCache = new Map<string, HTMLImageElement>();
const imageLoadPromises = new Map<string, Promise<HTMLImageElement | null>>();

const loadImageCached = (url: string, timeoutMs = 2400): Promise<HTMLImageElement | null> => {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  const existing = imageAssetCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  const inFlight = imageLoadPromises.get(url);
  if (inFlight) return inFlight;

  const promise = new Promise<HTMLImageElement | null>(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      imageLoadPromises.delete(url);
      resolve(result);
    };
    const timer =
      typeof setTimeout !== 'undefined' ? setTimeout(() => finish(null), timeoutMs) : null;

    img.onload = () => {
      imageAssetCache.set(url, img);
      finish(img);
    };
    img.onerror = () => finish(null);
    img.src = url;
  });

  imageLoadPromises.set(url, promise);
  return promise;
};

const getCachedImageSync = (url: string): HTMLImageElement | null => {
  const cached = imageAssetCache.get(url);
  return cached && cached.complete && cached.naturalWidth > 0 ? cached : null;
};

const waitFontsReady = async (timeoutMs = 500): Promise<void> => {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>(resolve => setTimeout(resolve, timeoutMs)),
    ]);
  } catch {}
};

const SHARE_CARD_BACKDROP_ASSET = 'share-card-bg.webp';

const resolveCachedArtSync = (stageId: number): ShareCardArtAssets => {
  const profile = STAGE_AMBIENT_PROFILES[stageId] ?? DEFAULT_STAGE_AMBIENT;
  const backdropUrl = getArtImageUrl(SHARE_CARD_BACKDROP_ASSET);
  const leftUrl = getRuneImageUrl(profile.leftRune.type, profile.leftRune.level);
  const rightUrl = getRuneImageUrl(profile.rightRune.type, profile.rightRune.level);
  return {
    frameImage: null,
    backdropImage: getCachedImageSync(backdropUrl),
    leftRuneImage:
      getCachedRuneImage(profile.leftRune.type, profile.leftRune.level) ?? getCachedImageSync(leftUrl),
    rightRuneImage:
      getCachedRuneImage(profile.rightRune.type, profile.rightRune.level) ??
      getCachedImageSync(rightUrl),
  };
};

export const prepareShareCardAssets = async (stageId = 1): Promise<ShareCardArtAssets> => {
  const profile = STAGE_AMBIENT_PROFILES[stageId] ?? DEFAULT_STAGE_AMBIENT;
  const backdropUrl = getArtImageUrl(SHARE_CARD_BACKDROP_ASSET);
  const cachedLeft = getCachedRuneImage(profile.leftRune.type, profile.leftRune.level);
  const cachedRight = getCachedRuneImage(profile.rightRune.type, profile.rightRune.level);

  const [backdropImage, leftRuneImage, rightRuneImage] = await Promise.all([
    loadImageCached(backdropUrl),
    cachedLeft
      ? Promise.resolve(cachedLeft)
      : loadImageCached(getRuneImageUrl(profile.leftRune.type, profile.leftRune.level)),
    cachedRight
      ? Promise.resolve(cachedRight)
      : loadImageCached(getRuneImageUrl(profile.rightRune.type, profile.rightRune.level)),
    waitFontsReady(),
  ]);

  return { frameImage: null, backdropImage, leftRuneImage, rightRuneImage };
};

export const drawShareCard = (
  canvas: HTMLCanvasElement,
  data: ShareCardData,
  artAssets?: ShareCardArtAssets,
): void => {
  const assets = artAssets ?? resolveCachedArtSync(data.stage.id);
  renderShareCardToCanvas(canvas, data, assets);
};

const createOffscreenCanvas = (): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_DIMENSIONS.width * CARD_DIMENSIONS.renderScale;
  canvas.height = CARD_DIMENSIONS.height * CARD_DIMENSIONS.renderScale;
  return canvas;
};

export const renderShareCardDataUrl = (
  data: ShareCardData,
  artAssets?: ShareCardArtAssets,
): string | null => {
  const canvas = createOffscreenCanvas();
  if (!canvas) return null;
  drawShareCard(canvas, data, artAssets);
  return canvas.toDataURL('image/png');
};

export const renderShareCardDataUrlAsync = async (data: ShareCardData): Promise<string | null> => {
  const canvas = createOffscreenCanvas();
  if (!canvas) return null;
  const assets = await prepareShareCardAssets(data.stage.id);
  drawShareCard(canvas, data, assets);
  return canvas.toDataURL('image/png');
};

export const renderShareCardBlob = async (data: ShareCardData): Promise<Blob | null> => {
  const canvas = createOffscreenCanvas();
  if (!canvas) return null;
  const assets = await prepareShareCardAssets(data.stage.id);
  drawShareCard(canvas, data, assets);
  return new Promise<Blob | null>(resolve => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(blob => resolve(blob), 'image/png');
    } else {
      resolve(null);
    }
  });
};

export const downloadShareCard = async (
  data: ShareCardData,
  filename = `runic-${data.stage.code.toLowerCase()}-${data.clearMoves}moves.png`,
): Promise<boolean> => {
  if (typeof document === 'undefined') return false;
  const dataUrl = await renderShareCardDataUrlAsync(data);
  if (!dataUrl) return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await ShareCard.saveImageToGallery({ dataUrl, filename });
      if (res?.saved) {
        return true;
      }
    } catch {
      try {
        const shared = await ShareCard.shareImageWithText({
          dataUrl,
          text: '',
          title: `Runic ${data.stage.code}`,
          filename,
        });
        if (shared?.shared !== false) {
          return true;
        }
      } catch {
        return false;
      }
    }
    return false;
  }

  try {
    const blob = await renderShareCardBlob(data);
    if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {}
      }, 2000);
      return true;
    }

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
};

const copyTextToClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

export const shareOrCopyResult = async (
  options: ShareOrCopyOptions,
): Promise<ShareActionOutcome> => {
  const title = options.title ?? 'Runic 試煉戰績';
  const filename =
    options.filename ??
    (options.cardData
      ? `runic-${options.cardData.stage.code.toLowerCase()}-${options.cardData.clearMoves}moves.png`
      : 'runic-result.png');

  if (Capacitor.isNativePlatform() && options.cardData) {
    const dataUrl = await renderShareCardDataUrlAsync(options.cardData);
    void copyTextToClipboard(options.shareText).catch(() => false);
    if (dataUrl) {
      try {
        const res = await ShareCard.shareImageWithText({
          dataUrl,
          text: options.shareText,
          title,
          filename,
        });
        if (res?.shared !== false) {
          return 'shared';
        }
      } catch {}
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const sharePayload: ShareData = {
        title,
        text: options.shareText,
      };
      if (options.cardData && typeof File !== 'undefined') {
        const blob = await renderShareCardBlob(options.cardData);
        if (blob) {
          const file = new File([blob], filename, { type: 'image/png' });
          const payloadWithFile: ShareData = { ...sharePayload, files: [file] };
          if (typeof navigator.canShare !== 'function' || navigator.canShare(payloadWithFile)) {
            sharePayload.files = [file];
          }
        }
      }
      await navigator.share(sharePayload);
      return 'shared';
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') {
        return 'failed';
      }
    }
  }

  const copied = await copyTextToClipboard(options.shareText);
  const downloaded = options.cardData ? await downloadShareCard(options.cardData, filename) : false;

  if (copied && downloaded) return 'copied_and_downloaded';
  if (copied) return 'copied';
  if (downloaded) return 'downloaded';

  return 'failed';
};

export const shareTextResult = async (options: {
  shareText: string;
  title?: string;
}): Promise<ShareActionOutcome> => {
  const title = options.title ?? 'Runic';

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await ShareCard.shareText({
        text: options.shareText,
        title,
      });
      if (res?.shared !== false) {
        return 'shared';
      }
    } catch {}
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title,
        text: options.shareText,
      });
      return 'shared';
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') {
        return 'failed';
      }
    }
  }

  const copied = await copyTextToClipboard(options.shareText);
  return copied ? 'copied' : 'failed';
};

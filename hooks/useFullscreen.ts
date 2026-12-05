import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { setNativeFullscreen } from '../src/lib/startup-ad';

export const FULLSCREEN_PREFERENCE_KEY = 'runic.fullscreenPreferred';

export const loadFullscreenPreference = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(FULLSCREEN_PREFERENCE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const saveFullscreenPreference = (preferred: boolean): void => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FULLSCREEN_PREFERENCE_KEY, String(preferred));
    }
  } catch {}
};

interface UseFullscreenOptions {
  isMobileDevice: boolean;
  onBeforeEnter?: () => void;
}

export const useFullscreen = ({ isMobileDevice, onBeforeEnter }: UseFullscreenOptions) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [preferredFullscreen, setPreferredFullscreen] = useState<boolean>(() => loadFullscreenPreference());
  const fsIntentRef = useRef(false);
  const preferredRef = useRef(preferredFullscreen);

  const notifyFullscreenResize = useCallback(() => {
    if (typeof window === 'undefined') return;
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 150);
  }, []);

  const tryLockMobilePortrait = useCallback(() => {
    if (!isMobileDevice || Capacitor.isNativePlatform() || typeof window === 'undefined') return;
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: 'portrait') => Promise<void> })
      | undefined;
    try {
      orientation?.lock?.('portrait')?.catch(() => {});
    } catch {}
  }, [isMobileDevice]);

  const applyEnterFullscreen = useCallback(async () => {
    fsIntentRef.current = true;
    setIsFullscreen(true);
    onBeforeEnter?.();
    if (Capacitor.isNativePlatform()) {
      await setNativeFullscreen(true);
      notifyFullscreenResize();
      return;
    }
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    try {
      if (document.fullscreenElement) {
        tryLockMobilePortrait();
        notifyFullscreenResize();
        return;
      }
      const request =
        el.requestFullscreen
          ? el.requestFullscreen()
          : el.webkitRequestFullscreen
            ? el.webkitRequestFullscreen()
            : null;
      if (!request) {
        console.warn('[Fullscreen] 此環境不支援 Fullscreen API，改以簡化 HUD 呈現');
        notifyFullscreenResize();
        return;
      }
      let settled = false;
      Promise.resolve(request)
        .then(() => {
          settled = true;
          tryLockMobilePortrait();
          notifyFullscreenResize();
        })
        .catch((error: unknown) => {
          settled = true;
          console.warn('[Fullscreen] 無法進入瀏覽器全螢幕，改以簡化 HUD 呈現：', error);
          notifyFullscreenResize();
        });
      setTimeout(() => {
        if (!settled) {
          console.warn('[Fullscreen] 環境未回應全螢幕請求（宿主限制），僅切換簡化 HUD');
          notifyFullscreenResize();
        }
      }, 1500);
    } catch (error) {
      console.warn('[Fullscreen] 無法進入瀏覽器全螢幕，改以簡化 HUD 呈現：', error);
      notifyFullscreenResize();
    }
  }, [onBeforeEnter, notifyFullscreenResize, tryLockMobilePortrait]);

  const applyExitFullscreen = useCallback(async () => {
    fsIntentRef.current = false;
    setIsFullscreen(false);
    if (Capacitor.isNativePlatform()) {
      await setNativeFullscreen(false);
      notifyFullscreenResize();
      return;
    }
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      webkitFullscreenElement?: Element | null;
    };
    try {
      if (document.fullscreenElement && doc.exitFullscreen) {
        await doc.exitFullscreen();
      } else if (doc.webkitExitFullscreen && doc.webkitFullscreenElement) {
        await doc.webkitExitFullscreen();
      }
    } catch (error) {
      console.warn('[Fullscreen] 無法退出瀏覽器全螢幕：', error);
    }
    notifyFullscreenResize();
  }, [notifyFullscreenResize]);

  const enterFullscreen = useCallback(async () => {
    preferredRef.current = true;
    setPreferredFullscreen(true);
    saveFullscreenPreference(true);
    await applyEnterFullscreen();
  }, [applyEnterFullscreen]);

  const exitFullscreen = useCallback(async () => {
    preferredRef.current = false;
    setPreferredFullscreen(false);
    saveFullscreenPreference(false);
    await applyExitFullscreen();
  }, [applyExitFullscreen]);

  const suspendFullscreen = useCallback(async () => {
    if (!fsIntentRef.current && !Capacitor.isNativePlatform()) return;
    await applyExitFullscreen();
  }, [applyExitFullscreen]);

  const restorePreferredFullscreen = useCallback(() => {
    if (preferredRef.current && !fsIntentRef.current) {
      void applyEnterFullscreen();
    }
  }, [applyEnterFullscreen]);

  const toggleFullscreen = useCallback(() => {
    void (isFullscreen ? exitFullscreen() : enterFullscreen());
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(fsIntentRef.current ? true : !!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  return {
    isFullscreen,
    preferredFullscreen,
    enterFullscreen,
    exitFullscreen,
    suspendFullscreen,
    restorePreferredFullscreen,
    toggleFullscreen,
  };
};

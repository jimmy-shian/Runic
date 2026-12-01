import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export const detectMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {}
  return window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;
};

/** 偵測橫向螢幕 (Landscape) 與行動裝置，隨視窗尺寸與旋轉同步更新。 */
export const useViewport = () => {
  const [isLandscape, setIsLandscape] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight;
  });
  const [isMobileDevice, setIsMobileDevice] = useState(detectMobileDevice);

  useEffect(() => {
    const checkViewport = () => {
      setIsLandscape(window.innerWidth > window.innerHeight);
      setIsMobileDevice(detectMobileDevice());
    };
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, []);

  return { isLandscape, isMobileDevice };
};

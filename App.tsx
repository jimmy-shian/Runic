import { SplashAd } from './components/SplashAd';
import { StudioAnnouncementOverlay } from './components/StudioAnnouncementOverlay';
import { EdgeAdBanner } from './components/EdgeAdBanner';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { preloadRuneImages, retryPreloadRuneImages } from './runeAssets';
import { LV5_BONUS_SCORE } from './constants';
import { useSound } from './hooks/useSound';
import { useGameLogic } from './hooks/useGameLogic';
import { GameBoard } from './components/GameBoard';
import { RuneStatsModal } from './components/RuneStatsModal';
import { CollectionModal } from './components/CollectionModal';
import { RuneEvolutionLoader } from './components/RuneEvolutionLoader';
import {
  HelpCircle,
  Move,
  RotateCcw,
  Shuffle,
  Maximize2,
  Minimize2,
  Trash2,
  BarChart3,
  Menu,
  X,
  BookOpen,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';

const detectMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {}
  return window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768;
};

const App: React.FC = () => {
  const { t } = useTranslation();
  const [showSplash, setShowSplash] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem('runic.soundEnabled') !== 'false';
    } catch {
      return true;
    }
  });
  const { playSound, initAudio } = useSound(soundEnabled);

  // 資源載入狀態（R-01：嚴格區分 loaded 與 failed，全數 25 張 loaded 才是 assetsReady）
  const [assetProgress, setAssetProgress] = useState({
    loaded: 0,
    failed: 0,
    total: 25,
    failedUrls: [] as string[],
  });

  const assetsReady = assetProgress.loaded === assetProgress.total && assetProgress.total === 25;

  const handlePreloadProgress = useCallback(
    (loaded: number, total: number, failed: number, failedUrls: string[]) => {
      setAssetProgress({ loaded, total, failed, failedUrls });
    },
    []
  );

  useEffect(() => {
    const cancel = preloadRuneImages(handlePreloadProgress);
    return () => cancel();
  }, [handlePreloadProgress]);

  const handleRetryAssets = useCallback(() => {
    retryPreloadRuneImages(handlePreloadProgress);
  }, [handlePreloadProgress]);

  useEffect(() => {
    try {
      localStorage.setItem('runic.soundEnabled', String(soundEnabled));
    } catch {}
  }, [soundEnabled]);

  useEffect(() => {
    window.addEventListener('pointerdown', initAudio);
    window.addEventListener('touchstart', initAudio);
    window.addEventListener('keydown', initAudio);
    return () => {
      window.removeEventListener('pointerdown', initAudio);
      window.removeEventListener('touchstart', initAudio);
      window.removeEventListener('keydown', initAudio);
    };
  }, [initAudio]);

  const {
    grid,
    swapSignal,
    swappingPair,
    score,
    moves,
    isProcessing,
    runeStats,
    collection,
    handleInteraction,
    handleDiscard,
    reshuffleBoard,
    resetGame,
  } = useGameLogic(playSound);

  const [showHelp, setShowHelp] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showCollection, setShowCollection] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // 偵測橫向螢幕 (Landscape) 與行動裝置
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

  // 全螢幕「意圖」狀態：部分嵌入環境（內嵌預覽瀏覽器 / 部分 WebView）會對失敗的請求
  // 發出空的 fullscreenchange 事件，若直接同步 document.fullscreenElement 會把 UI 打回原狀。
  // 以意圖為準，讓「全螢幕 / 退出」按鈕在任何環境都有確定的切換行為。
  const fsIntentRef = useRef(false);

  const handleEnterFullscreen = async () => {
    fsIntentRef.current = true;
    setIsFullscreen(true);
    setIsMenuOpen(false);
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    try {
      if (document.fullscreenElement) return;
      const request =
        el.requestFullscreen
          ? el.requestFullscreen()
          : el.webkitRequestFullscreen
            ? el.webkitRequestFullscreen()
            : null;
      if (!request) {
        console.warn('[Fullscreen] 此環境不支援 Fullscreen API，改以簡化 HUD 呈現');
        return;
      }
      // 部分嵌入環境對請求不回應（Promise 懸置）也不報錯，加上逾時診斷。
      let settled = false;
      Promise.resolve(request)
        .then(() => { settled = true; })
        .catch((error: unknown) => {
          settled = true;
          console.warn('[Fullscreen] 無法進入瀏覽器全螢幕，改以簡化 HUD 呈現：', error);
        });
      setTimeout(() => {
        if (!settled) {
          console.warn('[Fullscreen] 環境未回應全螢幕請求（宿主限制），僅切換簡化 HUD');
        }
      }, 1500);
    } catch (error) {
      console.warn('[Fullscreen] 無法進入瀏覽器全螢幕，改以簡化 HUD 呈現：', error);
    }
  };

  const handleExitFullscreen = async () => {
    fsIntentRef.current = false;
    setIsFullscreen(false);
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
  };

  useEffect(() => {
    const onFullscreenChange = () => {
      // 以使用者意圖為準：意圖進入全螢幕時，不被失敗請求觸發的空事件打回原狀
      setIsFullscreen(fsIntentRef.current ? true : !!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const ActionButtons = ({ isMobile = false }) => (
    <>
      <button
        onClick={() => {
          setShowCollection(true);
          setIsMenuOpen(false);
        }}
        className="p-2 md:p-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 transition flex items-center justify-center gap-2 active:scale-95"
        title={t('menu.collection')}
      >
        <BookOpen className="w-4 h-4 md:w-5 md:h-5" />
        {isMobile && <span className="text-sm font-bold">{t('menu.collection')}</span>}
      </button>

      <button
        onClick={() => {
          setShowStats(true);
          setIsMenuOpen(false);
        }}
        className="p-2 md:p-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition flex items-center justify-center gap-2 active:scale-95"
        title={t('menu.alchemy')}
      >
        <BarChart3 className="w-4 h-4 md:w-5 md:h-5" />
        {isMobile && <span className="text-sm font-bold">{t('menu.alchemy')}</span>}
      </button>

      <button
        onClick={() => {
          reshuffleBoard();
          setIsMenuOpen(false);
        }}
        className="p-2 md:p-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 transition flex items-center justify-center gap-2 active:scale-95"
        title={t('menu.reshuffle')}
      >
        <Shuffle className="w-4 h-4 md:w-5 md:h-5" />
        {isMobile && <span className="text-sm font-bold">{t('menu.reshuffle')}</span>}
      </button>

      <button
        onClick={() => {
          resetGame();
          setIsMenuOpen(false);
        }}
        className="p-2 md:p-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition flex items-center justify-center gap-2 active:scale-95"
        title={t('common.restart')}
      >
        <RotateCcw className="w-4 h-4 md:w-5 md:h-5" />
        {isMobile && <span className="text-sm font-bold">{t('common.restart')}</span>}
      </button>

      <button
        onClick={() => {
          setShowHelp(true);
          setIsMenuOpen(false);
        }}
        className="p-2 md:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition border border-slate-700 flex items-center justify-center gap-2 active:scale-95"
        title={t('menu.howto')}
      >
        <HelpCircle className="w-4 h-4 md:w-5 md:h-5" />
        {isMobile && <span className="text-sm font-bold">{t('menu.howto')}</span>}
      </button>

      <button
        onClick={() => (isFullscreen ? handleExitFullscreen() : handleEnterFullscreen())}
        className="p-2 md:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition border border-slate-700 flex items-center justify-center gap-2 active:scale-95"
        title={isFullscreen ? t('common.exit') : t('common.fullscreen')}
      >
        {isFullscreen ? (
          <Minimize2 className="w-4 h-4 md:w-5 md:h-5 text-blue-400" />
        ) : (
          <Maximize2 className="w-4 h-4 md:w-5 md:h-5" />
        )}
        {isMobile && <span className="text-sm font-bold">{isFullscreen ? t('common.exit') : t('common.fullscreen')}</span>}
      </button>

      <button
        title={soundEnabled ? t('common.soundOn') : t('common.soundOff')}
        aria-pressed={soundEnabled}
        onClick={() => setSoundEnabled((value) => !value)}
        className="p-2 md:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition border border-slate-700 flex items-center justify-center gap-2 active:scale-95"
      >
        {soundEnabled ? (
          <Volume2 className="w-4 h-4 md:w-5 md:h-5" />
        ) : (
          <VolumeX className="w-4 h-4 md:w-5 md:h-5 text-slate-500" />
        )}
        {isMobile && <span className="text-sm font-bold">{t('common.sound')}</span>}
      </button>
    </>
  );

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] w-full bg-slate-950 text-slate-200 flex flex-col items-center justify-center font-sans overflow-hidden select-none"
      style={{
        paddingTop: isFullscreen
          ? 'max(env(safe-area-inset-top, 0px), 6px)'
          : 'max(env(safe-area-inset-top, 0px), 16px)',
        paddingBottom: isFullscreen
          ? 'max(env(safe-area-inset-bottom, 0px), 6px)'
          : 'max(env(safe-area-inset-bottom, 0px), 12px)',
        paddingLeft: 'max(env(safe-area-inset-left, 0px), 8px)',
        paddingRight: 'max(env(safe-area-inset-right, 0px), 8px)',
      }}
    >
      {/* 開場載入與廣告展示分離管理（R-AD01, R-04, R-05） */}
      {showSplash && (
        <SplashAd
          onFinish={() => setShowSplash(false)}
          loadedCount={assetProgress.loaded}
          totalCount={assetProgress.total}
          failedCount={assetProgress.failed}
          onRetryAssets={handleRetryAssets}
        />
      )}
      <StudioAnnouncementOverlay appId="runic" blocked={showSplash} />

      {isLandscape ? (
        /* ========== 橫向模式 (Landscape)：左資訊 / 中棋盤 / 右按鈕 ========== */
        <div className="h-full w-full flex flex-row items-center justify-between gap-3 px-3 py-1 overflow-hidden">
          {/* 左側：Title + 分數 + 步數 */}
          <div className="h-full w-44 sm:w-48 shrink-0 flex flex-col justify-between py-1 z-10 select-none">
            <EdgeAdBanner position="left" blocked={showSplash} />
            <div className="flex items-center gap-2.5">
              <img
                src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
                alt="Logo"
                width={36}
                height={36}
                className="w-8 h-8 rounded-xl shadow-md shrink-0"
              />
              <div>
                <h1 className="font-extrabold text-base leading-tight tracking-wide bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">
                  RUNIC
                </h1>
                <span className="text-[9px] text-slate-500 uppercase tracking-[0.2em] font-bold block -mt-0.5">
                  Synthesis
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 my-auto w-full">
              <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800 shadow-md flex flex-col gap-0.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('common.score')}</span>
                <span className="text-2xl font-mono font-bold text-emerald-400 drop-shadow-sm">
                  {score.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800 shadow-md flex flex-col gap-0.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('common.moves')}</span>
                <span className="text-2xl font-mono font-bold text-blue-400 drop-shadow-sm">
                  {moves}
                </span>
              </div>
            </div>

            <div className="text-[10px] text-slate-400/80 leading-relaxed bg-slate-900/40 p-2 rounded-xl border border-slate-800/40">
              <p>{t('game.hintMatch')}</p>
              <p className="mt-0.5 text-slate-500">{t('game.hintVoid')}</p>
            </div>
          </div>

          {/* 中間主棋盤區域 */}
          <div className="flex-1 h-full min-w-0 flex items-center justify-center relative z-0 isolate">
            {assetsReady ? (
              <GameBoard
                grid={grid}
                swapSignal={swapSignal}
                swappingPair={swappingPair}
                isProcessing={isProcessing}
                onInteraction={handleInteraction}
                onDiscard={handleDiscard}
                isFullscreen={isFullscreen}
                isLandscape={true}
                onSound={playSound}
              />
            ) : (
              <RuneEvolutionLoader
                loadedCount={assetProgress.loaded}
                totalCount={assetProgress.total}
                failedCount={assetProgress.failed}
                onRetry={handleRetryAssets}
              />
            )}
          </div>

          {/* 右側按鈕操作區 */}
          <div
            className="h-full w-40 sm:w-44 shrink-0 flex flex-col justify-center gap-2 py-1 z-10 overflow-y-auto"
            onClickCapture={() => playSound('click')}
          >
            <EdgeAdBanner position="right" blocked={showSplash} />
            <ActionButtons isMobile={true} />
          </div>
        </div>
      ) : (
        /* ========== 直向模式 (Portrait)（R-03 空間重分配） ========== */
        <div className="w-full h-full max-w-[500px] flex flex-col items-center justify-between overflow-hidden">
          {/* 第一區：頂部資訊（標誌、選單按鈕、緊湊分數與步數） */}
          <div className="w-full shrink-0 flex flex-col gap-2 pt-1 z-30">
            {!(isFullscreen && isMobileDevice) && <EdgeAdBanner position="top" blocked={showSplash} />}

            {!isFullscreen ? (
              <>
                <div className="w-full flex justify-between items-center px-1">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
                      alt="Logo"
                      width={32}
                      height={32}
                      className="w-7 h-7 rounded-lg shadow-sm"
                    />
                    <div>
                      <h1 className="font-extrabold text-sm md:text-base leading-tight tracking-wide bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">
                        RUNIC
                      </h1>
                      <span className="text-[8px] md:text-[9px] text-slate-500 uppercase tracking-[0.2em] font-bold block -mt-0.5">
                        Synthesis
                      </span>
                    </div>
                  </div>

                  <div className="hidden md:flex gap-1.5" onClickCapture={() => playSound('click')}>
                    <ActionButtons />
                  </div>

                  <div className="md:hidden relative">
                    <button
                      onClick={() => setIsMenuOpen(!isMenuOpen)}
                      className="p-1.5 rounded-lg bg-slate-900/90 text-slate-300 border border-slate-700/80 hover:bg-slate-800 active:scale-95 transition"
                      title={t('common.menu')}
                    >
                      {isMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                    </button>

                    <AnimatePresence>
                      {isMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[190]"
                            onClick={() => setIsMenuOpen(false)}
                          />
                          <motion.div
                            initial={{ opacity: 0, y: -8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -8, scale: 0.95 }}
                            transition={{ duration: 0.15 }}
                            className="absolute right-0 top-full mt-2 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 flex flex-col gap-1.5 z-[200]"
                            onClickCapture={() => playSound('click')}
                          >
                            <ActionButtons isMobile={true} />
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* 緊湊計分列 */}
                <div className="w-full flex gap-2 px-1">
                  <div className="flex-1 bg-slate-900/80 rounded-xl py-1 px-3 border border-slate-800 flex items-center justify-between shadow-sm">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('common.score')}</span>
                    <span className="text-base font-mono font-bold text-emerald-400">
                      {score.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex-1 bg-slate-900/80 rounded-xl py-1 px-3 border border-slate-800 flex items-center justify-between shadow-sm">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('common.moves')}</span>
                    <span className="text-base font-mono font-bold text-blue-400">
                      {moves}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              /* 全螢幕模式簡化 HUD */
              <div className="w-full flex items-center justify-between px-2 py-1">
                <div className="flex items-center gap-3 bg-slate-900/90 px-3 py-1 rounded-lg border border-slate-800 text-xs font-mono">
                  <span className="text-slate-400">{t('common.scoreShort')} <span className="text-emerald-400 font-bold ml-1">{score}</span></span>
                  <span className="text-slate-400">{t('common.movesShort')} <span className="text-blue-400 font-bold ml-1">{moves}</span></span>
                </div>
                <button
                  onClick={handleExitFullscreen}
                  className="p-1 px-2.5 rounded-lg bg-slate-900/90 text-slate-200 border border-slate-700 flex items-center gap-1 text-xs"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>{t('common.exit')}</span>
                </button>
              </div>
            )}
          </div>

          {/* 第二區：主要遊戲棋盤（合理最大化） */}
          <div className={`w-full flex-1 flex justify-center relative z-10 py-1 min-h-0 ${isFullscreen ? 'items-start pt-1' : 'items-center'}`}>
            {assetsReady ? (
              <GameBoard
                grid={grid}
                swapSignal={swapSignal}
                swappingPair={swappingPair}
                isProcessing={isProcessing}
                onInteraction={handleInteraction}
                onDiscard={handleDiscard}
                isFullscreen={isFullscreen}
                isLandscape={false}
                onSound={playSound}
              />
            ) : (
              <RuneEvolutionLoader
                loadedCount={assetProgress.loaded}
                totalCount={assetProgress.total}
                failedCount={assetProgress.failed}
                onRetry={handleRetryAssets}
              />
            )}
          </div>

          {/* 第三與第四區：輔助資訊與廣告區域 */}
          <div className="w-full shrink-0 flex flex-col items-center gap-1 pb-1 z-20">
            <div className="text-center text-[10px] text-slate-500 font-medium">
              連線 3 個相同符文進行合成 · 拖至邊界插槽可銷毀
            </div>
            <EdgeAdBanner position="bottom" expanded={isFullscreen} blocked={showSplash} />
          </div>
        </div>
      )}

      {/* 說明彈窗 */}
      <AnimatePresence>
        {showHelp && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
            onClick={() => setShowHelp(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-slate-900 border border-slate-700 p-6 rounded-2xl max-w-md w-full shadow-2xl overflow-y-auto max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-xl font-bold mb-5 flex items-center gap-2.5 text-white">
                <HelpCircle className="text-blue-500 w-6 h-6" /> {t('help.title')}
              </h2>
              <ul className="space-y-4 text-slate-300 text-xs">
                <li className="flex gap-3 items-start">
                  <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400 shrink-0">
                    <Move className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="text-emerald-200 block uppercase tracking-wide mb-0.5">{t('help.scoreTitle')}</strong>
                    <p>{t('help.scoreDesc')}</p>
                    <ul className="list-disc list-inside mt-1 text-[11px] text-slate-400 space-y-0.5">
                      <li>{t('help.ruleLv')}</li>
                      <li><span className="text-amber-400">{t('help.lv5Name')}</span>{t('help.ruleLv5')}</li>
                      <li>{t('help.ruleBonus', { bonus: t('help.bonusPts', { n: LV5_BONUS_SCORE }) })}</li>
                    </ul>
                  </div>
                </li>
                <li className="flex gap-3 items-start">
                  <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400 shrink-0">
                    <Shuffle className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="text-indigo-200 block uppercase tracking-wide mb-0.5">{t('help.reshuffleTitle')}</strong>
                    {t('help.reshuffleDesc')}
                  </div>
                </li>
                <li className="flex gap-3 items-start">
                  <div className="p-2 bg-red-500/10 rounded-lg text-red-400 shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="text-red-200 block uppercase tracking-wide mb-0.5">{t('help.voidTitle')}</strong>
                    {t('help.voidDesc')}
                  </div>
                </li>
              </ul>
              <button
                onClick={() => setShowHelp(false)}
                className="mt-6 w-full py-3 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-sm transition-colors text-white"
              >
                了解，開始遊玩！
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        <RuneStatsModal
          isOpen={showStats}
          onClose={() => setShowStats(false)}
          stats={runeStats}
        />
      </AnimatePresence>

      <AnimatePresence>
        <CollectionModal
          isOpen={showCollection}
          onClose={() => setShowCollection(false)}
          collection={collection}
        />
      </AnimatePresence>
    </div>
  );
};

export default App;

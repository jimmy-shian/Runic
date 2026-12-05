import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { GRID_SIZE } from '../constants';
import { BoardFeedbackEvent, FeedbackScorePopup } from '../src/game/scoring';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';

interface ActivePopup extends FeedbackScorePopup {
  readonly key: string;
  readonly combo: number;
}

interface ActiveBlastEffect {
  readonly key: string;
  readonly rows: readonly number[];
  readonly cols: readonly number[];
}

interface ActiveProduceEffect {
  readonly key: string;
  readonly cellIndex: number;
}

interface ActiveBanner {
  readonly key: string;
  readonly combo: number;
  readonly multiCount: number;
  readonly comboMult100: number;
  readonly multiMult100: number;
  readonly isLv5Blast: boolean;
}

interface ActiveSummary {
  readonly key: string;
  readonly score: number;
  readonly combo: number;
}

export interface BoardFeedbackOverlayProps {
  feedbackEvent?: BoardFeedbackEvent | null;
  speedScale?: number;
  isFullscreen?: boolean;
}

const formatMultiplier = (mult100: number): string => {
  const value = mult100 / 100;
  return `×${Number(value.toFixed(2))}`;
};

const clampPercent = (pct: number, min = 11, max = 89): number =>
  Math.min(max, Math.max(min, pct));

const AlchemyDiamond: React.FC<{ className?: string; fill?: string }> = ({
  className = 'w-2 h-2',
  fill = '#D4B475',
}) => (
  <svg viewBox="0 0 12 12" className={`shrink-0 ${className}`} aria-hidden="true">
    <polygon points="6,1 11,6 6,11 1,6" fill={fill} />
  </svg>
);

const AlchemyPlateFrame: React.FC<{ tier: 1 | 2 | 3 }> = ({ tier }) => {
  const outerStroke = tier === 3 ? '#B695F8' : tier === 2 ? '#EBD5A7' : '#D4B475';
  const innerStroke =
    tier === 3
      ? 'rgba(235, 213, 167, 0.55)'
      : tier === 2
        ? 'rgba(235, 213, 167, 0.45)'
        : 'rgba(212, 180, 117, 0.34)';

  return (
    <svg
      viewBox="0 0 200 48"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 w-full h-full"
      aria-hidden="true"
    >
      <polygon
        points="10,2 190,2 198,10 198,38 190,46 10,46 2,38 2,10"
        fill="rgba(18, 20, 23, 0.9)"
        stroke={outerStroke}
        strokeWidth="1.4"
      />
      <polygon
        points="13,5.5 187,5.5 194,12.5 194,35.5 187,42.5 13,42.5 6,35.5 6,12.5"
        fill="none"
        stroke={innerStroke}
        strokeWidth="0.75"
      />
    </svg>
  );
};

const Lv5ProduceSigil: React.FC<{ reducedMotion: boolean; durationSec: number }> = ({
  reducedMotion,
  durationSec,
}) => (
  <motion.svg
    viewBox="0 0 100 100"
    className="w-[126%] h-[126%] overflow-visible"
    aria-hidden="true"
    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.62, rotate: -24 }}
    animate={
      reducedMotion
        ? { opacity: [0, 0.9, 0] }
        : { opacity: [0, 1, 0.85, 0], scale: [0.62, 1.06, 1.18], rotate: [-24, 18, 36] }
    }
    transition={{ duration: durationSec, ease: 'easeOut' }}
  >
    <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(235, 213, 167, 0.78)" strokeWidth="1.4" />
    <circle cx="50" cy="50" r="33" fill="none" stroke="rgba(212, 180, 117, 0.45)" strokeWidth="0.9" strokeDasharray="5 4" />
    <polygon
      points="50,12 88,50 50,88 12,50"
      fill="none"
      stroke="rgba(235, 213, 167, 0.65)"
      strokeWidth="1.1"
    />
    <line x1="50" y1="3" x2="50" y2="17" stroke="#F5F0E6" strokeWidth="1.4" />
    <line x1="50" y1="83" x2="50" y2="97" stroke="#F5F0E6" strokeWidth="1.4" />
    <line x1="3" y1="50" x2="17" y2="50" stroke="#F5F0E6" strokeWidth="1.4" />
    <line x1="83" y1="50" x2="97" y2="50" stroke="#F5F0E6" strokeWidth="1.4" />
    <circle cx="50" cy="50" r="22" fill="rgba(235, 213, 167, 0.16)" />
  </motion.svg>
);

export const BoardFeedbackOverlay: React.FC<BoardFeedbackOverlayProps> = ({
  feedbackEvent,
  speedScale = 1,
  isFullscreen = false,
}) => {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotionPreference();
  const safeScale = Math.max(0.5, speedScale);

  const [popups, setPopups] = useState<ActivePopup[]>([]);
  const [blasts, setBlasts] = useState<ActiveBlastEffect[]>([]);
  const [produces, setProduces] = useState<ActiveProduceEffect[]>([]);
  const [banner, setBanner] = useState<ActiveBanner | null>(null);
  const [summary, setSummary] = useState<ActiveSummary | null>(null);

  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastEventIdRef = useRef<number>(0);

  const clearAllTimers = () => {
    timersRef.current.forEach(timer => clearTimeout(timer));
    timersRef.current.clear();
  };

  const scheduleCleanup = (key: string, delayMs: number, action: () => void) => {
    const existing = timersRef.current.get(key);
    if (existing !== undefined) clearTimeout(existing);
    const timer = setTimeout(() => {
      timersRef.current.delete(key);
      action();
    }, Math.max(80, Math.round(delayMs)));
    timersRef.current.set(key, timer);
  };

  useEffect(() => () => clearAllTimers(), []);

  useEffect(() => {
    if (!feedbackEvent) {
      lastEventIdRef.current = 0;
      clearAllTimers();
      setPopups([]);
      setBlasts([]);
      setProduces([]);
      setBanner(null);
      setSummary(null);
      return;
    }

    if (feedbackEvent.id === lastEventIdRef.current) return;
    lastEventIdRef.current = feedbackEvent.id;

    if (feedbackEvent.kind === 'moveSummary') {
      const summaryKey = `summary-${feedbackEvent.id}`;
      setSummary({
        key: summaryKey,
        score: feedbackEvent.score,
        combo: feedbackEvent.combo,
      });
      scheduleCleanup('active-summary', 980 / safeScale, () => {
        setSummary(prev => (prev?.key === summaryKey ? null : prev));
      });
      return;
    }

    if (feedbackEvent.popups.length > 0) {
      const nextPopups: ActivePopup[] = feedbackEvent.popups.map((item, idx) => ({
        ...item,
        key: `popup-${feedbackEvent.id}-${idx}`,
        combo: feedbackEvent.combo,
      }));
      setPopups(prev => [...prev.slice(-10), ...nextPopups]);

      const popupDuration = (feedbackEvent.isLv5Blast ? 860 : 720) / safeScale;
      nextPopups.forEach(item => {
        scheduleCleanup(item.key, popupDuration, () => {
          setPopups(prev => prev.filter(p => p.key !== item.key));
        });
      });
    }

    if (feedbackEvent.kind === 'wave') {
      if (feedbackEvent.isLv5Blast && (feedbackEvent.blastRows.length > 0 || feedbackEvent.blastCols.length > 0)) {
        const blastKey = `blast-${feedbackEvent.id}`;
        setBlasts(prev => [
          ...prev.slice(-2),
          {
            key: blastKey,
            rows: feedbackEvent.blastRows,
            cols: feedbackEvent.blastCols,
          },
        ]);
        scheduleCleanup(blastKey, 420 / safeScale, () => {
          setBlasts(prev => prev.filter(b => b.key !== blastKey));
        });
      }

      if (feedbackEvent.lv5ProducedCells.length > 0) {
        const nextProduces: ActiveProduceEffect[] = feedbackEvent.lv5ProducedCells.map(
          (cellIndex, idx) => ({
            key: `produce-${feedbackEvent.id}-${idx}`,
            cellIndex,
          }),
        );
        setProduces(prev => [...prev.slice(-6), ...nextProduces]);
        nextProduces.forEach(item => {
          scheduleCleanup(item.key, 560 / safeScale, () => {
            setProduces(prev => prev.filter(p => p.key !== item.key));
          });
        });
      }

      if (feedbackEvent.combo >= 2 || feedbackEvent.multiCount >= 2 || feedbackEvent.isLv5Blast) {
        const bannerKey = `banner-${feedbackEvent.id}`;
        setBanner({
          key: bannerKey,
          combo: feedbackEvent.combo,
          multiCount: feedbackEvent.multiCount,
          comboMult100: feedbackEvent.comboMult100,
          multiMult100: feedbackEvent.multiMult100,
          isLv5Blast: feedbackEvent.isLv5Blast,
        });
        scheduleCleanup('active-banner', (feedbackEvent.isLv5Blast ? 940 : 820) / safeScale, () => {
          setBanner(prev => (prev?.key === bannerKey ? null : prev));
        });
      }
    }
  }, [feedbackEvent, safeScale]);

  const bannerTier: 1 | 2 | 3 = banner
    ? banner.isLv5Blast || banner.combo >= 4
      ? 3
      : banner.combo >= 3
        ? 2
        : 1
    : 1;

  const popupDurationSec = 0.72 / safeScale;
  const blastPopupDurationSec = 0.86 / safeScale;
  const blastBeamDurationSec = 0.38 / safeScale;
  const produceDurationSec = 0.54 / safeScale;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden z-[60]"
      style={{
        gridColumn: `2 / span ${GRID_SIZE}`,
        gridRow: `2 / span ${GRID_SIZE}`,
      }}
      aria-hidden="true"
    >
      <AnimatePresence>
        {blasts.map(blast => (
          <React.Fragment key={blast.key}>
            <motion.div
              className="absolute inset-0 rounded-[6px]"
              style={{
                boxShadow:
                  'inset 0 0 28px rgba(182, 149, 248, 0.55), inset 0 0 10px rgba(235, 213, 167, 0.4)',
                background:
                  'radial-gradient(circle at center, rgba(182, 149, 248, 0.16) 0%, rgba(212, 180, 117, 0.08) 55%, rgba(0,0,0,0) 100%)',
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: blastBeamDurationSec, ease: 'easeOut' }}
            />

            {blast.rows.map(row => (
              <motion.div
                key={`${blast.key}-r-${row}`}
                className="absolute left-0 right-0 flex items-center"
                style={{
                  top: `${((row + 0.5) / GRID_SIZE) * 100}%`,
                  height: `${(1 / GRID_SIZE) * 72}%`,
                  transform: 'translateY(-50%)',
                }}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scaleY: 0.25 }}
                animate={
                  reducedMotion
                    ? { opacity: [0, 0.85, 0] }
                    : { opacity: [0, 1, 0.9, 0], scaleY: [0.3, 1.05, 0.15] }
                }
                exit={{ opacity: 0 }}
                transition={{ duration: blastBeamDurationSec, ease: 'easeOut' }}
              >
                <div
                  className="relative w-full h-full flex items-center"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(182,149,248,0) 0%, rgba(182,149,248,0.42) 32%, rgba(235,213,167,0.72) 50%, rgba(182,149,248,0.42) 68%, rgba(182,149,248,0) 100%)',
                  }}
                >
                  <div
                    className="w-full h-[2px]"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(235,213,167,0.15) 0%, #F5F0E6 18%, #F5F0E6 82%, rgba(235,213,167,0.15) 100%)',
                      boxShadow: '0 0 12px rgba(182, 149, 248, 0.9)',
                    }}
                  />
                </div>
              </motion.div>
            ))}

            {blast.cols.map(col => (
              <motion.div
                key={`${blast.key}-c-${col}`}
                className="absolute top-0 bottom-0 flex justify-center"
                style={{
                  left: `${((col + 0.5) / GRID_SIZE) * 100}%`,
                  width: `${(1 / GRID_SIZE) * 72}%`,
                  transform: 'translateX(-50%)',
                }}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.25 }}
                animate={
                  reducedMotion
                    ? { opacity: [0, 0.85, 0] }
                    : { opacity: [0, 1, 0.9, 0], scaleX: [0.3, 1.05, 0.15] }
                }
                exit={{ opacity: 0 }}
                transition={{ duration: blastBeamDurationSec, ease: 'easeOut' }}
              >
                <div
                  className="relative w-full h-full flex justify-center"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(182,149,248,0) 0%, rgba(182,149,248,0.42) 32%, rgba(235,213,167,0.72) 50%, rgba(182,149,248,0.42) 68%, rgba(182,149,248,0) 100%)',
                  }}
                >
                  <div
                    className="h-full w-[2px]"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(235,213,167,0.15) 0%, #F5F0E6 18%, #F5F0E6 82%, rgba(235,213,167,0.15) 100%)',
                      boxShadow: '0 0 12px rgba(182, 149, 248, 0.9)',
                    }}
                  />
                </div>
              </motion.div>
            ))}
          </React.Fragment>
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {produces.map(item => {
          const col = item.cellIndex % GRID_SIZE;
          const row = Math.floor(item.cellIndex / GRID_SIZE);
          return (
            <div
              key={item.key}
              className="absolute flex items-center justify-center"
              style={{
                left: `${(col / GRID_SIZE) * 100}%`,
                top: `${(row / GRID_SIZE) * 100}%`,
                width: `${100 / GRID_SIZE}%`,
                height: `${100 / GRID_SIZE}%`,
              }}
            >
              <Lv5ProduceSigil reducedMotion={reducedMotion} durationSec={produceDurationSec} />
            </div>
          );
        })}
      </AnimatePresence>

      <AnimatePresence>
        {popups.map(popup => {
          const col = popup.cellIndex % GRID_SIZE;
          const row = Math.floor(popup.cellIndex / GRID_SIZE);
          const leftPct = clampPercent(((col + 0.5) / GRID_SIZE) * 100);
          const topPct = clampPercent(((row + 0.5) / GRID_SIZE) * 100, 12, 88);
          const isBlast = popup.isLv5Blast;
          const isGold = popup.isLv5Produce || popup.combo >= 2;

          return (
            <div
              key={popup.key}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
            >
              <motion.div
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 6, scale: isBlast ? 0.72 : 0.86 }
                }
                animate={
                  reducedMotion
                    ? { opacity: [0, 1, 0] }
                    : {
                        opacity: [0, 1, 1, 0],
                        y: isBlast ? [6, -12, -26] : [6, -10, -22],
                        scale: isBlast ? [0.72, 1.18, 1.02] : [0.86, 1.05, 0.98],
                      }
                }
                exit={{ opacity: 0 }}
                transition={{
                  duration: isBlast ? blastPopupDurationSec : popupDurationSec,
                  ease: 'easeOut',
                }}
                className="inline-flex items-center gap-1 whitespace-nowrap font-gameNum font-bold tracking-tight"
              >
                {isBlast && <AlchemyDiamond className="w-2 h-2" fill="#B695F8" />}
                <span
                  className={
                    isBlast
                      ? isFullscreen
                        ? 'text-lg sm:text-xl'
                        : 'text-xl sm:text-2xl'
                      : isGold
                        ? isFullscreen
                          ? 'text-sm sm:text-base'
                          : 'text-base sm:text-lg'
                        : isFullscreen
                          ? 'text-xs sm:text-sm'
                          : 'text-sm sm:text-base'
                  }
                  style={
                    isBlast
                      ? {
                          color: '#F5F0E6',
                          textShadow:
                            '0 0 12px rgba(182, 149, 248, 0.95), 0 0 22px rgba(212, 180, 117, 0.65), 0 2px 4px rgba(0, 0, 0, 0.9)',
                        }
                      : isGold
                        ? {
                            color: '#EBD5A7',
                            textShadow:
                              '0 0 10px rgba(212, 180, 117, 0.7), 0 2px 4px rgba(0, 0, 0, 0.9)',
                          }
                        : {
                            color: '#F4F2EC',
                            textShadow: '0 2px 5px rgba(0, 0, 0, 0.92)',
                          }
                  }
                >
                  +{popup.score.toLocaleString()}
                </span>
                {isBlast && <AlchemyDiamond className="w-2 h-2" fill="#EBD5A7" />}
              </motion.div>
            </div>
          );
        })}
      </AnimatePresence>

      <AnimatePresence>
        {banner && (
          <div className="absolute top-[5%] inset-x-0 flex flex-col items-center gap-1 z-30">
            <motion.div
              key={banner.key}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.88 }}
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, scale: bannerTier === 3 ? 1.04 : 1 }
              }
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.94 }}
              transition={{ duration: 0.2 / safeScale, ease: 'easeOut' }}
              className="relative px-3.5 py-1 flex items-center gap-2"
              style={{
                filter:
                  bannerTier === 3
                    ? 'drop-shadow(0 4px 16px rgba(182, 149, 248, 0.42))'
                    : bannerTier === 2
                      ? 'drop-shadow(0 4px 12px rgba(212, 180, 117, 0.34))'
                      : 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.6))',
              }}
            >
              <AlchemyPlateFrame tier={bannerTier} />
              <AlchemyDiamond
                className="w-1.5 h-1.5 relative z-10"
                fill={bannerTier === 3 ? '#B695F8' : '#D4B475'}
              />

              {banner.combo >= 2 ? (
                <span className="relative z-10 inline-flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="font-gameTitle text-[10px] sm:text-[11px] font-bold tracking-[0.14em] text-[#BBBDBA]">
                    {t('feedback.combo', { defaultValue: 'COMBO' })}
                  </span>
                  <span
                    className={`font-gameNum font-extrabold leading-none ${
                      bannerTier === 3
                        ? 'text-base sm:text-lg text-[#E9D5FF]'
                        : bannerTier === 2
                          ? 'text-base text-[#EBD5A7]'
                          : 'text-sm sm:text-base text-[#F4F2EC]'
                    }`}
                  >
                    ×{banner.combo}
                  </span>
                  {banner.comboMult100 > 100 && (
                    <span className="font-gameNum text-[10px] font-semibold text-[#D4B475]">
                      {formatMultiplier(banner.comboMult100)}
                    </span>
                  )}
                </span>
              ) : banner.isLv5Blast ? (
                <span className="relative z-10 font-gameSerif text-xs font-bold tracking-[0.12em] text-[#E9D5FF] whitespace-nowrap">
                  {t('feedback.lv5Blast', { defaultValue: '終極引爆' })}
                </span>
              ) : (
                <span className="relative z-10 inline-flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="font-gameSerif text-[11px] font-bold tracking-wider text-[#EBD5A7]">
                    {t('feedback.multi', { count: banner.multiCount, defaultValue: `${banner.multiCount} 連消` })}
                  </span>
                  {banner.multiMult100 > 100 && (
                    <span className="font-gameNum text-[10px] font-semibold text-[#D4B475]">
                      {formatMultiplier(banner.multiMult100)}
                    </span>
                  )}
                </span>
              )}

              <AlchemyDiamond
                className="w-1.5 h-1.5 relative z-10"
                fill={bannerTier === 3 ? '#EBD5A7' : '#D4B475'}
              />
            </motion.div>

            {banner.combo >= 2 && banner.multiCount >= 2 && (
              <motion.div
                key={`${banner.key}-multi`}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 / safeScale }}
                className="px-2.5 py-0.5 rounded-[3px] bg-[#151617]/88 border border-[#D4B475]/50 inline-flex items-baseline gap-1.5 whitespace-nowrap shadow-md"
              >
                <span className="text-[10px] font-gameSerif font-semibold tracking-wider text-[#EBD5A7]">
                  {t('feedback.multi', { count: banner.multiCount, defaultValue: `${banner.multiCount} 連消` })}
                </span>
                {banner.multiMult100 > 100 && (
                  <span className="text-[10px] font-gameNum font-semibold text-[#BBBDBA]">
                    {formatMultiplier(banner.multiMult100)}
                  </span>
                )}
              </motion.div>
            )}
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {summary && (
          <div className="absolute bottom-[5.5%] inset-x-0 flex justify-center z-30">
            <motion.div
              key={summary.key}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.92 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.22 / safeScale, ease: 'easeOut' }}
              className="relative px-3.5 py-1 inline-flex items-center gap-2 whitespace-nowrap"
              style={{ filter: 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.72))' }}
            >
              <AlchemyPlateFrame tier={summary.combo >= 4 ? 3 : 2} />
              <AlchemyDiamond className="w-1.5 h-1.5 relative z-10" fill="#D4B475" />
              <span className="relative z-10 text-[10px] font-gameSerif font-semibold tracking-wider text-[#BBBDBA]">
                {t('feedback.total', { defaultValue: '連擊總分' })}
              </span>
              <span className="relative z-10 font-gameNum text-sm sm:text-base font-bold text-[#EBD5A7]">
                +{summary.score.toLocaleString()}
              </span>
              <AlchemyDiamond className="w-1.5 h-1.5 relative z-10" fill="#D4B475" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

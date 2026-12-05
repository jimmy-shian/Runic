import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SoundType } from '../types';
import { STAGES } from '../src/game/stageCatalog';
import {
  ChallengeVerifyResult,
  VerifiedChallenge,
  verifyChallengeCode,
} from '../src/game/shareCode';
import {
  getStageProgressSummary,
  isStageMainlineUnlocked,
  StageStorageData,
} from '../src/lib/stageStorage';
import { formatStageGoalLabel } from './StageResultModal';
import { UnifiedMenuDropdown } from './ActionButtons';
import { StageSolutionPanel } from './StageSolutionPanel';

export interface HomeHubProps {
  stageStorage: StageStorageData;
  endlessSummary: { score: number; moves: number; hasSave: boolean };
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenCollection: () => void;
  onOpenHelp: () => void;
  onEnterEndless: () => void;
  onSelectStage: (stageId: number, resume?: boolean) => void;
  onChallengeParsed: (challenge: VerifiedChallenge) => void;
  onShareStageBest: (stageId: number) => void;
  onWatchStageSolution: (stageId: number) => void;
  playSound: (type: SoundType) => void;
}

/**
 * 首頁大廳：
 * 獨立卡片式分層（品牌總覽／無盡煉金／八關試煉／好友戰帖／3★ 正解攻略），
 * 確保每個功能區塊有清楚邊界與視覺呼吸空間。
 */
export const HomeHub: React.FC<HomeHubProps> = ({
  stageStorage,
  endlessSummary,
  soundEnabled,
  onToggleSound,
  onOpenCollection,
  onOpenHelp,
  onEnterEndless,
  onSelectStage,
  onChallengeParsed,
  onShareStageBest,
  onWatchStageSolution,
  playSound,
}) => {
  const { t } = useTranslation();
  const [challengeInput, setChallengeInput] = useState('');
  const [challengeError, setChallengeError] = useState<string | null>(null);

  const summary = useMemo(() => getStageProgressSummary(stageStorage), [stageStorage]);

  // 目前焦點主關卡 (優先顯示 activeRun，或尚未通關的第一個已解鎖關卡，預設 S1)
  const currentHeroStageId = useMemo(() => {
    if (stageStorage.activeRun?.stageId) return stageStorage.activeRun.stageId;
    for (const stage of STAGES) {
      if (!stageStorage.records[stage.id]?.clearedMainline) {
        return stage.id;
      }
    }
    return 1;
  }, [stageStorage]);

  const heroStage = useMemo(() => {
    return STAGES.find((s) => s.id === currentHeroStageId) ?? STAGES[0];
  }, [currentHeroStageId]);

  const heroUnlocked = isStageMainlineUnlocked(heroStage.id, stageStorage);
  const heroHasActiveRun = stageStorage.activeRun?.stageId === heroStage.id;
  const heroStageName = t(heroStage.nameKey, { defaultValue: heroStage.defaultName });
  const heroGoalSummary = heroStage.goals
    .map((g) => formatStageGoalLabel(g, t))
    .join('  ·  ');

  const formatVerifyError = (
    res: Extract<ChallengeVerifyResult, { ok: false }>,
  ): string => {
    if (res.errorCode === 'outdated_rules') {
      return t('challenge.errors.outdated_rules', {
        version: res.rulesVersion ?? '?',
      });
    }
    if (res.errorCode === 'invalid_move') {
      return t('challenge.errors.invalid_move', {
        move: (res.failedMoveIndex ?? 0) + 1,
      });
    }
    return t(`challenge.errors.${res.errorCode}`, {
      defaultValue: t('challenge.errors.unknown', { defaultValue: '戰帖碼無效，請確認後再試。' }),
    });
  };

  const runChallengeParse = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      playSound('invalid');
      setChallengeError(t('challenge.errors.no_code_found', { defaultValue: '找不到有效的戰帖碼。' }));
      return;
    }

    const res = verifyChallengeCode(trimmed);
    if ('challenge' in res) {
      playSound('levelup');
      setChallengeError(null);
      setChallengeInput('');
      onChallengeParsed(res.challenge);
    } else {
      playSound('invalid');
      setChallengeError(formatVerifyError(res));
    }
  };

  const handleStageClick = (stageId: number, unlocked: boolean, hasActiveRun: boolean) => {
    if (!unlocked && !hasActiveRun) {
      playSound('invalid');
      return;
    }
    playSound('click');
    onSelectStage(stageId, hasActiveRun);
  };

  return (
    <div className="w-full h-full overflow-y-auto overflow-x-hidden no-scrollbar pb-7 select-none text-[#F3EAD8]">
      <div className="w-full max-w-md mx-auto flex flex-col">
        <section className="bg-[#14110E] px-4 sm:px-5 pt-3 pb-5">
          <header className="relative">
            <div className="flex items-center justify-between gap-3">
              <h1 className="font-gameTitle font-extrabold text-3xl sm:text-4xl tracking-widest text-[#F3EAD8] leading-none">
                RUNIC
              </h1>

              <UnifiedMenuDropdown
                inGame={false}
                soundEnabled={soundEnabled}
                onToggleSound={onToggleSound}
                onOpenCollection={onOpenCollection}
                onOpenHelp={onOpenHelp}
                playSound={playSound}
              />
            </div>

            <p className="text-[11px] sm:text-xs text-[#9B8D7A] mt-2 tracking-wide leading-snug font-gameSans">
              {t('home.subtitle', { defaultValue: '八關煉金試煉 · 同盤面對決' })}
            </p>
          </header>

          <div className="grid grid-cols-3 divide-x divide-[#3A2E22] mt-4 pt-3 border-t border-[#3A2E22]">
            <div className="min-w-0 pr-3">
              <div className="text-[10px] text-[#9B8D7A] font-medium tracking-wide whitespace-nowrap">
                {t('home.endlessScoreLabelShort', { defaultValue: '無盡最高' })}
              </div>
              <div className="flex items-baseline gap-0.5 mt-1 whitespace-nowrap font-gameNum font-bold text-base sm:text-lg text-[#F3EAD8] tracking-tight leading-none">
                <span>{endlessSummary.score.toLocaleString()}</span>
              </div>
            </div>

            <div className="min-w-0 px-3">
              <div className="text-[10px] text-[#9B8D7A] font-medium tracking-wide whitespace-nowrap">
                {t('home.clearedLabelShort', { defaultValue: '試煉' })}
              </div>
              <div className="flex items-baseline gap-0.5 mt-1 whitespace-nowrap font-gameNum font-bold text-base sm:text-lg text-[#F3EAD8] tracking-tight leading-none">
                <span>{summary.clearedCount}</span>
                <span className="text-[11px] text-[#736654] font-normal">/{summary.totalStages}</span>
              </div>
            </div>

            <div className="min-w-0 pl-3">
              <div className="text-[10px] text-[#9B8D7A] font-medium tracking-wide whitespace-nowrap">
                {t('home.starsLabelShort', { defaultValue: '累積星等' })}
              </div>
              <div className="flex items-baseline gap-0.5 mt-1 whitespace-nowrap font-gameNum font-bold text-base sm:text-lg text-[#E6C272] tracking-tight leading-none">
                <span>{summary.totalStars}</span>
                <span className="text-[11px] text-[#736654] font-normal">/{summary.maxStars}★</span>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[#1F1812] border-t border-[#5C4936]/80 px-4 sm:px-5 py-5">
          <div className="text-[10px] font-gameTitle tracking-[0.2em] text-[#C89B54] uppercase">
            {t('home.endlessTag', { defaultValue: '主要遊玩' })}
          </div>
          <h2 className="text-2xl sm:text-3xl font-gameSerif font-bold text-[#F3EAD8] mt-1 tracking-tight">
            {t('home.endlessTitle', { defaultValue: '無盡煉金模式' })}
          </h2>
          <p className="text-xs text-[#B5A690] mt-1 leading-relaxed">
            {endlessSummary.hasSave
              ? t('home.endlessStats', {
                  score: endlessSummary.score.toLocaleString(),
                  moves: endlessSummary.moves,
                  defaultValue: `存檔 ${endlessSummary.score} 分 · ${endlessSummary.moves} 步`,
                })
              : t('home.endlessFresh', { defaultValue: '自由合成高階符文，無限累積高分' })}
          </p>

          <button
            type="button"
            onClick={() => {
              playSound('click');
              onEnterEndless();
            }}
            className="w-full h-12 bg-[#F3EAD8] hover:bg-white text-[#14110E] rounded-[6px] px-5 flex items-center justify-between font-bold text-sm tracking-wide mt-4 active:scale-[0.99] transition shadow-md"
          >
            <span className="font-gameSans tracking-wider">
              {endlessSummary.hasSave
                ? t('home.endlessResume', { defaultValue: '繼續無盡' })
                : t('home.endlessStart', { defaultValue: '開始無盡' })}
            </span>
            <span className="text-lg leading-none font-bold">→</span>
          </button>
        </section>

        <section className="bg-[#14110E] border-t border-[#5C4936]/80 px-4 sm:px-5 py-5">
          <div className="border-l-2 border-[#C89B54] pl-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-gameTitle tracking-widest text-[#C89B54]">
                {t('home.currentStagePrefix', { defaultValue: '目前試煉' })} · {String(heroStage.id).padStart(2, '0')}
              </div>
              <span className="text-[11px] font-mono-num text-[#8C7D69] whitespace-nowrap">
                {t('home.parShort', { par: heroStage.parMoves, defaultValue: `標準 ${heroStage.parMoves} 步` })}
              </span>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-lg sm:text-xl font-gameSerif font-bold text-[#F3EAD8] tracking-tight">
                  {heroStageName}
                </h3>
                <p className="text-[11px] text-[#CBBFA9] mt-0.5 leading-snug">
                  {heroGoalSummary}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleStageClick(heroStage.id, heroUnlocked, heroHasActiveRun)}
                className="shrink-0 whitespace-nowrap h-10 px-4 rounded-[6px] bg-[#2B2219] hover:bg-[#382C20] border border-[#5C4936] text-[#F3EAD8] font-medium text-xs tracking-wide flex items-center gap-1.5 active:scale-[0.98] transition"
              >
                <span>
                  {heroHasActiveRun
                    ? t('home.resumeStage', { defaultValue: '繼續試煉' })
                    : t('home.playStage', { defaultValue: '開始試煉' })}
                </span>
                <span className="leading-none">→</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 pt-3.5 border-t border-[#3A2E22] mb-1.5">
            <span className="text-[11px] font-bold tracking-wider text-[#CBBFA9]">
              {t('home.stagesTitle', { defaultValue: '八關試煉' })}
            </span>
            <span className="text-[10px] font-mono-num text-[#8C7D69]">
              01 – 08
            </span>
          </div>

          <div className="flex flex-col divide-y divide-[#33281E]">
            {STAGES.map((stage) => {
              const unlocked = isStageMainlineUnlocked(stage.id, stageStorage);
              const record = stageStorage.records[stage.id];
              const isCurrent = stage.id === heroStage.id;
              const hasActiveRun = stageStorage.activeRun?.stageId === stage.id;
              const sName = t(stage.nameKey, { defaultValue: stage.defaultName });

              return (
                <div
                  key={stage.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleStageClick(stage.id, unlocked, hasActiveRun)}
                  className={`flex items-center justify-between gap-2 py-2.5 text-xs transition select-none ${
                    isCurrent ? 'bg-[#2B2219] border border-[#5C4936]/70 rounded-[6px] px-2.5 -mx-1.5 my-0.5' : ''
                  } ${unlocked || hasActiveRun ? 'cursor-pointer hover:text-white' : 'cursor-not-allowed opacity-50'}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="font-gameTitle text-xs text-[#9B8D7A] shrink-0">
                      {String(stage.id).padStart(2, '0')}
                    </span>
                    <span
                      className={`font-medium leading-snug ${
                        isCurrent ? 'text-[#F3EAD8]' : unlocked ? 'text-[#CBBFA9]' : 'text-[#736654]'
                      }`}
                    >
                      {sName}
                    </span>
                    {isCurrent && (
                      <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-[#D4B475] leading-none">
                        · {t('home.currentTag', { defaultValue: '目前' })}
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] font-mono-num shrink-0 whitespace-nowrap">
                    {record ? (
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="text-[10px] text-[#E6C272] tracking-tighter">
                          {'★'.repeat(record.stars)}
                        </span>
                        <span className="text-[#F3EAD8] font-bold">
                          {t('home.bestMovesShort', { moves: record.bestMoves, defaultValue: `${record.bestMoves} 步` })}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playSound('click');
                            onShareStageBest(stage.id);
                          }}
                          className="text-[#C89B54] hover:text-[#F3EAD8] underline text-[10px] whitespace-nowrap"
                        >
                          {t('home.shareBestShort', { defaultValue: '戰帖' })}
                        </button>
                      </div>
                    ) : unlocked ? (
                      <span className="text-[#9B8D7A]">
                        {t('home.limitShort', { limit: stage.moveLimit, defaultValue: `上限 ${stage.moveLimit} 步` })}
                      </span>
                    ) : (
                      <span className="text-[#736654]">
                        {t('home.unlockNeedPrev', { code: `S${Math.max(1, stage.id - 1)}`, defaultValue: `需過 S${Math.max(1, stage.id - 1)}` })}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-[#1F1812] border-t border-[#5C4936]/80 px-4 sm:px-5 py-5">
          <div className="flex flex-col gap-0.5 mb-2.5">
            <span className="text-xs font-bold text-[#F3EAD8] tracking-wide">
              {t('home.challengeTitle', { defaultValue: '好友戰帖' })}
            </span>
            <span className="text-[11px] text-[#9B8D7A] leading-snug">
              {t('home.challengeHint', { defaultValue: '貼上戰報、RN1 碼或分享連結' })}
            </span>
          </div>
          <div className="flex items-center gap-2 w-full min-w-0">
            <input
              type="text"
              value={challengeInput}
              onChange={(e) => {
                setChallengeInput(e.target.value);
                if (challengeError) setChallengeError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runChallengeParse(challengeInput);
                }
              }}
              placeholder={t('home.challengePlaceholderShort', { defaultValue: '貼上戰帖碼 RN1-R-...' })}
              className="min-w-0 flex-1 h-9 rounded-[5px] bg-[#120E0B] border border-[#4A3B2B] focus:border-[#C89B54] focus:outline-none px-2.5 text-xs font-mono-num text-[#F3EAD8] placeholder:text-[#736654]"
            />
            <button
              type="button"
              onClick={() => runChallengeParse(challengeInput)}
              className="shrink-0 whitespace-nowrap h-9 px-3.5 rounded-[5px] bg-[#2B2219] hover:bg-[#382C20] border border-[#5C4936] text-[#F3EAD8] text-xs font-medium tracking-wide active:scale-95 transition"
            >
              {t('home.parse', { defaultValue: '解析' })}
            </button>
          </div>
          {challengeError && (
            <p className="mt-1.5 text-[11px] text-rose-300 leading-snug">
              {challengeError}
            </p>
          )}
        </section>

        <StageSolutionPanel
          defaultStageId={heroStage.id}
          onWatchSolution={onWatchStageSolution}
          playSound={playSound}
        />
      </div>
    </div>
  );
};

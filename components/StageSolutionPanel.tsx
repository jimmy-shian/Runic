import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STAGES } from '../src/game/stageCatalog';
import { getStageSolutionGuide, SolutionStepDetail } from '../src/game/stageSolutions';
import { getRuneImageUrl } from '../runeAssets';
import { SoundType } from '../types';

export interface StageSolutionPanelProps {
  defaultStageId?: number;
  onWatchSolution: (stageId: number) => void;
  playSound: (type: SoundType) => void;
}

const RHYTHM_DOT_COLOR: Record<SolutionStepDetail['rhythmTier'], string> = {
  none: 'bg-[#475569]',
  basic: 'bg-[#6FA9CE]',
  good: 'bg-[#5BC290]',
  great: 'bg-[#E6C272]',
  epic: 'bg-[#B695F8]',
};

export const StageSolutionPanel: React.FC<StageSolutionPanelProps> = ({
  defaultStageId = 1,
  onWatchSolution,
  playSound,
}) => {
  const { t } = useTranslation();
  const [selectedStageId, setSelectedStageId] = useState<number>(defaultStageId);
  const [showSteps, setShowSteps] = useState<boolean>(false);

  const stage = useMemo(
    () => STAGES.find(item => item.id === selectedStageId) ?? STAGES[0],
    [selectedStageId],
  );
  const guide = useMemo(() => getStageSolutionGuide(stage.id), [stage.id]);
  const stageName = t(stage.nameKey, { defaultValue: stage.defaultName });

  return (
    <section className="bg-[#14110E] border-t border-[#5C4936]/80 px-4 sm:px-5 pt-5 pb-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-gameTitle tracking-widest text-[#C89B54]">
            {t('home.solutionTag', { defaultValue: '3★ 正解攻略' })}
          </div>
          <h3 className="text-sm font-bold text-[#F3EAD8] mt-1 tracking-wide">
            {t('home.solutionTitle', { defaultValue: '三星通關答案與示範' })}
          </h3>
          <p className="text-[11px] text-[#9B8D7A] mt-0.5 leading-snug">
            {t('home.solutionHint', { defaultValue: '選擇關卡即可觀看 3★ 正解重播或對照每步走法' })}
          </p>
        </div>

        <span className="shrink-0 whitespace-nowrap text-xs font-gameNum font-bold text-[#E6C272] pt-0.5">
          ★★★
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 mt-3">
        {STAGES.map(item => {
          const active = item.id === stage.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playSound('click');
                setSelectedStageId(item.id);
              }}
              className={`h-8 rounded-[5px] border text-xs font-gameNum font-semibold transition active:scale-95 ${
                active
                  ? 'bg-[#2E2419] border-[#C89B54] text-[#F3EAD8]'
                  : 'bg-[#17120E] hover:bg-[#261E16] border-[#433629] text-[#B5A690] hover:text-[#F3EAD8]'
              }`}
            >
              {item.code}
            </button>
          );
        })}
      </div>

      {guide && (
        <div className="mt-3 pt-3 border-t border-[#3A2E22]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-gameSerif text-sm font-bold text-[#F3EAD8]">
                  {stage.code} {stageName}
                </span>
                <span className="text-[11px] text-[#E6C272] leading-none">★★★</span>
              </div>
              <div className="text-[11px] text-[#B5A690] mt-1 font-mono-num leading-snug">
                {t('home.solutionSummary', {
                  moves: guide.clearMoves,
                  score: guide.clearScore.toLocaleString(),
                  gold: stage.goldMoves,
                  defaultValue: `${guide.clearMoves} 步通關 · ${guide.clearScore.toLocaleString()} 分（3★ ≤${stage.goldMoves} 步）`,
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-3 w-full">
            <button
              type="button"
              onClick={() => {
                playSound('click');
                onWatchSolution(stage.id);
              }}
              className="flex-[1_1_168px] min-w-0 min-h-[38px] rounded-[5px] bg-[#E6C272] hover:bg-[#EBD5A7] text-[#14110E] font-bold text-xs px-3 py-2 text-center leading-tight tracking-wide active:scale-[0.98] transition"
            >
              {t('home.watchSolutionReplay', { defaultValue: '觀看 3★ 正解重播' })}
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('click');
                setShowSteps(prev => !prev);
              }}
              className="flex-[0_1_auto] min-w-[84px] min-h-[38px] rounded-[5px] bg-[#2B2219] hover:bg-[#382C20] border border-[#5C4936] text-[#F3EAD8] text-xs font-medium px-3 py-2 text-center leading-tight active:scale-[0.98] transition"
            >
              {showSteps
                ? t('home.hideSolutionSteps', { defaultValue: '收合步驟' })
                : t('home.showSolutionSteps', { defaultValue: '步驟拆解' })}
            </button>
          </div>

          {showSteps && (
            <div className="mt-3 pt-2.5 border-t border-[#3A2E22] flex flex-col divide-y divide-[#33281E]">
              <div className="pb-1.5 text-[10px] text-[#9B8D7A]">
                {t('home.solutionCoordLegend', { defaultValue: '座標為（列, 欄），由上到下 1~6、由左到右 1~6' })}
              </div>

              {guide.steps.map(step => (
                <div
                  key={step.stepNumber}
                  className="flex items-center justify-between gap-2 py-2 text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-gameNum text-[10px] font-bold text-[#D4B475] w-5 shrink-0">
                      {String(step.stepNumber).padStart(2, '0')}
                    </span>

                    {step.kind === 'swap' && step.to ? (
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <img
                          src={getRuneImageUrl(step.from.runeType, step.from.runeLevel)}
                          alt={step.from.runeType}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                        <span className="font-mono-num text-[#F3EAD8]">
                          ({step.from.row},{step.from.col})
                        </span>
                        <span className="text-[#D4B475] font-bold">
                          {step.direction === 'right' ? '↔' : '↕'}
                        </span>
                        <img
                          src={getRuneImageUrl(step.to.runeType, step.to.runeLevel)}
                          alt={step.to.runeType}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                        <span className="font-mono-num text-[#F3EAD8]">
                          ({step.to.row},{step.to.col})
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <img
                          src={getRuneImageUrl(step.from.runeType, step.from.runeLevel)}
                          alt={step.from.runeType}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                        <span className="font-mono-num text-[#F3EAD8]">
                          ({step.from.row},{step.from.col})
                        </span>
                        <span className="text-rose-300 font-medium whitespace-nowrap">
                          {t('home.solutionDiscardAction', { defaultValue: '拖出銷毀' })}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap font-mono-num">
                    {step.stepScore > 0 ? (
                      <span className="text-[10px] text-[#CBBFA9]">
                        +{step.stepScore}
                        {step.stepCombo > 1 ? ` · C${step.stepCombo}` : ''}
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#736654]">
                        {t('home.solutionSetupStep', { defaultValue: '鋪路' })}
                      </span>
                    )}
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${RHYTHM_DOT_COLOR[step.rhythmTier]}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

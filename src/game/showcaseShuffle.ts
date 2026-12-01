import { RuneLevel, RuneType } from '../../types';
import { getRuneImageUrl, ORDERED_ELEMENTS } from '../../runeAssets';

export interface ShowcaseStep {
  type: RuneType;
  level: RuneLevel;
}

export const SHOWCASE_LEVELS: readonly RuneLevel[] = [
  RuneLevel.Drop,
  RuneLevel.Gem,
  RuneLevel.Crystal,
  RuneLevel.Tome,
  RuneLevel.Blade,
];

const LAST_SHOWCASE_STORAGE_KEY = 'runic.lastShowcaseElements';

const isSameElementOrder = (a: readonly RuneType[], b: readonly RuneType[]): boolean =>
  a.length === b.length && a.every((item, idx) => item === b[idx]);

/**
 * 每次開場從 5 元素池隨機分配至 Lv1~Lv5（Fisher-Yates 洗牌）：
 * - 嚴格保證同一組內 5 個 Lv 對應 5 個互不重複的元素。
 * - 若提供 previousTypes 且洗牌結果與上次完全相同，會再洗牌或位移確保組合不同。
 */
export function createRandomShowcaseSteps(
  random: () => number = Math.random,
  previousTypes?: readonly RuneType[],
): ShowcaseStep[] {
  const pool = [...ORDERED_ELEMENTS];

  const shuffleInPlace = (items: RuneType[]) => {
    for (let i = items.length - 1; i > 0; i--) {
      const r = random();
      const clamped = Number.isFinite(r) ? Math.min(0.999999, Math.max(0, r)) : 0;
      const j = Math.floor(clamped * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    shuffleInPlace(pool);
    if (!previousTypes || !isSameElementOrder(pool, previousTypes)) {
      break;
    }
  }

  // 若隨機源為常數導致 5 次仍相同，強制循環位移 1 格確保組合不同且不重複
  if (previousTypes && isSameElementOrder(pool, previousTypes) && pool.length > 1) {
    const first = pool.shift()!;
    pool.push(first);
  }

  return SHOWCASE_LEVELS.map((level, index) => ({
    type: pool[index],
    level,
  }));
}

/** 讀取前次開場元素排列並產出全新不重複組合，同時寫回 sessionStorage 避免連續同組合。 */
export function createSessionShowcaseSteps(random: () => number = Math.random): ShowcaseStep[] {
  let previousTypes: RuneType[] | undefined;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(LAST_SHOWCASE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === ORDERED_ELEMENTS.length) {
          previousTypes = parsed as RuneType[];
        }
      }
    }
  } catch {
    previousTypes = undefined;
  }

  const steps = createRandomShowcaseSteps(random, previousTypes);

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(
        LAST_SHOWCASE_STORAGE_KEY,
        JSON.stringify(steps.map((step) => step.type)),
      );
    }
  } catch {
    // 忽略隱私模式或儲存空間受限
  }

  return steps;
}

/**
 * 依元素取得對應的開場底圖（使用專案既有的 5 元素 Lv5 終極形態高解析圖騰，
 * 與 ALL_RUNE_ASSETS 共用預載快取，確保即時切換不閃爍）。
 */
export function getElementBackdropUrl(type: RuneType): string {
  return getRuneImageUrl(type, RuneLevel.Blade);
}

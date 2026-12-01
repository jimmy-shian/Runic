/**
 * Runic 關卡模式確定性 PRNG（純 32-bit 無號整數 Mulberry32，零浮點）
 *
 * 嚴格對齊 Core v1.1 規格，與 Python / Node.js 參考實作保持 0-bit 誤差一致。
 */

export const DROP_RNG_SALT = 0x9e3779b9;

export interface DeterministicRng {
  /** 推進內部狀態並回傳下一個 32-bit 無號整數（0 .. 0xFFFFFFFF）。 */
  nextUint32(): number;
  /** 取得目前 32-bit 無號整數內部狀態（供存檔續玩零漂移）。 */
  getState(): number;
  /**
   * 依權重表抽出索引（純整數取餘 `nextUint32() % total`）。
   * `forbiddenMask` 以 bitmask 排除指定索引；若全被排除則自動退回不排除。
   */
  pickWeightedIndex(weights: readonly number[], forbiddenMask?: number): number;
}

/** 由關卡主種子衍生掉落流種子。 */
export const deriveDropSeed = (seed: number): number => ((seed ^ DROP_RNG_SALT) >>> 0);

/** 建立純 32-bit 無號整數 Mulberry32 PRNG 實例。 */
export const createMulberry32 = (seed: number): DeterministicRng => {
  let state = seed >>> 0;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };

  const getState = (): number => state;

  const pickWeightedIndex = (weights: readonly number[], forbiddenMask = 0): number => {
    let mask = forbiddenMask;
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      if (weights[i] > 0 && !(mask & (1 << i))) {
        total += weights[i];
      }
    }
    if (total === 0) {
      for (let i = 0; i < weights.length; i++) {
        if (weights[i] > 0) {
          total += weights[i];
        }
      }
      mask = 0;
    }
    if (total <= 0) return 0;

    const r = nextUint32() % total;
    let acc = 0;
    for (let i = 0; i < weights.length; i++) {
      if (weights[i] > 0 && !(mask & (1 << i))) {
        acc += weights[i];
        if (r < acc) return i;
      }
    }
    return 0;
  };

  return {
    nextUint32,
    getState,
    pickWeightedIndex,
  };
};

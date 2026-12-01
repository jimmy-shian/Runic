/**
 * Runic L2 真跡回放碼（RN1-R-...）與 L1 短碼備援（RN1-S-...）編解碼與靜默重播驗真（Social v1.2）。
 */
import {
  BADGE_CODE_TO_ID,
  BADGE_META,
  computeStageStars,
  computeStageTotalScore,
  getStageById,
  StageBadgeId,
  StageDefinition,
} from './stageCatalog';
import {
  formatRhythmBar,
  MoveRhythmTier,
  replayStageActions,
  STAGE_ACTION_COUNT,
  StageRuntimeState,
} from './stageEngine';

export const SHARE_CODE_VERSION = 1;
export const SHARE_RULES_VERSION = 1;

export const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const CROCKFORD_VALUE_MAP: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  for (let i = 0; i < CROCKFORD_ALPHABET.length; i++) {
    map[CROCKFORD_ALPHABET[i]] = i;
  }
  map.O = 0;
  map.I = 1;
  map.L = 1;
  return map;
})();

/** Social v1.2 規定之分層抽取正則：先分離前綴與 body，僅對 body 正規化。 */
export const SHARE_CODE_REGEX = /RN[1IL]-?([RS])-?([0-9A-Za-z-]+)/i;

export interface ExtractedShareCode {
  mode: 'R' | 'S';
  rawMatch: string;
  normalizedBody: string;
  normalizedCode: string;
}

export interface L1SummaryInput {
  stageId: number;
  clearMoves: number;
  clearScore: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  badgeId: StageBadgeId;
  customSeed?: number;
  codeVer?: number;
  rulesVer?: number;
}

export type ShareCodeErrorCode =
  | 'no_code_found'
  | 'invalid_char'
  | 'too_short'
  | 'unsupported_version'
  | 'outdated_rules'
  | 'invalid_stage'
  | 'invalid_move_count'
  | 'invalid_length'
  | 'invalid_padding'
  | 'crc_mismatch'
  | 'invalid_action'
  | 'invalid_move'
  | 'early_clear'
  | 'not_cleared';

export interface VerifiedL2Challenge {
  mode: 'L2';
  code: string;
  codeVersion: number;
  rulesVersion: number;
  stageId: number;
  stage: StageDefinition;
  clearMoves: number;
  clearScore: number;
  totalScore: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  bigMergeCount: number;
  discardsUsed: number;
  stars: 0 | 1 | 2 | 3;
  badgeId: StageBadgeId;
  rhythm: MoveRhythmTier[];
  rhythmBar: string;
  actions: number[];
  replayState: StageRuntimeState;
}

export interface VerifiedL1Challenge {
  mode: 'L1';
  code: string;
  codeVersion: number;
  rulesVersion: number;
  stageId: number;
  stage: StageDefinition | null;
  customSeed: number | null;
  clearMoves: number;
  clearScore: number;
  totalScore: number;
  maxSingleMoveScore: number;
  maxCombo: number;
  stars: 0 | 1 | 2 | 3;
  badgeId: StageBadgeId;
}

export type VerifiedChallenge = VerifiedL2Challenge | VerifiedL1Challenge;

export type ChallengeVerifyResult =
  | { ok: true; challenge: VerifiedChallenge }
  | {
      ok: false;
      errorCode: ShareCodeErrorCode;
      detail?: string;
      rulesVersion?: number;
      failedMoveIndex?: number;
    };

export interface BuildShareTextParams {
  stage: StageDefinition;
  stageName?: string;
  clearMoves: number;
  clearScore: number;
  maxSingleMoveScore?: number;
  maxCombo?: number;
  stars: 0 | 1 | 2 | 3;
  badgeId: StageBadgeId;
  badgeLabel?: string;
  rhythm?: readonly MoveRhythmTier[];
  shareCode: string;
  shareUrl?: string;
  beatRival?: boolean;
}

/** 計算 CRC-16/CCITT-FALSE（poly=0x1021, init=0xFFFF）。 */
export const crc16CcittFalse = (bytes: Uint8Array): number => {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
};

const pushBits = (target: number[], value: number, width: number): void => {
  // 以無號整數安全處理 1..32 bits（避免 1 << 32 溢位）
  const normalized = value >>> 0;
  for (let shift = width - 1; shift >= 0; shift--) {
    target.push((normalized >>> shift) & 1);
  }
};

const readBits = (bits: readonly number[], offset: number, width: number): number => {
  let result = 0;
  for (let i = 0; i < width; i++) {
    result = result * 2 + bits[offset + i];
  }
  return result;
};

const packBitsToBytes = (bits: readonly number[], length: number): Uint8Array => {
  const byteCount = Math.ceil(length / 8);
  const bytes = new Uint8Array(byteCount);
  for (let i = 0; i < length; i++) {
    if (bits[i]) {
      const byteIdx = i >>> 3;
      const bitPos = 7 - (i & 7);
      bytes[byteIdx] |= 1 << bitPos;
    }
  }
  return bytes;
};

const formatGroupedBase32 = (prefix: 'RN1-R' | 'RN1-S', bits: readonly number[]): string => {
  const pad5 = (5 - (bits.length % 5)) % 5;
  const totalBits = bits.length + pad5;
  let raw = '';
  for (let pos = 0; pos < totalBits; pos += 5) {
    let val = 0;
    for (let k = 0; k < 5; k++) {
      const bit = pos + k < bits.length ? bits[pos + k] : 0;
      val = (val << 1) | bit;
    }
    raw += CROCKFORD_ALPHABET[val];
  }

  const groups: string[] = [];
  for (let i = 0; i < raw.length; i += 4) {
    groups.push(raw.slice(i, i + 4));
  }
  return `${prefix}-${groups.join('-')}`;
};

const groupBody = (cleanBody: string): string => {
  const groups: string[] = [];
  for (let i = 0; i < cleanBody.length; i += 4) {
    groups.push(cleanBody.slice(i, i + 4));
  }
  return groups.join('-');
};

/** 編碼 L2 真跡回放碼（`RN1-R-...`）。 */
export const encodeL2ReplayCode = (
  stageId: number,
  actions: readonly number[],
  options?: { codeVer?: number; rulesVer?: number },
): string => {
  const codeVer = options?.codeVer ?? SHARE_CODE_VERSION;
  const rulesVer = options?.rulesVer ?? SHARE_RULES_VERSION;
  if (!Number.isInteger(stageId) || stageId < 1 || stageId > 15) {
    throw new RangeError(`Invalid stageId for L2 replay code: ${stageId}`);
  }
  if (actions.length < 1 || actions.length > 63) {
    throw new RangeError(`Invalid moveCount for L2 replay code: ${actions.length}`);
  }

  const bits: number[] = [];
  pushBits(bits, codeVer, 3);
  pushBits(bits, 1, 1); // modeFlag = 1 (L2)
  pushBits(bits, stageId, 4);
  pushBits(bits, rulesVer, 4);
  pushBits(bits, actions.length, 6);

  for (const actionId of actions) {
    if (!Number.isInteger(actionId) || actionId < 0 || actionId >= STAGE_ACTION_COUNT) {
      throw new RangeError(`Invalid actionId for L2 replay code: ${actionId}`);
    }
    pushBits(bits, actionId, 7);
  }

  const payloadBytes = packBitsToBytes(bits, bits.length);
  const crc = crc16CcittFalse(payloadBytes);
  pushBits(bits, crc, 16);

  return formatGroupedBase32('RN1-R', bits);
};

/** 編碼 L1 短碼備援（`RN1-S-...`）。 */
export const encodeL1SummaryCode = (input: L1SummaryInput): string => {
  const codeVer = input.codeVer ?? SHARE_CODE_VERSION;
  const rulesVer = input.rulesVer ?? SHARE_RULES_VERSION;
  const hasCustomSeed = input.customSeed !== undefined && input.customSeed !== null;

  const bits: number[] = [];
  pushBits(bits, codeVer, 3);
  pushBits(bits, 0, 1); // modeFlag = 0 (L1)
  pushBits(bits, Math.max(0, Math.min(15, Math.floor(input.stageId))), 4);
  pushBits(bits, rulesVer, 4);
  pushBits(bits, hasCustomSeed ? 1 : 0, 1);
  if (hasCustomSeed) {
    pushBits(bits, input.customSeed! >>> 0, 32);
  }
  pushBits(bits, Math.max(0, Math.min(255, Math.floor(input.clearMoves))), 8);
  pushBits(bits, Math.max(0, Math.min(65535, Math.floor(input.clearScore))), 16);
  pushBits(bits, Math.max(0, Math.min(8191, Math.floor(input.maxSingleMoveScore))), 13);
  pushBits(bits, Math.max(0, Math.min(15, Math.floor(input.maxCombo))), 4);
  pushBits(bits, BADGE_META[input.badgeId]?.code ?? 0, 4);

  const payloadBytes = packBitsToBytes(bits, bits.length);
  const crc = crc16CcittFalse(payloadBytes);
  pushBits(bits, crc, 16);

  return formatGroupedBase32('RN1-S', bits);
};

/**
 * 從任意貼上文字、整段戰報或 URL（含 `?c=...`）分層抽取分享碼，
 * 並**僅對 body** 執行大寫化、去 `-`/空白、`O→0`、`I/L→1` 正規化。
 */
export const extractShareCode = (textOrUrl: string): ExtractedShareCode | null => {
  if (!textOrUrl || typeof textOrUrl !== 'string') return null;

  const candidates: string[] = [];
  const trimmed = textOrUrl.trim();

  // 若為 URL 或包含 ?c=... 參數，優先抽 c 參數並 decodeURIComponent
  const queryMatch = trimmed.match(/[?&]c=([^&#\s]+)/i);
  if (queryMatch) {
    try {
      candidates.push(decodeURIComponent(queryMatch[1]));
    } catch {
      candidates.push(queryMatch[1]);
    }
  }
  candidates.push(trimmed);

  for (const candidate of candidates) {
    const match = candidate.match(SHARE_CODE_REGEX);
    if (!match) continue;
    const mode = match[1].toUpperCase() as 'R' | 'S';
    const rawBody = match[2].replace(/-+$/g, '');
    const compactBody = rawBody.toUpperCase().replace(/[-\s]/g, '');
    if (!compactBody) continue;

    // 僅對 body 正規化容易混淆字元
    const normalizedBody = compactBody.replace(/O/g, '0').replace(/[IL]/g, '1');
    const normalizedCode = `RN1-${mode}-${groupBody(normalizedBody)}`;
    return {
      mode,
      rawMatch: match[0],
      normalizedBody,
      normalizedCode,
    };
  }

  return null;
};

const decodeBodyToBits = (
  normalizedBody: string,
): { ok: true; bits: number[] } | { ok: false; badChar: string } => {
  const bits: number[] = [];
  for (let i = 0; i < normalizedBody.length; i++) {
    const ch = normalizedBody[i];
    const val = CROCKFORD_VALUE_MAP[ch];
    if (val === undefined) {
      return { ok: false, badChar: ch };
    }
    pushBits(bits, val, 5);
  }
  return { ok: true, bits };
};

const hasOnlyZeroTrailingPadding = (bits: readonly number[], usedBits: number): boolean => {
  for (let i = usedBits; i < bits.length; i++) {
    if (bits[i] !== 0) return false;
  }
  return true;
};

/** 驗證並解碼 L2 真跡碼或 L1 摘要碼（含 CRC-16、padding 全 0 與 L2 5 道靜默重播驗真）。 */
export const verifyChallengeCode = (rawText: string): ChallengeVerifyResult => {
  const extracted = extractShareCode(rawText);
  if (!extracted) {
    return { ok: false, errorCode: 'no_code_found' };
  }

  const decoded = decodeBodyToBits(extracted.normalizedBody);
  if ('badChar' in decoded) {
    return { ok: false, errorCode: 'invalid_char', detail: decoded.badChar };
  }

  const { bits } = decoded;
  const totalBits = bits.length;

  if (extracted.mode === 'R') {
    // L2 至少要有 Header(12) + moveCount(6) + CRC(16) = 34 bits
    if (totalBits < 34) {
      return { ok: false, errorCode: 'too_short' };
    }

    const codeVer = readBits(bits, 0, 3);
    const modeFlag = readBits(bits, 3, 1);
    const stageId = readBits(bits, 4, 4);
    const rulesVer = readBits(bits, 8, 4);
    const moveCount = readBits(bits, 12, 6);

    if (codeVer !== SHARE_CODE_VERSION || modeFlag !== 1) {
      return { ok: false, errorCode: 'unsupported_version' };
    }
    if (rulesVer !== SHARE_RULES_VERSION) {
      return { ok: false, errorCode: 'outdated_rules', rulesVersion: rulesVer };
    }

    const stage = getStageById(stageId);
    if (!stage) {
      return { ok: false, errorCode: 'invalid_stage' };
    }

    if (moveCount < 1 || moveCount > stage.moveLimit) {
      return { ok: false, errorCode: 'invalid_move_count' };
    }

    const payloadBitsLen = 18 + moveCount * 7;
    const usedBits = payloadBitsLen + 16;
    if (totalBits < usedBits || totalBits - usedBits >= 5) {
      return { ok: false, errorCode: 'invalid_length' };
    }
    if (!hasOnlyZeroTrailingPadding(bits, usedBits)) {
      return { ok: false, errorCode: 'invalid_padding' };
    }

    const expectedCrc = crc16CcittFalse(packBitsToBytes(bits, payloadBitsLen));
    const gotCrc = readBits(bits, payloadBitsLen, 16);
    if (expectedCrc !== gotCrc) {
      return { ok: false, errorCode: 'crc_mismatch' };
    }

    const actions: number[] = [];
    for (let i = 0; i < moveCount; i++) {
      const actionId = readBits(bits, 18 + i * 7, 7);
      if (actionId >= STAGE_ACTION_COUNT) {
        return { ok: false, errorCode: 'invalid_action', failedMoveIndex: i };
      }
      actions.push(actionId);
    }

    const replay = replayStageActions(stageId, actions, stage);
    if (replay.firstClearMoveIndex !== null && replay.firstClearMoveIndex < moveCount - 1) {
      return {
        ok: false,
        errorCode: 'early_clear',
        failedMoveIndex: replay.firstClearMoveIndex,
      };
    }
    if (!replay.valid || !replay.finalState) {
      return {
        ok: false,
        errorCode: replay.errorReason === 'invalid_action_id' ? 'invalid_action' : 'invalid_move',
        failedMoveIndex: replay.failedMoveIndex,
      };
    }
    if (!replay.cleared || !replay.clearedExactlyOnLastMove) {
      return { ok: false, errorCode: 'not_cleared' };
    }

    return {
      ok: true,
      challenge: {
        mode: 'L2',
        code: extracted.normalizedCode,
        codeVersion: codeVer,
        rulesVersion: rulesVer,
        stageId,
        stage,
        clearMoves: replay.metrics.moves,
        clearScore: replay.metrics.score,
        totalScore: replay.totalScore,
        maxSingleMoveScore: replay.metrics.maxSingleMoveScore,
        maxCombo: replay.metrics.maxCombo,
        bigMergeCount: replay.metrics.bigMergeCount,
        discardsUsed: replay.metrics.discardsUsed,
        stars: replay.stars,
        badgeId: replay.badgeId,
        rhythm: replay.rhythm,
        rhythmBar: replay.rhythmBar,
        actions,
        replayState: replay.finalState,
      },
    };
  }

  // L1 短碼備援（mode === 'S'）
  // 最小長度（無 customSeed）：12 + 1 + 8 + 16 + 13 + 4 + 4 + 16 = 74 bits
  if (totalBits < 74) {
    return { ok: false, errorCode: 'too_short' };
  }

  const codeVer = readBits(bits, 0, 3);
  const modeFlag = readBits(bits, 3, 1);
  const stageId = readBits(bits, 4, 4);
  const rulesVer = readBits(bits, 8, 4);
  const customSeedFlag = readBits(bits, 12, 1);

  if (codeVer !== SHARE_CODE_VERSION || modeFlag !== 0) {
    return { ok: false, errorCode: 'unsupported_version' };
  }
  if (rulesVer !== SHARE_RULES_VERSION) {
    return { ok: false, errorCode: 'outdated_rules', rulesVersion: rulesVer };
  }

  const payloadBitsLen = customSeedFlag === 1 ? 90 : 58;
  const usedBits = payloadBitsLen + 16;
  if (totalBits < usedBits || totalBits - usedBits >= 5) {
    return { ok: false, errorCode: 'invalid_length' };
  }
  if (!hasOnlyZeroTrailingPadding(bits, usedBits)) {
    return { ok: false, errorCode: 'invalid_padding' };
  }

  const expectedCrc = crc16CcittFalse(packBitsToBytes(bits, payloadBitsLen));
  const gotCrc = readBits(bits, payloadBitsLen, 16);
  if (expectedCrc !== gotCrc) {
    return { ok: false, errorCode: 'crc_mismatch' };
  }

  let cursor = 13;
  let customSeed: number | null = null;
  if (customSeedFlag === 1) {
    customSeed = readBits(bits, cursor, 32) >>> 0;
    cursor += 32;
  }
  const clearMoves = readBits(bits, cursor, 8);
  cursor += 8;
  const clearScore = readBits(bits, cursor, 16);
  cursor += 16;
  const maxSingleMoveScore = readBits(bits, cursor, 13);
  cursor += 13;
  const maxCombo = readBits(bits, cursor, 4);
  cursor += 4;
  const badgeCode = readBits(bits, cursor, 4);

  const stage = getStageById(stageId) ?? null;
  const stars = stage ? computeStageStars(stage, clearMoves) : 0;
  const totalScore = stage ? computeStageTotalScore(stage, clearMoves, clearScore) : clearScore;
  const badgeId = BADGE_CODE_TO_ID[badgeCode] ?? 'none';

  return {
    ok: true,
    challenge: {
      mode: 'L1',
      code: extracted.normalizedCode,
      codeVersion: codeVer,
      rulesVersion: rulesVer,
      stageId,
      stage,
      customSeed,
      clearMoves,
      clearScore,
      totalScore,
      maxSingleMoveScore,
      maxCombo,
      stars,
      badgeId,
    },
  };
};

/** 產生含 Wordle 節奏條、稱號、步數/標準步數、分數與挑戰碼的社群分享文案。 */
export const buildShareText = (params: BuildShareTextParams): string => {
  const stageName = params.stageName ?? params.stage.defaultName;
  const badgeMeta = BADGE_META[params.badgeId] ?? BADGE_META.none;
  const badgeLabel = params.badgeLabel ?? badgeMeta.defaultLabel;
  const starBar = '⭐'.repeat(params.stars) + '☆'.repeat(Math.max(0, 3 - params.stars));
  const rhythmLine = params.rhythm && params.rhythm.length > 0 ? formatRhythmBar(params.rhythm) : '';

  const lines: string[] = [
    `🔮 Runic 試煉 ${params.stage.code}｜${stageName} ${starBar}`,
    `${badgeMeta.emoji} ${badgeLabel}${params.beatRival ? '（已擊敗對手戰帖！）' : ''}`,
    `🎯 ${params.clearMoves} 步通關（標準 ${params.stage.parMoves} 步）｜分數 ${params.clearScore.toLocaleString('en-US')}`,
  ];

  const extras: string[] = [];
  if (typeof params.maxSingleMoveScore === 'number' && params.maxSingleMoveScore > 0) {
    extras.push(`單步最高 ${params.maxSingleMoveScore}`);
  }
  if (typeof params.maxCombo === 'number' && params.maxCombo >= 2) {
    extras.push(`最高連鎖 C${params.maxCombo}`);
  }
  if (extras.length > 0) {
    lines.push(`⚡ ${extras.join('｜')}`);
  }

  if (rhythmLine) {
    lines.push(rhythmLine);
  }

  lines.push(`⚔️ 同盤面戰帖碼：${params.shareCode}`);
  if (params.shareUrl) {
    const separator = params.shareUrl.includes('?') ? '&' : '?';
    const hasParam = /[?&]c=/i.test(params.shareUrl);
    const link = hasParam
      ? params.shareUrl
      : `${params.shareUrl}${separator}c=${encodeURIComponent(params.shareCode)}`;
    lines.push(`🔗 ${link}`);
  }

  return lines.join('\n');
};

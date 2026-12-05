import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareText,
  CROCKFORD_ALPHABET,
  encodeL1SummaryCode,
  encodeL2ReplayCode,
  extractShareCode,
  verifyChallengeCode,
} from '../src/game/shareCode';
import { getStageById } from '../src/game/stageCatalog';
import { replayStageActions } from '../src/game/stageEngine';

/**
 * #21 驗證通過之官方實例真跡碼（Python + Node.js 跨端 0-bit 誤差鎖定基準）
 */
const VERIFIED_SAMPLES = [
  {
    stageId: 1,
    code: 'RN1-R-648G-G734-W46D-G',
    moves: 4,
    score: 1724,
    maxSingleMoveScore: 1004,
    maxCombo: 6,
    bigMergeCount: 4,
    rhythmBar: '🟩🟪⬜🟪',
  },
  {
    stageId: 5,
    code: 'RN1-R-6M8R-7323-5PC8-69G0',
    moves: 6,
    score: 1374,
    maxSingleMoveScore: 714,
    maxCombo: 2,
    bigMergeCount: 4,
    rhythmBar: '🟦🟪🟩🟩🟩🟨',
  },
  {
    stageId: 8,
    code: 'RN1-R-7095-EEB6-ASMC-E4JD-228G',
    moves: 9,
    score: 1529,
    maxSingleMoveScore: 533,
    maxCombo: 5,
    bigMergeCount: 1,
    rhythmBar: '⬜🟪⬜🟪⬜🟨🟩🟦🟪',
  },
] as const;

test('official #21 L2 replay codes round-trip decode, replay, and re-encode with 100% bit-exact parity', () => {
  for (const sample of VERIFIED_SAMPLES) {
    const res = verifyChallengeCode(sample.code);
    assert.equal(res.ok, true, `S${sample.stageId} sample code should verify: ${JSON.stringify(res)}`);
    if (!res.ok) continue;

    assert.equal(res.challenge.mode, 'L2');
    if (res.challenge.mode !== 'L2') continue;

    assert.equal(res.challenge.stageId, sample.stageId);
    assert.equal(res.challenge.clearMoves, sample.moves);
    assert.equal(res.challenge.clearScore, sample.score);
    assert.equal(res.challenge.maxSingleMoveScore, sample.maxSingleMoveScore);
    assert.equal(res.challenge.maxCombo, sample.maxCombo);
    assert.equal(res.challenge.bigMergeCount, sample.bigMergeCount);
    assert.equal(res.challenge.rhythmBar, sample.rhythmBar);
    assert.equal(res.challenge.stars, 3);
    assert.equal(res.challenge.badgeId, 'step_master');

    // 重新編碼須 100% 還原完全相同的真跡碼
    const reencoded = encodeL2ReplayCode(sample.stageId, res.challenge.actions);
    assert.equal(reencoded, sample.code);

    // 獨立呼叫 replayStageActions 應完全一致
    const replay = replayStageActions(sample.stageId, res.challenge.actions);
    assert.equal(replay.valid, true);
    assert.equal(replay.cleared, true);
    assert.equal(replay.clearedExactlyOnLastMove, true);
    assert.equal(replay.metrics.score, sample.score);
    assert.equal(replay.rhythmBar, sample.rhythmBar);
  }
});

test('extractShareCode parses wrapped Wordle share text, URL ?c= links, and Crockford O/I/L normalization safely', () => {
  const s5 = VERIFIED_SAMPLES[1];
  const stage5 = getStageById(5)!;
  const verified = verifyChallengeCode(s5.code);
  assert.equal(verified.ok, true);
  if (!verified.ok || verified.challenge.mode !== 'L2') return;

  // 1) 完整戰報文案（含 ?c=... 連結與多行文字）
  const shareText = buildShareText({
    stage: stage5,
    clearMoves: verified.challenge.clearMoves,
    clearScore: verified.challenge.clearScore,
    maxSingleMoveScore: verified.challenge.maxSingleMoveScore,
    maxCombo: verified.challenge.maxCombo,
    stars: verified.challenge.stars,
    badgeId: verified.challenge.badgeId,
    rhythm: verified.challenge.rhythm,
    shareCode: s5.code,
    shareUrl: 'https://home.yesolve-studio.workers.dev/runic',
    randomIndex: 0,
  });
  const shareLines = shareText.split('\n');
  assert.equal(shareLines.length, 2);
  assert.equal(shareText.includes(s5.rhythmBar), false);
  assert.equal(shareLines[1], `https://home.yesolve-studio.workers.dev/runic?c=${encodeURIComponent(s5.code)}`);
  assert.ok(shareText.includes(s5.code));

  const fromText = verifyChallengeCode(shareText);
  assert.equal(fromText.ok, true);
  if (fromText.ok) {
    assert.equal(fromText.challenge.code, s5.code);
  }

  // 2) URL query ?c= 與大小寫 / O→0 / I/L→1 混淆字元（前綴 RN1 寫成 RNL 或 RNI 仍能正確分層抽取）
  const confusedCode = s5.code.replace('RN1', 'rnL').replace(/0/g, 'o').toLowerCase();
  const url = `https://home.yesolve-studio.workers.dev/runic/?foo=bar&c=${encodeURIComponent(confusedCode)}#top`;
  const extracted = extractShareCode(url);
  assert.ok(extracted);
  assert.equal(extracted.normalizedCode, s5.code);

  const fromUrl = verifyChallengeCode(url);
  assert.equal(fromUrl.ok, true);
});

test('L2 verifier intercepts single-character tampering, trailing padding bit flips, extra trailing moves, and outdated rules', () => {
  for (const sample of VERIFIED_SAMPLES) {
    const base = verifyChallengeCode(sample.code);
    assert.equal(base.ok, true);
    if (!base.ok || base.challenge.mode !== 'L2') continue;

    // 1) 單字元頭 / 中 / 尾竄改 100% 攔截
    const bodyStart = 'RN1-R-'.length;
    const positions = [bodyStart, Math.floor((bodyStart + sample.code.length) / 2), sample.code.length - 1];
    for (let pos of positions) {
      if (sample.code[pos] === '-') pos += 1;
      const orig = sample.code[pos];
      const origVal = CROCKFORD_ALPHABET.indexOf(orig);
      // 翻轉最低位 bit（對最後一字元來說會直接命中 trailing padding bit！）
      const flipped = CROCKFORD_ALPHABET[origVal ^ 1];
      const tampered = sample.code.slice(0, pos) + flipped + sample.code.slice(pos + 1);
      const res = verifyChallengeCode(tampered);
      assert.equal(res.ok, false, `Tamper at pos ${pos} (${orig}->${flipped}) must fail for S${sample.stageId}`);
    }

    // 2) 精準驗證最後一字元只改 padding bit 必回傳 invalid_padding（S1 尾端有 3 bits padding）
    if (sample.stageId === 1) {
      const lastChar = sample.code[sample.code.length - 1]; // 'G' (val=16 = 10000b)
      const val = CROCKFORD_ALPHABET.indexOf(lastChar);
      const padFlipped = sample.code.slice(0, -1) + CROCKFORD_ALPHABET[val | 1]; // 10001b -> padding bit = 1
      const padRes = verifyChallengeCode(padFlipped);
      assert.equal(padRes.ok, false);
      if (!padRes.ok) {
        assert.equal(padRes.errorCode, 'invalid_padding');
      }
    }

    // 3) 尾端多塞 1 步必回傳 early_clear
    const withTrailingMove = encodeL2ReplayCode(sample.stageId, [...base.challenge.actions, 0]);
    const extraRes = verifyChallengeCode(withTrailingMove);
    assert.equal(extraRes.ok, false);
    if (!extraRes.ok) {
      assert.equal(extraRes.errorCode, 'early_clear');
    }

    // 4) 截短 1 步必回傳 not_cleared
    const truncated = encodeL2ReplayCode(sample.stageId, base.challenge.actions.slice(0, -1));
    const truncRes = verifyChallengeCode(truncated);
    assert.equal(truncRes.ok, false);
    if (!truncRes.ok) {
      assert.equal(truncRes.errorCode, 'not_cleared');
    }

    // 5) 舊版 rulesVer 須回傳 outdated_rules 友善錯誤碼
    const oldRules = encodeL2ReplayCode(sample.stageId, base.challenge.actions, { rulesVer: 2 });
    const oldRes = verifyChallengeCode(oldRules);
    assert.equal(oldRes.ok, false);
    if (!oldRes.ok) {
      assert.equal(oldRes.errorCode, 'outdated_rules');
      assert.equal(oldRes.rulesVersion, 2);
    }
  }

  // 非法字元 'U' 應被攔截
  const badCharRes = verifyChallengeCode('RN1-R-648G-G734-W46D-U');
  assert.equal(badCharRes.ok, false);
  if (!badCharRes.ok) {
    assert.equal(badCharRes.errorCode, 'invalid_char');
  }
});

test('L1 summary code supports standard and 32-bit customSeed round-trip and tamper detection', () => {
  const standardL1 = encodeL1SummaryCode({
    stageId: 7,
    clearMoves: 10,
    clearScore: 1450,
    maxSingleMoveScore: 413,
    maxCombo: 3,
    badgeId: 'step_master',
  });
  assert.ok(standardL1.startsWith('RN1-S-'));
  const dec1 = verifyChallengeCode(standardL1);
  assert.equal(dec1.ok, true);
  if (dec1.ok && dec1.challenge.mode === 'L1') {
    assert.equal(dec1.challenge.stageId, 7);
    assert.equal(dec1.challenge.customSeed, null);
    assert.equal(dec1.challenge.clearMoves, 10);
    assert.equal(dec1.challenge.clearScore, 1450);
    assert.equal(dec1.challenge.maxSingleMoveScore, 413);
    assert.equal(dec1.challenge.maxCombo, 3);
    assert.equal(dec1.challenge.badgeId, 'step_master');
    assert.equal(dec1.challenge.stars, 3);
  }

  // 含高位元 32-bit customSeed（測試不發生 signed 32-bit 溢位）
  const customSeed = 0xdeadbeef;
  const customL1 = encodeL1SummaryCode({
    stageId: 8,
    customSeed,
    clearMoves: 14,
    clearScore: 2198,
    maxSingleMoveScore: 812,
    maxCombo: 5,
    badgeId: 'alchemy_burst',
  });
  const dec2 = verifyChallengeCode(customL1);
  assert.equal(dec2.ok, true);
  if (dec2.ok && dec2.challenge.mode === 'L1') {
    assert.equal(dec2.challenge.customSeed, customSeed);
    assert.equal(dec2.challenge.clearMoves, 14);
    assert.equal(dec2.challenge.clearScore, 2198);
    assert.equal(dec2.challenge.maxSingleMoveScore, 812);
    assert.equal(dec2.challenge.maxCombo, 5);
    assert.equal(dec2.challenge.badgeId, 'alchemy_burst');
  }

  // 竄改 L1 任一字元必攔截
  const lastVal = CROCKFORD_ALPHABET.indexOf(customL1[customL1.length - 1]);
  const tamperedL1 = customL1.slice(0, -1) + CROCKFORD_ALPHABET[lastVal ^ 1];
  const badL1 = verifyChallengeCode(tamperedL1);
  assert.equal(badL1.ok, false);
});

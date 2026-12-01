import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../src/game/stageCatalog';
import { replayStageActions } from '../src/game/stageEngine';
import { encodeL2ReplayCode, verifyChallengeCode } from '../src/game/shareCode';
import {
  getStageSolution,
  getStageSolutionGuide,
  OFFICIAL_STAGE_SOLUTIONS,
} from '../src/game/stageSolutions';

test('all 8 official 3-star solutions verify deterministically and reach 3 stars', () => {
  assert.equal(OFFICIAL_STAGE_SOLUTIONS.length, STAGES.length);

  for (const stage of STAGES) {
    const entry = getStageSolution(stage.id);
    assert.ok(entry, `Stage S${stage.id} must have a 3-star solution`);

    const replay = replayStageActions(stage.id, entry.actions, stage);
    assert.equal(replay.valid, true, `S${stage.id} solution replay must be valid`);
    assert.equal(replay.cleared, true, `S${stage.id} solution must clear stage`);
    assert.equal(
      replay.clearedExactlyOnLastMove,
      true,
      `S${stage.id} solution must clear on exact last move`,
    );
    assert.equal(replay.stars, 3, `S${stage.id} solution must achieve 3 stars`);
    assert.ok(
      replay.metrics.moves <= stage.goldMoves,
      `S${stage.id} moves (${replay.metrics.moves}) must be <= goldMoves (${stage.goldMoves})`,
    );

    const encoded = encodeL2ReplayCode(stage.id, entry.actions);
    assert.equal(encoded, entry.replayCode, `S${stage.id} replayCode must match actions`);

    const verified = verifyChallengeCode(entry.replayCode);
    assert.equal(verified.ok, true, `S${stage.id} replayCode must verify`);
    if (verified.ok && verified.challenge.mode === 'L2') {
      assert.equal(verified.challenge.stars, 3);
      assert.deepEqual(verified.challenge.actions, [...entry.actions]);
    }

    const guide = getStageSolutionGuide(stage.id);
    assert.ok(guide, `S${stage.id} guide must build`);
    assert.equal(guide.steps.length, entry.actions.length);
    assert.equal(guide.stars, 3);

    for (const step of guide.steps) {
      assert.ok(step.from.row >= 1 && step.from.row <= 6);
      assert.ok(step.from.col >= 1 && step.from.col <= 6);
      if (step.kind === 'swap') {
        assert.ok(step.to, `swap step ${step.stepNumber} must have target cell`);
        assert.ok(step.to.row >= 1 && step.to.row <= 6);
        assert.ok(step.to.col >= 1 && step.to.col <= 6);
      }
    }
  }
});

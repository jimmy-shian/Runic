import test from 'node:test';
import assert from 'node:assert/strict';
import { RuneLevel, RuneType } from '../types';
import { ORDERED_ELEMENTS } from '../runeAssets';
import {
  createRandomShowcaseSteps,
  getElementBackdropUrl,
  SHOWCASE_LEVELS,
} from '../src/game/showcaseShuffle';

test('createRandomShowcaseSteps assigns 5 unique elements to Lv1-Lv5 every time', () => {
  const seenSignatures = new Set<string>();

  for (let i = 0; i < 100; i++) {
    const steps = createRandomShowcaseSteps();
    assert.equal(steps.length, 5);
    assert.deepEqual(
      steps.map((s) => s.level),
      [RuneLevel.Drop, RuneLevel.Gem, RuneLevel.Crystal, RuneLevel.Tome, RuneLevel.Blade],
    );

    const uniqueTypes = new Set(steps.map((s) => s.type));
    assert.equal(uniqueTypes.size, 5, 'Every Lv1-Lv5 slot must have a distinct element');
    for (const el of ORDERED_ELEMENTS) {
      assert.ok(uniqueTypes.has(el), `Missing element ${el}`);
    }

    seenSignatures.add(steps.map((s) => s.type).join(','));
  }

  // 100 次隨機抽樣於 120 種排列中必然出現多種不同組合
  assert.ok(seenSignatures.size > 10, `Expected diverse element permutations, got ${seenSignatures.size}`);
});

test('createRandomShowcaseSteps avoids repeating previousTypes even under constant RNG', () => {
  const prev: RuneType[] = [...ORDERED_ELEMENTS];
  const constantZero = () => 0;
  const first = createRandomShowcaseSteps(constantZero);
  const next = createRandomShowcaseSteps(constantZero, first.map((s) => s.type));

  assert.equal(next.length, SHOWCASE_LEVELS.length);
  assert.equal(new Set(next.map((s) => s.type)).size, 5);
  assert.notDeepEqual(
    next.map((s) => s.type),
    first.map((s) => s.type),
    'Should guarantee a different permutation from previousTypes',
  );

  const againstDefault = createRandomShowcaseSteps(() => 0.999, prev);
  assert.notDeepEqual(
    againstDefault.map((s) => s.type),
    prev,
  );
});

test('getElementBackdropUrl resolves distinct Lv5 backdrop asset for every element', () => {
  const urls = ORDERED_ELEMENTS.map((type) => getElementBackdropUrl(type));
  assert.equal(new Set(urls).size, ORDERED_ELEMENTS.length);
  for (const type of ORDERED_ELEMENTS) {
    const url = getElementBackdropUrl(type);
    assert.ok(url.includes(`/runes/${type.toLowerCase()}-lv5.png`), `Unexpected backdrop URL: ${url}`);
  }
});

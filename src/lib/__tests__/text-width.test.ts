/**
 * Display width for the SERP budgets (text-width.ts): a CJK character counts 2, Latin 1, and
 * fitWithin returns the first candidate that fits, else the shortest one (never a cut string).
 *
 * Run with: npx tsx --test src/lib/__tests__/text-width.test.ts
 */
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { textWidth, fitWithin } from '../text-width.js';

describe('textWidth', () => {
  it('counts Latin as 1 and CJK, kana, hangul and full-width forms as 2', () => {
    assert.equal(textWidth('Japan'), 5);
    assert.equal(textWidth('日本'), 4);
    assert.equal(textWidth('ひらがな'), 8);
    assert.equal(textWidth('한국'), 4);
    assert.equal(textWidth('（２０２６）'), 12);
  });
  it('a 30-character Chinese title is as wide as a 60-character English one', () => {
    assert.equal(textWidth('安'.repeat(30)), 60);
    assert.equal(textWidth('a'.repeat(60)), 60);
  });
});

describe('fitWithin', () => {
  it('returns the first candidate that fits the budget', () => {
    assert.equal(fitWithin(['Is Japan Safe? 8.5/10 Safety Score (2026)', 'Is Japan Safe? 8.5/10'], 60), 'Is Japan Safe? 8.5/10 Safety Score (2026)');
    assert.equal(fitWithin(['a'.repeat(70), 'short'], 60), 'short');
  });
  it('falls back to the shortest candidate when none fits, without cutting it', () => {
    const long = 'x'.repeat(80);
    assert.equal(fitWithin([long, 'y'.repeat(70)], 60), 'y'.repeat(70));
  });
});

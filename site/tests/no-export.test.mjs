import { test } from 'node:test';
import assert from 'node:assert/strict';
import { annualCeiling } from '../src/data/no-export.ts';
// CI runs this entry point for homeowner calculator checks.
import './city-survey.test.mjs';
import './city-selection.test.mjs';

test('Makati 80 m² scenario and oversized arrays are bounded by annual spend', () => {
  assert.equal(annualCeiling(15818, 15.551, 8000), 96000);
  assert.equal(annualCeiling(1000000, 15.551, 8000), 96000);
  assert.equal(annualCeiling(100, 15.551, 8000), 1555.1);
});
test('missing or invalid inputs produce no financial scenario', () => {
  for (const invalid of [0, -1, NaN, Infinity]) {
    assert.equal(annualCeiling(invalid, 15.551, 8000), null);
    assert.equal(annualCeiling(15818, invalid, 8000), null);
    assert.equal(annualCeiling(15818, 15.551, invalid), null);
  }
});

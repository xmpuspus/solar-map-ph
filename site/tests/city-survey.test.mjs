import { test } from 'node:test';
import assert from 'node:assert/strict';
import { citySurvey } from '../src/data/city-survey.ts';

const positive = { name: 'A', n_high: 5, n_new_high: 2, high_per_km2: 0.4, sum_kwp_high: 1250 };
const zero = { name: 'B', n_high: 0, n_candidate: 3, n_new_high: 0, high_per_km2: 0, sum_kwp_high: 0 };
const counts = { rows: [positive, zero, { ...positive, name: 'C', high_per_km2: 2 }] };

test('missing entries and unavailable data never produce zero-valued survey statistics', () => {
  const missing = citySurvey(counts, 'D');
  assert.equal(missing.row, null);
  assert.match(missing.message, /no entry/i);
  assert.match(citySurvey(counts, null).message, /could not match/i);
  for (const data of [null, {}, { rows: {} }, { rows: [{ ...positive, n_high: null }] }]) {
    const failed = citySurvey(data, 'A');
    assert.equal(failed.row, null);
    assert.match(failed.message, /could not load/i);
  }
});

test('a surveyed zero refers only to high-confidence detections', () => {
  const result = citySurvey(counts, 'B');
  assert.equal(result.row.n_high, 0);
  assert.equal(result.row.n_candidate, 3);
  assert.equal(result.row.densityRank, 0);
  assert.match(result.message, /0 high-confidence detections.*may still be present/);
});

test('counts, capacity and density ranking retain the original positive-density denominator', () => {
  const result = citySurvey(counts, 'A');
  assert.deepEqual(result.row, { ...positive, densityRank: 2, densityTotal: 2 });
  assert.equal(result.summary, '5 detected');
  assert.equal(counts.rows[0], positive);
});

test('only an exact city match can report a surveyed zero', () => {
  for (const name of ['B City', 'b', 'AB']) {
    const result = citySurvey(counts, name);
    assert.equal(result.row, null);
    assert.equal(result.summary, 'No entry');
  }
  assert.equal(citySurvey(counts, 'B').summary, '0 high-confidence');
});

test('malformed counts, capacity and density never reach the statistics table', () => {
  for (const field of ['n_high', 'n_new_high', 'sum_kwp_high', 'high_per_km2']) {
    for (const value of [null, undefined, '0', -1, NaN, Infinity]) {
      const result = citySurvey({ rows: [{ ...positive, [field]: value }] }, 'A');
      assert.equal(result.row, null);
      assert.equal(result.summary, 'Unavailable');
    }
  }
  for (const invalid of [{ n_high: 2.5 }, { n_new_high: 1.5 }, { n_new_high: 6 }]) {
    assert.equal(citySurvey({ rows: [{ ...positive, ...invalid }] }, 'A').row, null);
  }
});

test('survey context applies to valid counts and missing cities, never failed lookups', () => {
  for (const name of ['A', 'B', 'D']) assert.equal(citySurvey(counts, name).available, true);
  assert.equal(citySurvey(null, 'A').available, false);
  assert.equal(citySurvey({ rows: [{}] }, 'A').available, false);
  assert.equal(citySurvey(counts, null).available, false);
});

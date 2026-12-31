import { test } from 'node:test';
import assert from 'node:assert/strict';
import { annualCeiling, annualSelfUseValue, energySummary, noExportSummary } from '../src/data/no-export.ts';
test('billed energy limits the peso value at each share even when the bill is high', () => {
  assert.equal(annualSelfUseValue(6000, 15, 8000, 0.5, 2400), 36000);
  assert.equal(annualSelfUseValue(6000, 15, 8000, 0.25, 2400), 22500);
  assert.match(noExportSummary(6000, 15, 8000, '0'), /scenario: ₱0\./);
  assert.doesNotMatch(noExportSummary(6000, 15, 8000, '-1'), /₱/);
});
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

test('self-use applies to generation before the bill cap and includes zero', () => {
  const value = share => annualSelfUseValue(2000, 15, 1500, share);
  assert.deepEqual([0, 0.25, 0.5, 0.75, 1].map(value), [0, 7500, 15000, 18000, 18000]);
  assert.equal(value(1), annualCeiling(2000, 15, 1500));
  for (let i = 1; i <= 100; i++) {
    assert.ok(value(i / 100) >= value((i - 1) / 100));
    assert.ok(value(i / 100) <= 18000);
  }
});

test('invalid shares or missing calculator inputs cannot produce a self-use amount', () => {
  for (const bad of [undefined, null, '', '0.5', -1, NaN, Infinity, 1.01]) {
    assert.equal(annualSelfUseValue(2000, 15, 1500, bad), null);
  }
  for (const bad of [undefined, null, '', 0, -1, NaN, Infinity]) {
    for (const args of [[bad, 15, 1500], [2000, bad, 1500], [2000, 15, bad]]) {
      assert.equal(annualSelfUseValue(...args, 0), null);
      assert.doesNotMatch(noExportSummary(...args), /₱|data-self-use|NaN/);
    }
  }
});

test('energy limits apply the share before capping at annualized billed use', () => {
  const summary = energySummary(6000, '300');
  assert.match(summary, /3,600 kWh\/year/);
  assert.deepEqual([...summary.matchAll(/<\/strong> ([\d,]+) kWh/g)].map(m => m[1]),
    ['1,500', '3,000', '3,600', '3,600']);
  assert.doesNotMatch(summary, /₱/);
  assert.match(energySummary(6000, '0'), /: 0 kWh\/year/);
  assert.match(energySummary(6000, '200.5'), /2,406 kWh\/year/);
});

test('blank usage opts out and invalid inputs never create an energy comparison', () => {
  assert.equal(energySummary(6000, ''), '');
  for (const bad of ['-1', 'Infinity', 'NaN', '1e309', '1e308', '300kWh']) {
    assert.match(energySummary(6000, bad), /Enter a valid/);
  }
  for (const invalid of [0, -1, NaN, Infinity]) assert.equal(energySummary(invalid, '300'), '');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateQuote, annualProduction, roofLimit } from '../src/data/planning.ts';

const climate = JSON.parse(readFileSync('public/data/solar-climate.json', 'utf8'));
const inputs = { bill: 5000, usage: 300, rate: 15, daytime: 50, credit: 0, performance: 80 };
const quote = { size: 5, price: 250000 };
const sun = Array(12).fill(5);
const close = (a,b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);

test('reference points cover the published regions and all months with matching units', () => {
  const regions = JSON.parse(readFileSync('src/data/regions.json', 'utf8')).regions;
  assert.deepEqual(climate.profiles.map(p => p.slug), ['ncr', ...regions.map(r => r.slug)]);
  assert.equal(climate.units, 'kW-hr/m^2/day');
  for (const p of climate.profiles) {
    assert.equal(p.daily.length, 12);
    assert.equal(new URL(p.url).hostname, 'power.larc.nasa.gov');
    assert.ok(p.daily.every(n => n > 0 && n < 12));
    const production = annualProduction(p.daily, 1, 80);
    assert.ok(production > 900 && production < 2000);
  }
});

test('solar production conserves energy, zero export gives no credit for surplus', () => {
  const a = evaluateQuote(inputs, quote, sun);
  assert.equal(a.months.length, 12);
  close(a.generated, 7300);
  close(a.used, 1800);
  close(a.surplus, 5500);
  close(a.avoided, 27000);
  close(a.credited, 0);
  close(a.years, 250000 / 27000);
  close(a.months[1].generated, 560);
  for (const m of a.months) close(m.used + m.surplus, m.generated);
});

test('monthly daytime load and spend cap results before summing, no cash-out', () => {
  const season = [1, ...sun.slice(1)];
  const result = evaluateQuote({ ...inputs, credit: 10 }, quote, season);
  close(result.months[0].used, 124);
  close(result.months[0].credited, 0);
  close(result.months[1].credited, 2750);
  close(result.value, 124 * 15 + 11 * 5000);
  assert.ok(result.value < inputs.bill * 12);
  assert.ok(result.credited < result.surplus * 10);
  const capped = evaluateQuote({ ...inputs, bill: 20 }, quote, sun);
  close(capped.value, 240);
});

test('zero usage, empty usage and zero daylight stay distinct', () => {
  const run = args => evaluateQuote({ ...inputs, ...args }, quote, sun);
  assert.equal(run({ usage: 0 }).value, 0);
  assert.equal(run({ daytime: 0 }).years, null);
  close(run({ usage: null }).used, 2000);
  close(run({ usage: 80 }).used, 480);
  assert.equal(run({ usage: 0 }).years, null);
  assert.equal(roofLimit(80), 9.6);
});

test('bad climate, impossible inputs and non-finite prices never yield a quote', () => {
  for (const data of [[], [1], [...sun, 1], sun.map(() => -999), sun.map(() => NaN)]) {
    assert.throws(() => evaluateQuote(inputs, quote, data));
  }
  for (const invalid of [{ rate: 0 }, { credit: -1 }, { usage: -5 }, { bill: NaN }, { daytime: 101 }, { performance: 0 }]) {
    assert.throws(() => evaluateQuote({ ...inputs, ...invalid }, quote, sun));
  }
  for (const invalid of [{ size: -1 }, { price: Infinity }]) {
    assert.throws(() => evaluateQuote(inputs, { ...quote, ...invalid }, sun));
  }
});

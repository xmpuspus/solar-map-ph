import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectCity } from '../src/data/city-selection.ts';

const boundaries = JSON.parse(readFileSync(
  new URL('../public/data/franchise_cities_polygons.geojson', import.meta.url), 'utf8',
));

test('exact and unique local selections keep their bundled identity', () => {
  for (const [query, name] of [
    [' TagUig ', 'Taguig'], ['Pateros', 'Pateros'], ['Tag', 'Taguig'],
    ['Las Piñas', 'Las Pinas'], ['Quezon   City', 'Quezon City'], ['Bay', 'Bay'],
  ]) {
    const expected = boundaries.features.find(f => f.properties.name === name);
    assert.ok(expected);
    assert.equal(selectCity(boundaries, query), expected);
  }
});

test('ambiguous prefixes never select the first place in either order', () => {
  const reversed = { ...boundaries, features: [...boundaries.features].reverse() };
  for (const query of ['Pas', 'San']) {
    assert.equal(selectCity(boundaries, query), 'ambiguous');
    assert.equal(selectCity(reversed, query), 'ambiguous');
  }
});

test('unknown names and mixed places differ from unavailable boundaries', () => {
  for (const query of ['Fictionville', 'Taguig Pateros', '  ']) {
    assert.equal(selectCity(boundaries, query), 'unknown');
  }
  for (const data of [null, {}, { ...boundaries, features: [] }, { ...boundaries, features: [{}] }]) {
    assert.equal(selectCity(data, 'Taguig'), 'unavailable');
  }
});

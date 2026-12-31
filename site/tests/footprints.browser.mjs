import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = 'http://localhost';
const point = [121, 14.55];
const photo = Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', 'base64');
const geometry = [
  [120.999958, 14.54996], [121.000042, 14.54996], [121.000042, 14.55004],
  [120.999958, 14.55004], [120.999958, 14.54996],
];
const way = { type: 'way', id: 42, geometry: geometry.map(([lon, lat]) => ({ lon, lat })) };
const polygon = { type: 'Polygon', coordinates: [geometry] };
const publishedCell = {
  type: 'Feature',
  geometry: polygon,
  properties: { n_panels_high: 0, n_panels_candidate: 1, sum_kwp_installed: 0, tier: 'early' },
};
const featureCollection = (features = []) => ({ type: 'FeatureCollection', features });

let browser;
before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' });
});
after(async () => browser?.close());

async function lookup(t, { cells = [], buildings = [way], limitImagery = 0, failCounts = false, billEnergy } = {}) {
  const page = await browser.newPage({
    offline: true,
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  let imageRequests = 0;
  let footprintRequests = 0;
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const json = data => route.fulfill({ json: data, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (url.origin === origin) {
      if (url.pathname === '/') return route.fulfill({ path: 'dist/index.html' });
      if (/^\/_astro\/[\w.-]+\.(js|css|woff2)$/.test(url.pathname)) {
        return route.fulfill({ path: 'dist' + url.pathname });
      }
      if (url.pathname === '/favicon.svg') return route.fulfill({ status: 204 });
      if (url.pathname === '/data/solar_saturation_ncr.geojson') {
        return json({ ...featureCollection(cells), _meta: { generated_utc: '2026-05-08T23:06:05Z' } });
      }
      if (url.pathname === '/data/franchise_cities_polygons.geojson') {
        return json(featureCollection([{ type: 'Feature', geometry: polygon, properties: { name: 'Makati' } }]));
      }
      if (/^\/data\/(rooftop_solar|per_building_solar)_ncr\.geojson$/.test(url.pathname)) {
        return json(featureCollection());
      }
      if (url.pathname === '/data/city_detection_counts.json') return failCounts ? route.fulfill({ status: 503 }) : json({ rows: [] });
      if (/^\/data\/(manifest|case_studies|lgu_friction)\.json$/.test(url.pathname)) return json({});
    }
    if (url.hostname === 'photon.komoot.io') {
      return json({ features: [{ properties: { countrycode: 'PH', name: 'Sample Plaza' },
        geometry: { coordinates: point } }] });
    }
    if (url.hostname === 'overpass-api.de') {
      footprintRequests++;
      return json({ elements: buildings });
    }
    if (url.hostname === 'services.arcgisonline.com' && url.searchParams.has('bbox')) {
      imageRequests++;
      return imageRequests <= limitImagery
        ? route.fulfill({ status: 503 }) : route.fulfill({ contentType: 'image/gif', body: photo });
    }
    errors.push('Unexpected request ' + url.href);
    return route.abort();
  });
  await page.goto(origin);
  if (billEnergy !== undefined) await page.fill('#roof-kwh', billEnergy);
  await page.fill('#roof-address', 'Sample Plaza');
  await page.click('#roof-submit');
  return { page, result: page.locator('#roof-results'), footprintRequests: () => footprintRequests };
}

test('missing cell reports unavailable and the comparison link carries only numeric inputs', async t => {
  const { page, result } = await lookup(t, { billEnergy: '225' });
  await result.waitFor();
  assert.match(await result.innerText(), /Neighborhood counts are unavailable/);
  assert.doesNotMatch(await result.innerText(), /0 high-confidence image tiles|confirmed installs|one of the first/);
  const href = await result.getByRole('link', { name: 'Compare system sizes and quotes' }).getAttribute('href');
  const url = new URL(href, origin);
  const fields = Object.fromEntries(new URLSearchParams(url.hash.slice(1)));
  assert.equal(url.pathname, '/compare');
  assert.equal(url.search, '');
  assert.deepEqual(Object.keys(fields).sort(), ['area', 'bill', 'kwh']);
  assert.equal(fields.bill, '8000');
  assert.equal(fields.kwh, '225');
  assert.ok(Number(fields.area) > 80 && Number(fields.area) < 82);
  await page.locator('#roof-overlay').waitFor({ state: 'visible' });
});

test('published zero is a tile count with its scope and index date', async t => {
  const { result } = await lookup(t, { cells: [publishedCell] });
  await result.getByRole('heading', { name: 'Nearby survey evidence' }).waitFor();
  const text = await result.innerText();
  assert.match(text, /0 high-confidence image tiles, 1 candidate tile/);
  assert.match(text, /300 m radius around the center of the 240 m survey cell/);
  assert.match(text, /Index generated 2026-05-08/);
});

test('wide satellite fallback hides the close-up footprint overlay', async t => {
  const { page } = await lookup(t, { limitImagery: 1 });
  await page.getByText('Wider satellite view.', { exact: false }).waitFor();
  assert.equal(await page.locator('#roof-image').isVisible(), true);
  assert.equal(await page.locator('#roof-overlay').isVisible(), false);
});

test('missing imagery leaves the calculation usable', async t => {
  const { page, result } = await lookup(t, { limitImagery: 2 });
  await page.getByText('Satellite imagery is unavailable.', { exact: false }).waitFor();
  assert.equal(await page.locator('#roof-image').isVisible(), false);
  assert.equal(await page.locator('#roof-overlay').isVisible(), false);
  assert.equal(await result.getByRole('heading', { name: /kWp roof-area estimate/ }).isVisible(), true);
});

test('an incomplete relation falls back to manual estimation without leaking the address', async t => {
  const relation = { type: 'relation', id: 42, members: [{
    role: 'outer', geometry: way.geometry.slice(0, 4),
  }] };
  const { page, result, footprintRequests } = await lookup(t, { buildings: [relation] });
  const status = page.locator('#roof-status');
  const fallback = status.getByRole('link', { name: 'compare systems without an address' });
  await fallback.waitFor();
  assert.match(await status.innerText(), /No usable OpenStreetMap footprint/);
  assert.equal(await fallback.getAttribute('href'), '/compare#bill=8000');
  assert.equal(await result.isVisible(), false);
  assert.equal(footprintRequests(), 2);
});

test('the tariff and roof estimate survive a city survey outage', async t => {
  const { result } = await lookup(t, { failCounts: true });
  await result.waitFor();
  const text = await result.innerText();
  assert.match(text, /Makati\. We could not load the city survey results/);
  assert.match(text, /Illustrative annual no-export scenario: ₱/);
});

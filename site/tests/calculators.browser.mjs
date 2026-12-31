// From site/ after pnpm build. Use the runner's Chrome or set CHROMIUM_PATH locally.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const origin = 'http://localhost';
const read = file => JSON.parse(readFileSync('dist/data/' + file, 'utf8'));
const date = read('rooftop_solar_ncr.geojson')._meta.generated_utc.slice(0, 10);
const tariff = read('tariff.json');
const daily = read('solar-climate.json').profiles.find(p => p.slug === 'ncr').daily;
const yieldPerKwp = daily.reduce((total, n, i) =>
  total + n * [31,28,31,30,31,30,31,31,30,31,30,31][i] * tariff.yield.performance_percent / 100, 0);
const pesos = n => '₱' + Math.floor(n).toLocaleString('en-PH');
const names = ['Taguig', 'Pateros', 'San Juan', 'San Mateo', 'Pasig', 'Pasay'];
const boundaries = {
  type: 'FeatureCollection',
  features: names.map((name, i) => {
    const x = 121 + i / 10;
    return {
      type: 'Feature', properties: { name, psgc_code: String(i), province: 'Fixture' },
      geometry: { type: 'Polygon', coordinates: [[
        [x - 0.01, 14.54], [x + 0.01, 14.54], [x + 0.01, 14.56], [x - 0.01, 14.56], [x - 0.01, 14.54],
      ]] },
    };
  }),
};
const counts = { rows: [
  { name: 'Taguig', n_high: 5, n_new_high: 2, high_per_km2: 1, sum_kwp_high: 1250 },
  { name: 'San Juan', n_high: 0, n_new_high: 0, high_per_km2: 0, sum_kwp_high: 0 },
] };
const query = 'Synthetic Plaza';
const geometry = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) =>
  ({ lon: 121 + x * 0.000042, lat: 14.55 + y * 0.00004 }));
let browser;
before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' });
});
after(async () => browser?.close());

async function offlinePage(t, id, mode) {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', locale: 'en-US', javaScriptEnabled: mode !== 'no-js' });
  page.setDefaultTimeout(8000);
  const errors = [], providers = new Set();
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
    if (id === 'me') assert.equal(providers.size, 0);
  });

  // No server or passthrough. Only built HTML, scripts, CSS and fonts come from disk.
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const json = data => route.fulfill({ json: data, headers: { 'Access-Control-Allow-Origin': '*' } });
    const reject = () => {
      errors.push('Unexpected request: ' + url.origin + path);
      return route.abort();
    };
    if (url.origin === origin) {
      if (url.search || req.method() !== 'GET') return reject();
      if (id === 'regions' && path === '/regions/') return route.fulfill({ path: 'dist/regions/index.html' });
      if (path === '/' || path === '/me/') return route.fulfill({ path: 'dist' + path + 'index.html' });
      if (/^\/_astro\/[\w.-]+\.(js|css|woff2)$/.test(path)) return route.fulfill({ path: 'dist' + path });
      if (path === '/favicon.svg') return route.fulfill({ status: 204 });
      if (path === '/data/franchise_cities_polygons.geojson') return json(boundaries);
      if (path === '/data/city_detection_counts.json') {
        return mode === 'failed' ? route.fulfill({ status: 503 }) : json(counts);
      }
      if (/^\/data\/(manifest|case_studies|lgu_friction)\.json$/.test(path)) return json({});
      if (/^\/data\/(rooftop_solar|per_building_solar|solar_saturation)_ncr\.geojson$/.test(path)) return json({ features: [] });
      return reject();
    }
    providers.add(url.hostname);
    const payload = url.href + (req.postData() ?? '');
    if (id !== 'roof' || url.protocol !== 'https:' || /(?:^|\D)8000(?:\D|$)/.test(payload)) return reject();
    const q = url.searchParams.get('q');
    if (url.hostname === 'photon.komoot.io' && path === '/api/' && [query, query + ', Philippines'].includes(q)) {
      return json({ features: mode === 'fallback' ? [] : [
        { properties: { countrycode: 'PH', name: query }, geometry: { coordinates: [121, 14.55] } },
      ] });
    }
    if (url.hostname === 'nominatim.openstreetmap.org' && path === '/search' && q === query) {
      return json([{ lat: '14.55', lon: '121', display_name: query }]);
    }
    if (payload.includes('Synthetic')) return reject();
    if (url.hostname === 'overpass-api.de' && path === '/api/interpreter') {
      const data = new URLSearchParams(req.postData()).get('data');
      if (req.method() !== 'POST' || !/around:\d+,14\.55,121\)/.test(data)) return reject();
      return json({ elements: [{ type: 'way', id: 42, tags: { building: 'yes' }, geometry }] });
    }
    if (url.hostname === 'services.arcgisonline.com' && url.searchParams.has('bbox')) {
      return route.fulfill({ contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=','base64') });
    }
    return reject();
  });
  return { page, providers };
}

async function calculator(t, id, mode = '') {
  const { page, providers } = await offlinePage(t, id, mode);
  await page.goto(origin + (id === 'me' ? '/me/' : '/'));
  const result = page.locator('#' + id + '-results');
  const status = page.locator('#' + id + '-status');
  // A smaller roof exercises the uncapped city estimate even when counts fail.
  if (mode === 'failed') await page.fill('#me-roof', '20');
  async function submit(value, rejection) {
    await page.fill('#' + id + '-address', value);
    assert.equal((await result.textContent()).trim(), '');
    await page.click('#' + id + '-form [type=submit]');
    if (rejection) {
      await status.filter({ hasText: rejection }).waitFor();
      assert.equal((await result.textContent()).trim(), '');
      return;
    }
    await result.waitFor();
    const text = await result.innerText();
    assert.match(text, /NASA POWER.*Greater Metro Manila/i);
    assert.ok(text.includes(Math.round(yieldPerKwp) + ' kWh/kWp/yr'));
    const size = id === 'roof' ? 9.7 : mode === 'failed' ? 2.4 : 9.6;
    const annual = mode === 'failed' ? 2.4 * yieldPerKwp * tariff.electricity_rate.php_per_kwh : 96000;
    assert.ok(text.includes('scenario: ' + pesos(annual) + '.'), 'annual no-export estimate');
    assert.ok(text.includes(pesos(size * tariff.install_cost.php_per_kwp)), 'installation cost');
    return text;
  }
  return { page, submit, result, status, providers };
}

test('city comparison separates dated detections, no entry, zero and rejected selections', async t => {
  const { submit, result } = await calculator(t, 'me');
  for (const [city, expected] of [
    ['Taguig', /5 image tiles.*2 without a nearby OpenStreetMap.*1.3 MWp/s],
    ['Pateros', /no entry for this city/i],
    ['San Juan', /0 high-confidence detections.*may still be present/i],
  ]) {
    assert.match(await submit(city), /9\.6 kWp/i);
    const card = result.locator('details').filter({ hasText: 'How your city compares' });
    await card.locator('summary').click();
    const text = await card.innerText();
    assert.ok(text.includes(city) && text.includes('satellite detection layer generated ' + date));
    assert.match(text, expected);
    if (city === 'Pateros') assert.doesNotMatch(text, /0 high-confidence|Estimated capacity/);
  }
  for (const prefix of ['Pas', 'San']) await submit(prefix, /more than one/i);
  await submit('Fictionville', /not in this calculator/i);
});

for (const [field, value, size, annual] of [
  ['roof', '40', '4.8', 96000],
  ['bill', '4000', '9.6', 48000],
]) {
  for (const pending of [false, true]) {
    test(`editing ${field} invalidates a ${pending ? 'pending' : 'displayed'} city estimate until resubmitted`, async t => {
      const { page, submit, result, status } = await calculator(t, 'me');
      const estimate = page.locator('#me-form [type=submit]');
      if (pending) {
        // Hold the final fixture response until after the edit, without a timing race.
        await page.evaluate(() => {
          const json = Response.prototype.json;
          Response.prototype.json = async function () {
            const data = await json.call(this);
            if (this.url.endsWith('/city_detection_counts.json')) {
              Response.prototype.json = json;
              await new Promise(resolve => { window.releaseCounts = resolve; });
            }
            return data;
          };
        });
        await page.fill('#me-address', 'Taguig');
        await estimate.click();
        await page.waitForFunction(() => !!window.releaseCounts);
      } else {
        await submit('Taguig');
      }

      await page.fill('#me-' + field, value);
      if (pending) await page.evaluate(() => window.releaseCounts());
      assert.equal(await result.isVisible(), false);
      assert.equal(await status.textContent(), '');

      await estimate.click();
      await result.waitFor();
      const text = await result.innerText();
      assert.ok(text.includes('scenario: ' + pesos(annual) + '.'));
      assert.ok(text.toLowerCase().includes('taguig · ' + size + ' kwp'));
    });
  }
}

test('a failed survey load never presents a dated result or a zero', async t => {
  const { submit, result } = await calculator(t, 'me', 'failed');
  await submit('Taguig');
  await result.getByText('How your city compares', { exact: false }).first().click();
  const text = await result.innerText();
  assert.match(text, /could not load the city survey/i);
  assert.doesNotMatch(text, /0 high-confidence|satellite detection layer generated|Estimated capacity/);
});

for (const mode of ['primary', 'fallback']) {
  test('roof estimate and provider set with ' + mode + ' geocoding', async t => {
    const { submit, providers, result } = await calculator(t, 'roof', mode);
    const text = await submit(query);
    assert.match(text, /9\.7 kWp/);
    assert.ok(text.includes(Math.round(9.7 * yieldPerKwp).toLocaleString('en-US') + ' kWh/year'));
    await result.locator('img[alt^="Satellite view"]').evaluate(img => img.decode());
    const expected = new Set(['photon.komoot.io', 'overpass-api.de', 'services.arcgisonline.com']);
    if (mode === 'fallback') expected.add('nominatim.openstreetmap.org');
    assert.deepEqual(providers, expected);
  });
}

for (const edit of ['address', 'bill', 'sample']) {
  test(`roof edit clears displayed estimate on ${edit} change`, async t => {
    const { page, submit, result } = await calculator(t, 'roof');
    await submit(query);
    if (edit === 'sample') await page.locator('#roof-form [data-fill]').first().press('Enter');
    else await page.fill('#roof-' + edit, edit === 'bill' ? '4000' : '');
    assert.equal(await result.isVisible(), false);
    assert.equal(await result.textContent(), '');
    if (edit === 'bill') {
      await page.click('#roof-submit');
      await result.waitFor();
      assert.match(await result.innerText(), /scenario: ₱48,000\./);
    } else await submit(query);
  });
}

// Release exactly one mocked response after the user's next action.
async function holdRoofResponse(page, path, fail = false) {
  await page.evaluate(({ path, fail }) => {
    const json = Response.prototype.json;
    Response.prototype.json = async function () {
      const data = await json.call(this);
      if (new URL(this.url).pathname === path) {
        Response.prototype.json = json;
        await new Promise(resolve => { window.resumeRoof = resolve; });
        if (fail) throw new Error('fixture');
      }
      return data;
    };
  }, { path, fail });
}

for (const failure of [false, true]) {
  test(`roof edit ignores delayed ${failure ? 'outline error' : 'estimate'}`, async t => {
    const { page, result, status } = await calculator(t, 'roof');
    await holdRoofResponse(page, failure ? '/api/interpreter' : '/data/lgu_friction.json', failure);
    await page.fill('#roof-address', query);
    await page.click('#roof-submit');
    await page.waitForFunction(() => !!window.resumeRoof);
    const field = failure ? '#roof-address' : '#roof-bill';
    await page.fill(field, failure ? '' : '4000');
    await page.evaluate(() => window.resumeRoof());
    assert.equal(await status.textContent(), '');
    assert.equal(await result.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), field.slice(1));
    if (failure) await page.fill(field, query);
    await page.click('#roof-submit');
    await result.waitFor();
    assert.ok((await result.innerText()).includes('scenario: ' + pesos(failure ? 96000 : 48000) + '.'));
  });
}

test('mobile navigation dismisses without hiding focus and the skip link bypasses it', async t => {
  const { page } = await calculator(t, 'roof');
  await page.setViewportSize({width: 320, height: 480});
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').innerText(), 'Skip to main content');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('main:focus').count(), 1);
  const menu = page.locator('#mobile-menu');
  await menu.locator('summary').click();
  await page.keyboard.press('Tab');
  assert.ok(await menu.locator('a:focus').count());
  await page.keyboard.press('Escape');
  assert.equal(await menu.locator('summary:focus').count(), 1);
  assert.equal(await menu.locator('nav').isVisible(), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('address suggestions expose active selection and clear it on dismissal', async t => {
  const { page } = await calculator(t, 'roof');
  const input = page.locator('#roof-address');
  for (const key of ['Escape', 'Tab', 'Enter']) {
    await input.fill(query);
    const option = page.locator('#roof-address-suggest [role=option]').first();
    await option.waitFor();
    await input.press('ArrowDown');
    assert.equal(await input.getAttribute('aria-activedescendant'), await option.getAttribute('id'));
    assert.equal(await option.getAttribute('aria-selected'), 'true');
    await input.press(key);
    assert.equal(await input.getAttribute('aria-expanded'), 'false');
    assert.equal(await input.getAttribute('aria-activedescendant'), null);
    assert.equal(await option.count(), 0);
    await input.fill('');
  }
});

test('geolocation validates the bill before requesting coordinates', async t => {
  const { page } = await calculator(t, 'roof');
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = () => { document.body.dataset.requested = "yes"; };
  });
  await page.fill('#roof-bill', '');
  await page.click('#roof-geo');
  assert.equal(await page.getAttribute("body", "data-requested"), null);
  assert.equal(await page.locator('#roof-bill').evaluate(el => el.validity.valueMissing), true);
});

test('roof edit and explicit search supersede pending location callbacks', async t => {
  const { page, result, status, providers } = await calculator(t, 'roof');
  await holdRoofResponse(page, '/api/');
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (ok, fail) => {
      window.locate = () => ok({ coords: { latitude: 14.55, longitude: 121 } });
      window.deny = fail;
    };
  });
  await page.fill('#roof-address', query);
  await page.waitForFunction(() => !!window.resumeRoof);
  await page.click('#roof-geo');
  await page.evaluate(() => window.resumeRoof());
  // Starting geolocation dismisses the address popup. Its delayed response
  // cannot reopen the popup while the user is waiting for location access.
  assert.equal(await page.getAttribute('#roof-address', 'aria-expanded'), 'false');
  assert.equal(await page.locator('#roof-address-suggest [role=option]').count(), 0);
  assert.match(await status.textContent(), /Getting your location/);
  await page.fill('#roof-address', '');
  await page.fill('#roof-address', query);
  await page.locator('#roof-address-suggest [role=option]').first().waitFor();
  await page.press('#roof-address', 'ArrowDown');
  await page.press('#roof-address', 'Enter');
  await page.evaluate(() => window.locate());
  assert.equal(await status.textContent(), '');
  assert.equal(await result.isVisible(), false);
  assert.deepEqual(providers, new Set(['photon.komoot.io']));
  await page.click('#roof-geo');
  await page.click('#roof-submit');
  await result.waitFor();
  await page.evaluate(() => window.deny());
  assert.equal(await status.textContent(), '');
  await page.click('#roof-geo');
  await page.evaluate(() => window.locate());
  await result.waitFor();
  assert.match(await result.innerText(), /Your location/i);
});

for (const [id, size] of [['me', 9.6], ['roof', 9.7]]) {
  test(id + ' compares simultaneous self-use before the annual bill cap', async t => {
    const { page, result, submit } = await calculator(t, id);
    await page.setViewportSize({ width: 375, height: 812 });
    await submit(id === 'roof' ? query : 'Taguig');
    const annual = size * yieldPerKwp * tariff.electricity_rate.php_per_kwh;
    for (const bill of [8000, 30000]) {
      if (bill !== 8000) {
        await page.fill('#' + id + '-bill', String(bill));
        await page.click('#' + id + '-form [type=submit]');
        await result.waitFor();
      }
      const rows = result.locator('[data-self-use]');
      assert.equal(await rows.count(), 4);
      for (const [i, percent] of [25, 50, 75, 100].entries()) {
        const value = annual * percent / 100;
        const label = percent + '% ' + pesos(Math.min(value, bill * 12)) + (value >= bill * 12 ? ' (bill cap)' : '');
        assert.equal((await rows.nth(i).innerText()).replace(/\s+/g, ' ').trim(), label);
      }
      const summary = rows.first().locator('xpath=ancestor::p');
      assert.ok(await summary.evaluate(p => p.scrollWidth <= p.clientWidth));
      assert.match(await summary.innerText(), /used on site as it is generated/i);
      assert.ok((await summary.innerText()).includes('scenario: ' + pesos(Math.min(annual, bill * 12)) + '.'));
    }
  });
}

for (const [id, size] of [['me', 9.6], ['roof', 9.7]]) {
  test(id + ' billed kWh limits both annual energy and peso scenarios', async t => {
    const { page, submit, result } = await calculator(t, id);
    await page.setViewportSize({ width: 375, height: 812 });
    await submit(id === 'roof' ? query : 'Taguig');
    const pesosBefore = await result.locator('[data-self-use]').allInnerTexts();
    const energy = result.locator('[data-energy]');
    assert.equal(await energy.count(), 0);
    const usage = page.getByLabel(/average monthly billed energy/i);
    assert.equal(await usage.count(), 1);
    const button = page.locator('#' + id + '-form [type=submit]');
    for (const input of ['300', '-1', '0', '']) {
      await usage.fill(input);
      assert.equal(await result.isVisible(), false);
      await button.click();
      if (input === '-1') {
        assert.equal(await usage.evaluate(el => el.validity.rangeUnderflow), true);
        assert.equal(await result.isVisible(), false);
        continue;
      }
      await result.waitFor();
      const updated = await result.locator('[data-self-use]').allInnerTexts();
      if (!input) {
        assert.deepEqual(updated, pesosBefore);
        assert.equal(await energy.count(), 0);
        continue;
      }
      const annual = Number(input) * 12;
      assert.ok((await energy.innerText()).includes(annual.toLocaleString('en-PH') + ' kWh/year'));
      assert.match(await energy.innerText(), /same time/i);
      assert.ok(await energy.evaluate(el => el.scrollWidth <= el.clientWidth));
      const rows = energy.getByRole('listitem');
      assert.equal(await rows.count(), 4);
      for (const [i, pct] of [25, 50, 75, 100].entries()) {
        const unrounded = Math.min(annual, size * yieldPerKwp * (pct / 100));
        const limit = Math.floor(unrounded);
        assert.equal(updated[i].replace(/\s+/g, ' ').trim(), pct + '% ' + pesos(unrounded * tariff.electricity_rate.php_per_kwh));
        assert.equal((await rows.nth(i).textContent()).trim(), pct + '% ' + limit.toLocaleString('en-PH') + ' kWh');
      }
    }
  });
}

test('regions preserve published counts, including zero, and calibration labels', async t => {
  const { page } = await offlinePage(t, 'regions');
  const release = Promise.withResolvers();
  t.after(release.resolve);
  await page.route(origin + '/data/city_detection_counts_*.json', async route => {
    await release.promise;
    return route.fulfill({ path: 'dist' + new URL(route.request().url()).pathname });
  });
  await page.goto(origin + '/regions/');
  const loading = await page.locator('[data-region] dd[data-key]').allTextContents();
  release.resolve();
  for (const slug of ['cebu', 'davao', 'iloilo', 'cdo', 'legazpi', 'calabarzon', 'bacolod']) {
    const card = page.locator('[data-region=' + slug + ']');
    const meta = read('city_detection_counts_' + slug + '.json')._meta;
    const named = new Set(read('rooftop_solar_' + slug + '.geojson').features
      .map(f => f.properties)
      .filter(p => ['high', 'candidate'].includes(p.tier) && p.lgu_name && p.lgu_name !== '(outside mapped franchise LGUs)')
      .map(p => p.lgu_name));
    const counts = [meta.n_total_high, meta.n_total_candidate, named.size].map(String);
    if (slug === 'iloilo') assert.deepEqual([...named].sort(), ['Iloilo City', 'Oton']);
    if (slug === 'calabarzon') assert.equal(named.size, 8);
    await card.locator('dd[data-key]').last().filter({ hasText: counts[2] }).waitFor();
    assert.deepEqual(await card.locator('dd[data-key]').allTextContents(), counts);
    assert.match(await card.innerText(), ['cebu', 'iloilo', 'calabarzon'].includes(slug)
      ? /Per-domain \(v1.2\), conservative/ : /Uncalibrated, candidate inventory/);
  }
  assert.deepEqual(loading, Array(21).fill('Loading…'));
});

test('regions separate partial counts, unreadable metadata and load failures', async t => {
  const { page } = await offlinePage(t, 'regions');
  await page.route(origin + '/data/city_detection_counts_*.json', route => {
    const slug = route.request().url().match(/counts_(\w+)\.json$/)[1];
    if (slug === 'cebu') return route.fulfill({ status: 503 });
    if (slug === 'davao') return route.abort();
    if (slug === 'iloilo') return route.fulfill({ body: '{' });
    if (slug === 'cdo') return route.fulfill({ json: {} });
    const meta = {
      legazpi: { region: slug, n_total_high: 0, n_total_candidate: '1' },
      calabarzon: { region: slug, n_total_high: -1, n_total_candidate: 1.5, n_cities_with_detections: {} },
      bacolod: read('city_detection_counts_cebu.json')._meta,
    };
    return route.fulfill({ json: { _meta: meta[slug] } });
  });
  await page.goto(origin + '/regions/');
  await page.waitForLoadState('networkidle');
  const observed = {};
  for (const slug of ['cebu', 'davao', 'iloilo', 'cdo', 'legazpi', 'calabarzon', 'bacolod']) {
    const card = page.locator('[data-region=' + slug + ']');
    observed[slug] = await card.locator('dd[data-key]').allTextContents();
  }
  console.log('Regional count fixtures', observed);
  assert.doesNotMatch(await page.locator('main').innerText(), /scan in progress|pending publication/i);
  for (const [slug, values] of Object.entries(observed)) {
    const card = page.locator('[data-region=' + slug + ']');
    assert.deepEqual(values, [slug === 'legazpi' ? '0' : 'Unavailable', 'Unavailable', 'Unavailable']);
    assert.match(await card.innerText(), ['cebu', 'davao'].includes(slug) ? /could not load/i
      : slug === 'legazpi' ? /some counts/i : /missing or invalid/i);
    assert.equal(await card.locator('a').getAttribute('href'), '/data/rooftop_solar_' + slug + '.geojson');
  }
});

test('city estimates keep household fields out of native submissions without JavaScript', async t => {
  const { page } = await calculator(t, 'me', 'no-js');
  assert.equal(await page.locator('#me-form [name]').count(), 0);
  assert.ok(await page.locator('#me-form [type=submit]').isDisabled());
  assert.match(await page.locator('#me-form').innerText(), /Enable JavaScript/);
});

for (const id of ['compare', 'me']) {
  test(id + ' reaches the installer registry by keyboard without sharing inputs', async t => {
    const { page } = await offlinePage(t, id);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.route(origin + '/compare/', route => route.fulfill({ path: 'dist/compare/index.html' }));
    await page.route(origin + '/safety', route => route.fulfill({ path: 'dist/safety/index.html' }));
    const registry = 'https://doe.gov.ph/official-doe-solar-pv-installer-registry';
    const requests = [];
    await page.route(registry, route => {
      const req = route.request();
      requests.push([req.method(), req.url(), req.headers().referer, req.postData()]);
      return route.fulfill({ body: 'Registry fixture', contentType: 'text/plain' });
    });
    if (id === 'compare') {
      await page.goto(origin + '/compare/#bill=6000&kwh=100&area=30');
      await page.fill('#rate', '12');
      assert.deepEqual(await page.locator('[data-metric="value"] td').allTextContents(), ['₱7,200', '₱7,200']);
      await page.fill('#rate', '-1');
      assert.ok(await page.isHidden('#comparison'));
    } else {
      await page.goto(origin + '/me/');
      await page.fill('#me-address', 'Taguig');
      await page.press('#me-address', 'Enter');
      await page.locator('#me-results').waitFor();
    }
    const section = id === 'me' ? page.locator('#me-results') : page.locator('section').filter({ has: page.getByText('Before you sign', { exact: true }) }).last();
    const link = section.getByRole('link', { name: /verify your installer/i });
    assert.equal(await link.count(), 1);
    assert.equal(await link.getAttribute('href'), '/safety#checklist');
    await link.press('Enter');
    await page.waitForURL(origin + '/safety#checklist');
    const heading = page.locator('#checklist');
    await heading.waitFor();
    assert.ok(await heading.evaluate(el => el.getBoundingClientRect().top >= document.querySelector('header').getBoundingClientRect().bottom));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.keyboard.press('Tab');
    const directory = page.locator('#checklist + ul a').first();
    assert.ok(await directory.evaluate(el => el === document.activeElement));
    assert.equal(await directory.getAttribute('href'), registry);
    assert.deepEqual(requests, []);
    await page.keyboard.press('Enter');
    await page.waitForURL(registry);
    assert.deepEqual(requests, [['GET', registry, undefined, null]]);
  });
}

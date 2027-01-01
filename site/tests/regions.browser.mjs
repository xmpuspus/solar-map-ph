// Run from site/ after pnpm build. Third-party map requests use an empty raster;
// the browser reads all survey layers from the production build.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = "http://localhost";
const tinyTile = Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64");
const slugs = ["ncr", "cebu", "davao", "iloilo", "cdo", "legazpi", "calabarzon", "bacolod"];
const source = slug => JSON.parse(readFileSync(`dist/data/rooftop_solar_${slug}.geojson`, "utf8"));
const tileCount = (data, tier) => data.features.filter(f => f.properties.tier === tier).length;
let browser;

before(async () => {
  browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" }),
    args: ["--enable-webgl", "--enable-unsafe-swiftshader"],
  });
});
after(async () => browser?.close());

async function offlinePage(t, { mobile = false, failedRegion = "", missingScore = false, javaScriptEnabled = true } = {}) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1340, height: 920 },
    offline: true,
    javaScriptEnabled,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.route("**/*", async route => {
    const path = new URL(route.request().url());
    if (path.origin === origin) {
      if (missingScore && path.pathname === "/data/rooftop_solar_cebu.geojson") {
        const layer = source("cebu");
        const [tile, invalid] = layer.features.filter(f => f.properties.tier === "high");
        invalid.properties.score_calibrated = 1.1;
        tile.properties.calibrated = false;
        delete tile.properties.score_calibrated;
        return route.fulfill({ json: layer });
      }
      if (path.pathname === `/data/rooftop_solar_${failedRegion}.geojson`) return route.fulfill({ status: 503 });
      if (/^\/(?:map|regions)\/$/.test(path.pathname)) return route.fulfill({ path: `dist${path.pathname}index.html` });
      if (path.pathname === "/favicon.svg") return route.fulfill({ status: 204 });
      if (/^\/(?:_astro|data)\/[\w.-]+\.(?:js|css|woff2|geojson|json|csv)$/.test(path.pathname)) {
        return route.fulfill({ path: "dist" + path.pathname });
      }
    }
    if (path.hostname.endsWith(".tile.openstreetmap.org") ||
        ["services.arcgisonline.com", "server.arcgisonline.com"].includes(path.hostname)) {
      return route.fulfill({ body: tinyTile, contentType: "image/gif", headers: { "Access-Control-Allow-Origin": "*" } });
    }
    errors.push(`Unexpected request to ${path.origin}${path.pathname}`);
    return route.abort();
  });
  return page;
}

test("regional evidence and CSV agree with every published layer before JavaScript runs", async t => {
  const page = await offlinePage(t, { mobile: true, javaScriptEnabled: false });
  await page.goto(origin + "/regions/");
  const csv = readFileSync("dist/data/regional-survey.csv", "utf8");
  assert.equal(await page.getByRole("link", { name: "Download summary CSV" }).getAttribute("href"), "/data/regional-survey.csv");
  assert.equal(await page.locator("[data-comparison-region]").count(), slugs.length);
  for (const slug of slugs) {
    const data = source(slug);
    const row = page.locator(`[data-comparison-region=${slug}]`);
    const counts = ["high", "candidate", "low_confidence"].map(tier => tileCount(data, tier));
    const action = await row.getByRole("link", { name: /GeoJSON/ }).boundingBox();
    assert.ok(action && action.height >= 44 && action.x + action.width <= page.viewportSize().width);
    const result = await row.locator("td").allTextContents();
    assert.deepEqual(result.slice(1, 5), [data._meta.total_tiles_scanned, ...counts].map(n => n.toLocaleString("en-PH")));
    const calibration = slug === "ncr" ? "ncr_holdout" : data._meta.calibrated ? "regional_holdout" : "no_local_calibration";
    assert.ok(csv.includes(`"/data/rooftop_solar_${slug}.geojson","published","${data._meta.generated_utc}",${data._meta.total_tiles_scanned},"${calibration}",${counts.join(",")}\r\n`));
    assert.equal(await row.locator("time").getAttribute("datetime"), data._meta.generated_utc);
    assert.equal(await row.getByRole("link", { name: /on the map/ }).getAttribute("href"), `/map?region=${slug}`);
    assert.equal(await row.getByRole("link", { name: /GeoJSON/ }).getAttribute("href"), `/data/rooftop_solar_${slug}.geojson`);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
});

test("map deep links and area selector move the map and preserve Greater Metro Manila LGU scope", async t => {
  const page = await offlinePage(t);
  await page.goto(origin + "/map/?region=cebu");
  const select = page.getByRole("combobox", { name: "Survey area" });
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  assert.equal(await select.inputValue(), "cebu");
  await page.waitForFunction(() => Math.abs(window.__solarMapPHMap.getCenter().lat - 10.275) < 0.1);
  assert.equal(await page.locator("#strip-total").textContent(), "681");
  assert.equal(await page.locator("#strip-cities").textContent(), "41");
  assert.match(await page.locator("#strip-city-scope").textContent(), /61 in the Greater Metro Manila survey/);
  assert.equal(await page.locator("#legend-mid").textContent(), "0.213");
  assert.equal(await page.locator("#legend-max").textContent(), "0.426");
  const city = page.locator('#top-cities-list [data-city]').first();
  await city.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#city-back:focus').count(), 1);
  assert.ok(await page.evaluate(() => window.__solarMapPHMap.getCenter().lat > 14));
  assert.equal(await select.inputValue(), "ncr");
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#top-cities-list [data-city]:focus').count(), 1);
  assert.ok(!new URL(page.url()).searchParams.has('city'));
  await select.selectOption("davao");
  await page.waitForFunction(() => Math.abs(window.__solarMapPHMap.getCenter().lat - 7.1) < 0.1);
  assert.equal(new URL(page.url()).searchParams.get("region"), "davao");
  await page.reload();
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  assert.equal(await select.inputValue(), "davao");
});

test("city links distinguish missing rows from a measured zero", async t => {
  const page = await offlinePage(t);
  await page.goto(origin + "/map/?city=pateros");
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  assert.equal(await page.locator("#city-name").textContent(), "Pateros");
  assert.ok(await page.locator("#city-missing").isVisible());
  assert.ok(await page.locator("#city-csv").isHidden());
  assert.ok(await page.locator("#city-high").isHidden());
  const zero = JSON.parse(readFileSync("dist/data/city_detection_counts.json", "utf8")).rows.find(r => r.n_high === 0);
  await page.click("#city-back");
  await page.fill("#city-search", zero.name);
  await page.press("#city-search", "Enter");
  assert.ok(await page.locator("#city-missing").isHidden());
  assert.equal(await page.locator("#city-high").innerText(), "0");
  assert.ok(await page.locator("#city-csv").isVisible());
});

test("map names unavailable layers and excludes them from the loaded count", async t => {
  const page = await offlinePage(t, { failedRegion: "cebu", mobile: true });
  await page.goto(origin + "/map/?region=cebu");
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  assert.match(await page.locator("#map-data-status").textContent(), /Could not load detections for Cebu Metro/);
  assert.equal(await page.locator("#strip-total").textContent(), "657");
  assert.equal(await page.locator("#strip-cities").textContent(), "41");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
  // Keep at least a third of the first screen available to the map, even
  // when the failed-layer notice wraps on a narrow phone.
  assert.ok(await page.locator("#map").evaluate(el => el.getBoundingClientRect().top < innerHeight * 2 / 3));
});

test("tiles with absent or invalid scores never inherit their region's calibration badge", async t => {
  const page = await offlinePage(t, { missingScore: true });
  await page.goto(origin + "/map/?region=cebu");
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  const flags = await page.evaluate(() => window.__solarMapPHMap.getSource("v11-high").serialize().data.features
    .filter(f => f.properties._region_slug === "cebu").map(f => f.properties._calibrated));
  assert.equal(flags.filter(value => value === false).length, 2);
  assert.ok(flags.includes(true));
});

test("rendered Cebu high tier stays selectable across a basemap theme change", async t => {
  const page = await offlinePage(t);
  await page.goto(origin + "/map/?region=cebu");
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  const tile = source("cebu").features.find(f => f.properties.tier === "high" && f.properties.calibrated);
  const center = tile.geometry.coordinates;
  // Separate nearby dots before testing the actual pointer target.
  await page.evaluate(center => { window.__solarMapPHMap.jumpTo({ center, zoom: 16 }); }, center);
  const attribution = page.locator("#map .maplibregl-ctrl-attrib-inner");
  for (const theme of ["light", "dark"]) {
    await page.locator("[data-theme-toggle]:visible").click();
    await page.waitForFunction(({ theme, center }) => {
      const map = window.__solarMapPHMap;
      return document.documentElement.dataset.theme === theme && map.loaded() &&
        (map.getPaintProperty("osm", "raster-brightness-max") < 1) === (theme === "dark") &&
        map.queryRenderedFeatures(map.project(center), { layers: ["v11-high-dots"] })
          .some(f => f.properties._region_slug === "cebu");
    }, { theme, center });
    await attribution.waitFor();
    assert.match(await attribution.innerText(), /OpenStreetMap contributors/);
    const position = await page.evaluate(center => {
      const { x, y } = window.__solarMapPHMap.project(center);
      return { x, y };
    }, center);
    await page.locator("#map canvas").click({ position });
    await page.locator("#detection-detail").waitFor();
    assert.match(await page.innerText("#det-headline"), /Image tile in .*Cebu/i);
    assert.equal(await page.innerText("#det-tier-badge"), "CALIBRATED HIGH TIER");
    assert.equal(await page.innerText("#det-score"), tile.properties.score_calibrated.toFixed(2) + " (local calibration)");
    await page.click("#det-back");
    assert.ok(await page.isHidden("#detection-detail"));
  }
});

test("a pointer hit on a rendered NCR footprint opens a building detail", async t => {
  const page = await offlinePage(t);
  await page.goto(origin + "/map/?region=ncr");
  await page.waitForFunction(() => !document.querySelector("#map-region").disabled);
  const buildings = JSON.parse(readFileSync("dist/data/per_building_solar_ncr.geojson", "utf8"));
  const large = buildings.features.filter(f => f.geometry.type === "Polygon")
    .sort((a, b) => b.properties.panel_area_m2 - a.properties.panel_area_m2)[0];
  await page.evaluate(ring => {
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    window.__solarMapPHMap.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]],
      { animate: false, maxZoom: 19 });
  }, large.geometry.coordinates[0]);
  // The bounding box center can be outside a concave footprint. Find a fill
  // hit away from dots, which have their own handlers and also open cards.
  const hit = await page.waitForFunction(() => {
    const map = window.__solarMapPHMap;
    if (!map.loaded()) return false;
    const { clientWidth: w, clientHeight: h } = map.getCanvas();
    const layers = ["buildings-fill", "high-dots", "orphan-rings"];
    const fractions = [0.5, 0.4, 0.6, 0.3, 0.7];
    for (const fx of fractions) for (const fy of fractions) {
      const x = Math.round(w * fx), y = Math.round(h * fy);
      const top = map.queryRenderedFeatures([x, y], { layers })[0];
      if (top?.layer.id === "buildings-fill") return { x, y };
    }
  });
  await page.locator("#map canvas").click({ position: await hit.jsonValue() });
  await page.locator("#detection-detail").waitFor();
  assert.match(await page.innerText("#det-headline"), / roof$/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

test("compare two quotes locally, adjust usage, export and reset", async t => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, viewport: { width: 375, height: 812 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === "http://localhost" && !url.search) {
      if (url.pathname === "/compare/") return route.fulfill({path:"dist/compare/index.html"});
      if (url.pathname === "/favicon.svg") return route.fulfill({status:204});
      if (/^\/_astro\/[\w.-]+\.(js|css|woff2)$/.test(url.pathname)) return route.fulfill({path:"dist" + url.pathname});
    }
    errors.push(url.origin + url.pathname);
    return route.abort();
  });
  page.setDefaultTimeout(6000);
  await page.goto("http://localhost/compare/#bill=6000&kwh=100&area=30");
  await page.waitForSelector("#comparison");
  const amount = () => page.locator('[data-metric="value"] td').allTextContents();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(page.url(), "http://localhost/compare/");
  assert.match(await page.innerText("#fit"), /3.6 kWp.*layout for B/);
  assert.equal(await overflow(), false);
  await page.fill("#rate", "12");
  assert.equal(await page.inputValue("#utility"), "manual");
  assert.deepEqual(await amount(), ["₱7,200","₱7,200"]);
  await page.fill("#kwh", "0");
  assert.deepEqual(await amount(), ["₱0","₱0"]);
  assert.match(await page.innerText('[data-metric="years"]'), /No offset/);
  await page.fill("#kwh", "100");
  await page.locator('#advanced summary').click();
  await page.check("#export");
  assert.equal(await page.getAttribute("#credit","aria-invalid"),"true");
  assert.equal(await page.getAttribute("#credit","aria-describedby"),"credit-error");
  assert.ok(await page.isVisible("#credit-error"));
  assert.equal(await page.isHidden("#comparison"), true);
  assert.equal(await page.isDisabled("#csv"), true);
  await page.fill("#credit", "5");
  assert.equal(await page.isVisible("#credit-error"), false);
  assert.notEqual(...await amount());
  await page.locator("#monthly summary").click();
  assert.equal(await page.locator("#monthsB tbody tr").count(),12);
  assert.equal(await overflow(), false);
  const downloaded = page.waitForEvent("download");
  await page.click("#csv");
  const lines = readFileSync(await (await downloaded).path(), "utf8").trim().split(/\r?\n/);
  assert.equal(lines.length, 25);
  assert.match(lines[0], /export_php_kwh/);
  assert.match(lines[1], /"A",1,3,195000,6000,100,"entered",12,"My own rate",50,5,/);
  assert.match(lines[24], /"B",12,5,/);
  await page.uncheck("#export");
  assert.deepEqual(await amount(), ["₱7,200","₱7,200"]);
  const original = await page.innerText("#season");
  assert.match(original, /Apr .*438 kWh for A, 730 kWh for B.*Dec/);
  assert.equal(await page.innerText("#tick-max"), "800");
  assert.equal(await page.innerText("#tick-mid"), "400");
  assert.match(await page.innerText("#chart-source"), /Greater Metro Manila.*2001 to 2025/);
  const heights = await page.locator(".chart > div:nth-child(4) i").evaluateAll(bars =>
    bars.map(bar => bar.getBoundingClientRect().height / bar.parentElement.getBoundingClientRect().height));
  assert.ok(Math.abs(heights[0] - 438/800) < .001 && Math.abs(heights[1] - 730/800) < .001);
  await page.selectOption("#sun", "cebu");
  assert.notEqual(await page.innerText("#season"), original);
  const examples = JSON.parse(readFileSync("dist/data/utility-examples.json","utf8"));
  for (const [i, rate] of examples.rates.entries()) {
    await page.selectOption("#utility", String(i+1));
    assert.equal(Number(await page.inputValue("#rate")), rate.php_per_kwh);
    assert.ok((await page.innerText("#utility option:checked")).includes(rate.name));
  }
  await page.fill("#sizeA", "-2");
  assert.equal(await page.isHidden("#comparison"), true);
  assert.match(await page.innerText("#problem"), /Quote A Size/);
  assert.ok(await page.isVisible("#sizeA-error"));
  await page.click("#reset");
  assert.equal(await page.inputValue("#bill"), "5000");
  assert.equal(await page.isVisible("#comparison"), true);
  assert.equal(await page.isChecked("#export"), false);
  await page.goto("about:blank");
  await page.goto("http://localhost/compare/#area=24&kwh=120");
  await page.waitForSelector("#comparison");
  assert.equal(await page.inputValue("#area"), "24");
  assert.equal(await page.inputValue("#kwh"), "120");
  assert.equal(page.url(), "http://localhost/compare/");
  assert.deepEqual(errors, []);
});

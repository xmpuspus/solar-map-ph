import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

async function comparisonPage(t) {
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
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

test("compare two quotes locally, adjust usage, export and reset", async t => {
  const page = await comparisonPage(t);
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
});

test("compare household use without approved export credits on mobile and in print", async t => {
  const page = await comparisonPage(t);
  await page.goto("http://localhost/compare/");
  await page.waitForSelector("#comparison");
  const note = page.locator(".insight #without-credits");
  const amounts = metric => page.locator(`[data-metric="${metric}"] td`).allTextContents();
  assert.equal(await note.isVisible(), false);
  await page.click("#advanced summary");
  await page.check("#export");
  assert.equal(await note.isVisible(), false);
  await page.fill("#credit", "5");
  console.log(await page.innerText(".insight"), await amounts("value"), await amounts("avoided"));
  assert.equal(await note.isVisible(), true);
  const original = await note.innerText();
  assert.match(original, /Without export credits.*A ₱30,000.*B ₱30,000/);
  assert.match(original, /extra cost.*depends on export credits/i);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.emulateMedia({ media: "print" });
  assert.equal(await note.isVisible(), true);
  assert.equal(await note.innerText(), original);
  await page.emulateMedia({ media: "screen" });

  await page.uncheck("#export");
  assert.equal(await note.isVisible(), false);
  assert.deepEqual(await amounts("value"), ["₱30,000", "₱30,000"]);
  await page.check("#export");
  await page.fill("#credit", "5");
  await page.fill("#priceB", "195000");
  assert.doesNotMatch(await note.innerText(), /extra cost/);
  await page.fill("#priceB", "150000");
  assert.doesNotMatch(await note.innerText(), /extra cost/);
  await page.fill("#sizeA", "5");
  await page.fill("#sizeB", "3");
  assert.match(await note.innerText(), /extra cost.*depends on export credits/i);
  await page.fill("#sizeA", "3");
  await page.fill("#sizeB", "5");
  await page.fill("#priceB", "325000");
  // Half this load just exceeds A's December generation of 245.53488 kWh.
  await page.fill("#kwh", "491.07");
  assert.match(await page.innerText("#detail"), /to recover/);
  assert.equal(...await amounts("avoided"));
  assert.doesNotMatch(await note.innerText(), /extra cost/);
  await page.fill("#kwh", "");
  await page.fill("#credit", "100");
  assert.deepEqual(await amounts("value"), ["₱60,000", "₱60,000"]);
  assert.doesNotMatch(await note.innerText(), /extra cost/);
  await page.fill("#credit", "5");
  await page.fill("#kwh", "0");
  assert.match(await note.innerText(), /A ₱0.*B ₱0/);
  await page.fill("#kwh", "2000");
  await page.fill("#bill", "50000");
  assert.deepEqual(await amounts("credited"), ["₱0", "₱0"]);
  assert.doesNotMatch(await note.innerText(), /extra cost/);
  await page.fill("#credit", "");
  assert.equal(await note.isVisible(), false);
  assert.equal(await page.isDisabled("#csv"), true);
  await page.click("#reset");
  assert.equal(await note.isVisible(), false);
});

for (const enabled of [true, false]) {
  test(`utility switch clears a ${enabled ? "visible" : "hidden"} export rate`, async t => {
    const page = await comparisonPage(t);
    await page.goto("http://localhost/compare/");
    await page.waitForSelector("#comparison");
    await page.click("#advanced summary");
    await page.check("#export");
    await page.fill("#credit", "5");
    if (!enabled) await page.uncheck("#export");
    await page.click("#advanced summary");
    const negros = await page.locator("#utility option").filter({ hasText: "Negros Power" }).getAttribute("value");
    await page.selectOption("#utility", negros);
    console.log("After utility switch", await page.inputValue("#credit"), await page.innerText("#problem"),
      await page.isVisible("#comparison") ? await page.innerText("#difference") : "Results hidden");
    assert.equal(await page.inputValue("#credit"), "");
    assert.equal(await page.isChecked("#export"), enabled);
    assert.match(await page.innerText("#credit-reset"), /export rate cleared/i);
    if (!enabled) {
      assert.ok(await page.isDisabled("#credit"));
      assert.ok(await page.isVisible("#comparison"));
      assert.deepEqual(await page.locator('[data-metric="credited"] td').allTextContents(), ["₱0", "₱0"]);
      await page.click("#advanced summary");
      await page.check("#export");
    }
    assert.ok(await page.isVisible("#credit-error"));
    assert.ok(await page.isHidden("#comparison"));
    assert.ok(await page.isDisabled("#csv"));
    assert.ok(await page.isDisabled("#print"));
    await page.fill("#credit", "4");
    assert.ok(await page.isVisible("#comparison"));
    assert.ok(await page.isEnabled("#print"));
    assert.equal(await page.innerText("#credit-reset"), "");
    const download = page.waitForEvent("download");
    await page.click("#csv");
    const rows = readFileSync(await (await download).path(), "utf8").trim().split(/\r?\n/).slice(1);
    assert.equal(rows.length, 24);
    for (const row of rows) assert.match(row, /"Negros Power[^"]*",50,4,/);
  });
}

test("utility switch includes custom mode but preserves same-supplier edits", async t => {
  const page = await comparisonPage(t);
  await page.goto("http://localhost/compare/");
  await page.click("#advanced summary");
  await page.check("#export");
  await page.fill("#credit", "5");
  await page.fill("#bill", "6100");
  await page.selectOption("#sun", "cebu");
  await page.uncheck("#export");
  await page.check("#export");
  assert.equal(await page.inputValue("#credit"), "5");
  await page.fill("#rate", "12");
  assert.equal(await page.inputValue("#utility"), "manual");
  assert.equal(await page.inputValue("#credit"), "");
  await page.fill("#credit", "3");
  await page.fill("#rate", "13");
  assert.equal(await page.inputValue("#credit"), "3");
  await page.selectOption("#utility", "0");
  assert.equal(await page.inputValue("#credit"), "");
  await page.fill("#credit", "4");
  await page.selectOption("#utility", "manual");
  assert.equal(await page.inputValue("#credit"), "");
  await page.click("#reset");
  assert.equal(await page.innerText("#credit-reset"), "");
  assert.ok(await page.isVisible("#comparison"));
  assert.equal(await page.isChecked("#export"), false);
});

// Post-deploy verification against the live alias. Every assertion is a claim
// this branch changed, so a stale cached deploy fails loudly instead of
// returning a green 200 with old content.
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";

const { electricity_rate: rate } = JSON.parse(readFileSync(new URL("../public/data/tariff.json", import.meta.url), "utf8"));
const month = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(rate.as_of + "-01T00:00:00Z"));
const BASE = process.argv[2] ?? "https://solarmap.ph";
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${name}${detail ? "  " + detail : ""}`);
};

mkdirSync("../tmp/live", {recursive:true});
const b = await chromium.launch({channel:"chrome"});

// 1. Homepage content, light mode, desktop.
{
  const ctx = await b.newContext({ colorScheme: "light", viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  const res = await p.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  check("homepage 200", res?.status() === 200, `status=${res?.status()}`);
  const body = await p.locator("body").innerText();
  check("current rate in prose", body.includes(rate.php_per_kwh.toFixed(4)));
  check("current tariff month", body.includes(month + " Meralco residential rate"));
  check("net-metering eligibility ceiling", body.includes("100 kW eligibility ceiling"));
  check("no stale 12.50", !body.includes("12.50"));
  check("home links to regional map and comparison", body.includes("Explore the map") && body.includes("Compare solar quotes"));
  check("footer coverage updated", /Detections in \d+ Greater Metro Manila cities and municipalities, plus \d+ other/.test(body));
  check("no YYYY-QN placeholder", !body.includes("YYYY-QN"));
  check("survey vintage shown", /Survey vintage 2026Q2, generated 2026-05-08/.test(body));
  check("no em-dash or en-dash", !/[—–]/.test(body));
  check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  await ctx.close();
}

// 2. Theme toggle drives the page and the browser chrome color.
{
  const ctx = await b.newContext({ colorScheme: "light", viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  const read = () => p.evaluate(() => {
    const tags = [...document.querySelectorAll('meta[name="theme-color"]')];
    const eff = tags.filter((t) => !t.media || matchMedia(t.media).matches).pop();
    return {
      theme: document.documentElement.getAttribute("data-theme"),
      bg: getComputedStyle(document.body).backgroundColor,
      chrome: eff?.getAttribute("content"),
      label: document.querySelector("[data-theme-label]")?.textContent,
    };
  });
  await p.locator("nav [data-theme-toggle]").first().click();
  await p.waitForTimeout(400);
  let s = await read();
  check("toggle -> light", s.theme === "light" && s.chrome === "#fbfaf6", JSON.stringify(s));
  await p.locator("nav [data-theme-toggle]").first().click();
  await p.waitForTimeout(400);
  s = await read();
  check("toggle -> dark", s.theme === "dark" && s.bg === "rgb(16, 21, 28)" && s.chrome === "#10151c", JSON.stringify(s));
  await ctx.close();
}

// 3. Address field above the fold on a phone.
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  const top = await p.locator("#roof-address").evaluate((el) => el.getBoundingClientRect().top);
  check("address field above the fold at 390px", top > 0 && top < 844, `top=${Math.round(top)}`);
  await ctx.close();
}

// 4. Roof lookup end to end against the live third-party APIs.
{
  const ctx = await b.newContext({ colorScheme: "dark", viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await p.click('[data-fill="SM Megamall, Mandaluyong"]');
  await p.click("#roof-submit");
  await p.waitForSelector("#roof-results:not(.hidden)", { timeout: 120000 });
  await p.waitForTimeout(3000);
  const t = await p.locator("#roof-results").innerText();
  // The application-packet panel sits in a collapsed <details>, and innerText
  // skips collapsed subtrees. textContent sees it.
  const raw = await p.locator("#roof-results").textContent();
  check("results cite current month and range", t.includes(month + " Meralco residential rate of ₱" + rate.php_per_kwh.toFixed(4) + "/kWh") && /₱55,000 to ₱75,000 market/.test(t));
  check("packet distinguishes export and own use", raw.includes("own-use, zero-export system"));
  check("illustrative annual no-export scenario", /Illustrative annual no-export scenario: ₱[\d,]+/i.test(t));
  check("no NaN in results", !/NaN/.test(t));
  await p.screenshot({ path: "../tmp/live/live-results-dark.png", fullPage: false });
  await ctx.close();
}

// 5. Map page: scoping, vintage, and a dimmed basemap in dark mode.
{
  const ctx = await b.newContext({ colorScheme: "dark", viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const res = await p.goto(BASE + "/map", { waitUntil: "networkidle", timeout: 60000 });
  check("map 200", res?.status() === 200, `status=${res?.status()}`);
  await p.waitForTimeout(6000);
  const body = await p.locator("body").innerText();
  check("precision scoped to NCR holdout", body.includes("96% precision on the NCR holdout"));
  check("map survey vintage", /Greater Metro Manila layer, generated 2026-05-10/.test(body));
  const brightness = await p.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--basemap-brightness-max").trim(),
  );
  check("dark basemap token applied", Math.abs(parseFloat(brightness) - 0.62) < 1e-6, `--basemap-brightness-max=${brightness}`);
  check("map canvas rendered", (await p.locator("#map canvas").count()) > 0);
  await p.screenshot({ path: "../tmp/live/live-map-dark.png" });
  await ctx.close();
}

// 6. Safety page deadline and the public tariff file.
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/safety", { waitUntil: "networkidle", timeout: 60000 });
  const body = await p.locator("body").innerText();
  check("safety identifies the eligibility ceiling", body.includes("100 kW eligibility ceiling"));
  check("safety covers zero-export requirements", body.includes("zero-export pathway"));
  const r = await p.request.get(BASE + "/data/tariff.json");
  const j = await r.json();
  check("public tariff.json matches committed rate and month", j.electricity_rate?.php_per_kwh === rate.php_per_kwh && j.electricity_rate?.as_of === rate.as_of, `as_of=${j.electricity_rate?.as_of}`);
  await ctx.close();
}

{
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(BASE + "/compare", {waitUntil:"networkidle"});
  await page.fill("#rate", "12");
  await page.fill("#kwh", "100");
  check("quote comparison honors billed use", (await page.locator('[data-metric="value"] td').allTextContents()).join("|") === "₱7,200|₱7,200");
  check("mobile layout fits", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const data = await page.request.get(BASE + "/data/regional-survey.csv");
  check("all eight regional rows match this build", data.ok() && await data.text() === readFileSync("dist/data/regional-survey.csv", "utf8"));
  await page.close();
}
await b.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log("FAILED:", failed.map((f) => f.name).join(", "));
  process.exit(1);
}

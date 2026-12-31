// From site/, after pnpm build. Pass the preview origin as the first argument.
import { chromium } from "playwright";
import { mkdirSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";

const base = process.argv[2] ?? "http://127.0.0.1:4321";
const dir = "../tmp/recording";
const size = { width: 1280, height: 856 };
mkdirSync(dir, { recursive: true });
// Chrome can leave a complete WebM behind if it exits before Playwright
// resolves the video path. Allow a verified recording to be encoded again.
async function record() {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" });
  const context = await browser.newContext({ viewport: size, colorScheme: "light", recordVideo: { dir, size } });
  const page = await context.newPage();
  const settle = async () => {
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
  };
  async function scroll(distance) {
    for (let i = 0; i < 48; i++) {
      const step = distance * (Math.cos(Math.PI * i / 48) - Math.cos(Math.PI * (i + 1) / 48)) / 2;
      await page.evaluate(top => window.scrollBy({ top, behavior: "instant" }), step);
      await page.waitForTimeout(22);
    }
  }
  try {
    await page.goto(base + "/");
    await settle();
    await page.locator(".intro a[href='/compare']").click();
    await page.waitForSelector("#comparison");
    await settle();
    await page.fill("#kwh", "480");
    await page.locator("#daytime").focus();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(180);
    }
    await page.waitForTimeout(1650);
    await scroll(430);
    await page.waitForTimeout(1250);
    await page.check("#export");
    await page.fill("#credit", "5.5");
    await page.waitForSelector("#comparison");
    await page.waitForTimeout(1700);
    await page.selectOption("#sun", "cebu");
    await page.selectOption("#utility", { label: await page.locator("#utility option").filter({ hasText: "VECO" }).innerText() });
    await page.waitForTimeout(1750);
    await page.locator("nav a[href='/regions']").first().click();
    await page.waitForSelector("[data-comparison-region=cebu]");
    await settle();
    await page.waitForTimeout(1800);
  } finally {
    await context.close();
    await browser.close();
  }

  const video = dir + "/planner.webm";
  renameSync(await page.video().path(), video);
  return video;
}

const video = base === "--from-video" ? process.argv[3] : await record();
if (!video) throw new Error("Pass a saved WebM path after --from-video.");
const palette = dir + "/palette.png";
// Trim the blank area below Chrome’s 768 px capture on headless hosts.
const filter = "crop=1280:768:0:0,fps=8,scale=1000:-2:flags=lanczos";
const ffmpeg = args => execFileSync("ffmpeg", ["-v","error","-y","-ss","0.45","-i",video,...args]);
ffmpeg(["-vf", filter + ",palettegen=max_colors=256:stats_mode=diff", "-frames:v", "1", palette]);
ffmpeg(["-i",palette,"-lavfi",filter + " [x];[x][1:v] paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle",
  "-loop","0","../docs/screenshots/map-hero.gif"]);

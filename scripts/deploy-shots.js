// Local check of the password flow + phone/desktop screenshots.
// GAME_URL=http://localhost:8788 GAME_PASSWORD=... node scripts/deploy-shots.js
// Playwright is not a dependency; set PLAYWRIGHT_PATH to its index.mjs if it is not installed.
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || 'playwright');
const base = process.env.GAME_URL || 'http://localhost:8788',
  pw = process.env.GAME_PASSWORD,
  out = process.env.OUT_DIR || 'shots-mobile';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
async function session(name, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra }),
    page = await ctx.newPage();
  await page.goto(base + '/');
  await page.waitForURL('**/login');
  await page.screenshot({ path: `${out}/${name}-login.png` });
  await page.fill('input[name=password]', pw);
  await Promise.all([page.waitForURL(base + '/'), page.click('button')]);
  await page.waitForTimeout(1500);
  return { ctx, page };
}
async function shoot(name, viewport, extra) {
  const { ctx, page } = await session(name, viewport, extra);
  if (await page.locator('#away[open]').count()) {
    await page.screenshot({ path: `${out}/${name}-report-auto.png` });
    await page.click('#away button');
    await page.waitForTimeout(300);
  }
  await page.fill('#words', 'Gather wood and build a wall, but do not trust Viktor');
  await page.click('#order button');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}-top.png` });
  await page.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
  await page.click('#reportButton');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}-report.png` });
  await page.click('#away button');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log(name, 'horizontal overflow:', overflow);
  await ctx.close();
}
await shoot('mobile', { width: 390, height: 844 }, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await shoot('desktop', { width: 1280, height: 800 });
await browser.close();

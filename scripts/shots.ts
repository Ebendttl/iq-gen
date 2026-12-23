/** Screenshots of each state at desktop and phone width, all widths at once.
 *  npx tsx scripts/shots.ts http://localhost:3000 <out dir> [name filter] */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const [base = 'http://localhost:3000', out = 'shots', only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 900 }, laptop: { width: 1280, height: 720 }, phone: { width: 390, height: 844 }, wide: { width: 1888, height: 812 } };

async function scrub(page: Page, seconds: number) {
  await page.locator('input[type=range]').evaluate((el, t) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(t));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, seconds);
  await page.waitForTimeout(120);
}

const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all(
  Object.entries(SIZES).map(async ([name, viewport]) => {
    const phone = name === 'phone';
    const context = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(String(e)));
    await page.goto(base);
    await page.waitForTimeout(2600);
    const shot = async (label: string) => {
      if (`${name}-${label}`.includes(only)) await page.screenshot({ path: `${out}/${name}-${label}.png` });
    };
    await shot('1-hero');
    const pin = await page.locator('.hero__pin').evaluate((el) => Math.max(0, (el as HTMLElement).offsetHeight - innerHeight));
    for (const [label, screens] of [['1b-scan', 0.4], ['1c-scanned', 1]] as const) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), pin + screens * viewport.height);
      await page.waitForTimeout(250);
      await shot(label);
    }
    for (const part of ['run__head', 'left']) {
      await page.locator(`.${part}`).first().evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
      await page.waitForTimeout(250);
      await shot(part);
    }
    await page.locator('.stage').evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
    const marks = (process.env.AT ?? '').split(',').filter(Boolean).map((s) => s.split('=') as [string, string]);
    for (const [label, t] of marks) {
      await scrub(page, Number(t));
      await shot(label);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, wide > 0 ? `overflows by ${wide}px` : 'no sideways overflow', problems.length ? problems.slice(0, 3) : 'no console errors');
    await context.close();
  }),
);
await browser.close();

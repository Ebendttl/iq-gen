/**
 * Films the demo: draws every frame of /film at 3840 x 2160 and hands it to ffmpeg.
 * The page's clock is ours, so each frame is exact however long it takes to draw.
 *
 *   npx tsx scripts/film.ts stills 1.2 8 14.5      a few frames, as pictures
 *   npx tsx scripts/film.ts shot marking walls     whole shots, to film/shots/*.mp4
 *
 * Needs the dev server on :3000. SCALE=1 films at 1920 x 1080; STEP=2 draws every second frame.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type CDPSession, type Page } from '@playwright/test';
import { endOf, FPS, SHOTS } from '../src/film/plan';

const [mode = 'stills', ...args] = process.argv.slice(2);
const scale = Number(process.env.SCALE ?? 2);
const step = Number(process.env.STEP ?? 1);
const out = process.env.OUT ?? 'film';
const base = process.env.BASE ?? 'http://localhost:3000';
mkdirSync(`${out}/shots`, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-lcd-text', '--hide-scrollbars'],
});

// Stopped early, the browser must go too: a stray one keeps drawing and slows everything else.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => void browser.close().finally(() => process.exit(1)));

async function open(ids: string[]): Promise<{ page: Page; cdp: CDPSession }> {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.clock.install({ time: 0 });
  // Installed, the clock still keeps real time. Paused, it only moves when we say so.
  await page.clock.pauseAt(1000);
  await page.goto(`${base}/film`);
  // waitForFunction polls on the page's clock, which we have stopped.
  for (let i = 0; !(await page.evaluate(() => Boolean(window.film))); i++) {
    if (i > 200) throw new Error('The film page never started. Is the dev server running?');
    await page.clock.runFor(50);
    await new Promise((r) => setTimeout(r, 100));
  }
  await page.evaluate((wanted) => window.film!.load(wanted), ids);
  // The app frames load their fonts and 3D in real time, and settle on ours.
  const settle = async (rounds: number) => {
    for (let i = 0; i < rounds; i++) {
      // Jumps, so animations draw once per step and not twelve times.
      await page.clock.fastForward(200);
      await new Promise((r) => setTimeout(r, 60));
    }
  };
  log(ids + ' loaded');
  await settle(30);
  await page.evaluate(() => window.film!.ready());
  await settle(15);
  log(ids + ' settled');
  const cdp = await page.context().newCDPSession(page);
  // A session of its own doesn't know the page's scale, and would hand back a shrunken copy.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: scale, mobile: false });
  const got = widthOf(await shoot(cdp));
  if (got !== 1920 * scale) throw new Error(`Frames come out ${got} wide and should be ${1920 * scale}.`);
  return { page, cdp };
}

const tick = (n: number) => Math.round(((n + 1) * 1000) / FPS) - Math.round((n * 1000) / FPS);
const log = (s: string) => process.env.DEBUG && console.log(((performance.now()) / 1000).toFixed(1), s);
async function draw(page: Page, n: number): Promise<void> {
  await page.evaluate((t) => window.film!.frame(t), n / FPS);
  await page.clock.runFor(tick(n));
}
const shoot = async (cdp: CDPSession) =>
  Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 97, optimizeForSpeed: true })).data, 'base64');

/** Reads the width from a JPEG's frame header. */
function widthOf(jpeg: Buffer): number {
  for (let i = 2; i < jpeg.length; i += 2 + jpeg.readUInt16BE(i + 2)) if (jpeg[i + 1]! >= 0xc0 && jpeg[i + 1]! <= 0xc2) return jpeg.readUInt16BE(i + 7);
  return 0;
}

/** Frames of motion a still needs before it. */
const RUN_UP: Record<string, number> = { hook: 24, job: 150, walls: 45, phones: 30 };

if (mode === 'stills') {
  const times = args.map(Number);
  const byShot = SHOTS.map((s, i) => ({ s, at: times.filter((t) => t >= s.from && t < endOf(i)) })).filter((x) => x.at.length);
  await Promise.all(
    byShot.map(async ({ s, at }) => {
      const { page, cdp } = await open([s.id]);
      const wanted = new Set(at.map((t) => Math.round(t * FPS)));
      for (let n = Math.round(s.from * FPS); n <= Math.max(...wanted); n++) {
        // The pencil and the walls ease towards where they are told to be, so give them a short run-up.
        const near = at.some((t) => n <= t * FPS && n > t * FPS - (RUN_UP[s.id] ?? 1));
        const began = performance.now();
        if (near) await draw(page, n);
        if (wanted.has(n)) log(`${s.id} drew a frame in ${Math.round(performance.now() - began)}ms`);
        if (wanted.has(n)) writeFileSync(`${out}/still-${(n / FPS).toFixed(1).padStart(4, '0')}.jpg`, await shoot(cdp));
      }
      await page.close();
    }),
  );
} else {
  for (const id of args) {
    const i = SHOTS.findIndex((s) => s.id === id);
    const began = Date.now();
    const { page, cdp } = await open([id]);
    const first = Math.round(SHOTS[i]!.from * FPS);
    const last = Math.round(endOf(i) * FPS);
    // No looking ahead: at this size x264 would hold more than a gigabyte of frames.
    const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-threads', '1', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS / step), '-i', '-', '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-crf', '9', '-pix_fmt', 'yuv444p', '-threads', '2', `${out}/shots/${id}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let n = first; n < last; n++) {
      await draw(page, n);
      if ((n - first) % step) continue;
      if (!ffmpeg.stdin.write(await shoot(cdp))) await new Promise((r) => ffmpeg.stdin.once('drain', r));
      if ((n - first) % 60 === 0) console.log(`${id} ${n - first}/${last - first} ${Math.round((Date.now() - began) / 1000)}s`);
    }
    ffmpeg.stdin.end();
    await new Promise((r) => ffmpeg.on('close', r));
    await page.close();
    console.log(`${id} done in ${Math.round((Date.now() - began) / 1000)}s`);
  }
}
await browser.close();

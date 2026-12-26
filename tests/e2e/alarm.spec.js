// End-to-end: runs the BUILT single file in a real browser with a fake screen share.
// The fake "game" is a colourful moving scene; a flat light-grey panel is drawn in the
// bottom-right to stand in for the Lie Detector popup.
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const APP = '/lie-detector-alarm.html'; // served by scripts/serve.mjs (see playwright.config.js)
// The offline test opens the file directly: offline mode would also cut off the local server,
// and a file:// page is how people actually run the downloaded app.
const APP_FILE = 'file://' + fileURLToPath(new URL('../../dist/lie-detector-alarm.html', import.meta.url));

const fakeShare = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const x = c.getContext('2d');
    window.__popup = false;
    window.__menu = false;
    window.__moving = true;
    let t = 0;
    setInterval(() => {
      if (window.__moving) t++;
      for (let i = 0; i < 8; i++) {
        x.fillStyle = `hsl(${(i * 45 + t * 3) % 360} 70% 45%)`;
        x.fillRect(i * 160, 0, 160, 720);
      }
      if (window.__popup) {
        x.fillStyle = '#2b2f36'; x.fillRect(840, 340, 420, 360);
        x.fillStyle = '#ececec'; x.fillRect(856, 356, 388, 120);
        x.fillStyle = '#d5d8dc'; x.fillRect(856, 476, 388, 210);
        x.fillStyle = '#be965a';
        for (const tx of [935, 1065, 1195]) x.fillRect(tx - 50, 580, 100, 75);
      }
      if (window.__menu) {
        // a light-grey side panel plus a busy item grid, like an equipment window
        x.fillStyle = '#dfe1e3'; x.fillRect(850, 350, 170, 330);
        for (let gx = 1030; gx < 1260; gx += 44) for (let gy = 350; gy < 680; gy += 44) {
          x.fillStyle = `hsl(${(gx + gy) % 360} 60% 50%)`; x.fillRect(gx, gy, 40, 40);
        }
      }
    }, 50);
    return c.captureStream(20);
  };
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(fakeShare);
  await page.goto(APP);
});

test('stays quiet during normal play and alarms when the popup appears', async ({ page }) => {
  await page.click('#go');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'watch');
  await page.waitForTimeout(1500);
  expect(Number(await page.textContent('#score'))).toBeLessThan(10);
  await expect(page.locator('#alarm')).not.toHaveAttribute('open', '');

  await page.evaluate(() => { window.__popup = true; });
  await expect(page.locator('#alarm')).toHaveAttribute('open', '', { timeout: 4000 });
  expect(Number(await page.textContent('#score'))).toBeGreaterThanOrEqual(80);

  await page.click('#ack');
  await expect(page.locator('#alarm')).not.toHaveAttribute('open', '');
});

test('warns when the feed freezes and recovers when it moves again', async ({ page }) => {
  await page.click('#go');
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__moving = false; });
  await expect(page.locator('#view')).toHaveClass(/stale/, { timeout: 16000 });
  await page.evaluate(() => { window.__moving = true; });
  await expect(page.locator('#view')).not.toHaveClass(/stale/, { timeout: 3000 });
});

test('threshold can be set with the keyboard and is remembered', async ({ page }) => {
  await page.focus('#meter');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tag')).toHaveText('55%');
  await page.reload();
  await expect(page.locator('#tag')).toHaveText('55%');
});

test('alarm beeps steadily and goes silent the moment it is dismissed', async ({ page }) => {
  await page.evaluate(() => {
    window.__beeps = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      window.__beeps.push({ when, now: this.context.currentTime });
      return start.call(this, when);
    };
  });
  await page.click('#go');
  await page.evaluate(() => { window.__popup = true; });
  await expect(page.locator('#alarm')).toHaveAttribute('open', '', { timeout: 4000 });
  await page.waitForTimeout(3000);

  const beeps = await page.evaluate(() => window.__beeps.map((b) => b.when));
  // queued ahead on the audio clock, evenly spaced 0.4 s apart
  expect(beeps.length).toBeGreaterThanOrEqual(10);
  for (let i = 1; i < beeps.length; i++) expect(beeps[i] - beeps[i - 1]).toBeCloseTo(0.4, 2);

  await page.click('#ack');
  const queuedAt = await page.evaluate(() => window.__beeps.length);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__beeps.length)).toBe(queuedAt);
});

test('preview only redraws while watching', async ({ page }) => {
  await page.evaluate(() => {
    window.__draws = 0;
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      if (this.canvas.id === 'pv') window.__draws++;
      return draw.apply(this, a);
    };
  });
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__draws)).toBe(0); // idle: no work

  await page.click('#go');
  await page.waitForTimeout(1500);
  const watching = await page.evaluate(() => window.__draws);
  expect(watching).toBeGreaterThan(10);   // live preview is running
  expect(watching).toBeLessThan(60);      // ~one draw per video frame (20 fps fake), not per display refresh

  await page.click('#go');
  const stoppedAt = await page.evaluate(() => window.__draws);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__draws)).toBe(stoppedAt);
});

test('double-clicking start opens only one capture', async ({ page }) => {
  await page.evaluate(() => {
    window.__opens = 0;
    const real = navigator.mediaDevices.getDisplayMedia;
    navigator.mediaDevices.getDisplayMedia = async (...a) => {
      window.__opens++;
      await new Promise((r) => setTimeout(r, 300)); // user picking a window
      return real(...a);
    };
  });
  await page.dblclick('#go');
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__opens)).toBe(1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'watch');
});

test('threshold slider reports its value to screen readers', async ({ page }) => {
  const meter = page.getByRole('slider', { name: 'Alarm threshold' });
  await expect(meter).toHaveAttribute('aria-valuenow', '50');
  await expect(meter).toHaveAttribute('aria-valuemin', '10');
  await expect(meter).toHaveAttribute('aria-valuemax', '80');
  await meter.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(meter).toHaveAttribute('aria-valuenow', '49');
});

test('works fully offline: no network requests, font is built in', async ({ page, context }) => {
  const external = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url())) external.push(r.url()); });
  await page.goto(APP_FILE);
  await context.setOffline(true);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('700 16px Fredoka'))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('500 16px Fredoka'))).toBe(true);
  expect(external).toEqual([]);
});

test('an open grey menu in the corner does not set off the alarm', async ({ page }) => {
  await page.click('#go');
  await page.evaluate(() => { window.__menu = true; });
  await page.waitForTimeout(2500);
  expect(Number(await page.textContent('#score'))).toBeLessThan(30);
  await expect(page.locator('#alarm')).not.toHaveAttribute('open', '');
});

// End-to-end: each watcher can be switched off on its own, and the switches are remembered.
import { test, expect } from '@playwright/test';

const APP = '/maple-monitor.html'; // served by scripts/serve.mjs (see playwright.config.js)
const FW = 1280, FH = 720, ICON = 27, BAR_X = 900, BAR_Y = 20;

// A moving "game" with a made-up buff icon top-right and an optional popup-like panel bottom-right.
const fakeShare = ({ ICON, BAR_X, BAR_Y }) => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const x = c.getContext('2d');
    window.__popup = false;
    window.__buff = true;
    let t = 0;
    setInterval(() => {
      t++;
      x.fillStyle = `hsl(${(t * 2) % 360} 40% 25%)`; x.fillRect(0, 0, 1280, 720);
      if (window.__buff) {
        x.fillStyle = '#2f7d3a'; x.fillRect(BAR_X, BAR_Y, ICON, ICON);
        x.fillStyle = '#b8f28a'; x.fillRect(BAR_X + 4, BAR_Y + 3, 19, 6); x.fillRect(BAR_X + 10, BAR_Y + 9, 6, 15);
      }
      if (window.__popup) {
        x.fillStyle = '#2b2f36'; x.fillRect(840, 340, 420, 360);
        x.fillStyle = '#ececec'; x.fillRect(856, 356, 388, 120);
        x.fillStyle = '#d5d8dc'; x.fillRect(856, 476, 388, 210);
        x.fillStyle = '#be965a';
        for (const tx of [935, 1065, 1195]) x.fillRect(tx - 50, 580, 100, 75);
      }
    }, 50);
    return c.captureStream(20);
  };
  window.__sines = 0;
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) { if (this.type === 'sine') window.__sines++; return start.apply(this, a); };
};

async function startWatching(page) {
  await page.click('#go');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'watch');
}

async function teachBuff(page) {
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');
  const r = await page.locator('#pv').boundingBox();
  const sw = FW * 0.45, sh = FH * 0.2, k = Math.min(r.width / sw, r.height / sh);
  const dx = (r.width - sw * k) / 2, dy = (r.height - sh * k) / 2;
  await page.mouse.click(r.x + dx + (BAR_X + ICON / 2 - FW * 0.55) * k, r.y + dy + (BAR_Y + ICON / 2) * k);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(fakeShare, { ICON, BAR_X, BAR_Y });
  await page.goto(APP);
});

test('switching the Lie Detector off keeps it quiet; switching it back on works again', async ({ page }) => {
  await expect(page.locator('#ldOn')).toBeChecked();
  await startWatching(page);
  await page.locator('.mini:has(#ldOn)').click();
  await expect(page.locator('#ldOn')).not.toBeChecked();

  await page.evaluate(() => { window.__popup = true; });
  await page.waitForTimeout(2500);
  await expect(page.locator('#alarm')).not.toHaveAttribute('open', '');
  await expect(page.locator('#score')).toHaveText('off');

  await page.locator('.mini:has(#ldOn)').click();
  await expect(page.locator('#alarm')).toHaveAttribute('open', '', { timeout: 4000 });
});

test('pausing the buff watcher keeps the buff but stops the chime', async ({ page }) => {
  await startWatching(page);
  await teachBuff(page);
  await page.locator('.mini:has(#buffOn)').click();
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'off');
  await expect(page.locator('#buffState')).toHaveText('paused');

  await page.evaluate(() => { window.__buff = false; }); // buff wears off while paused
  await page.waitForTimeout(8000);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'off');
  expect(await page.evaluate(() => window.__sines)).toBe(0);

  // switched back on: still knows the buff, no re-teaching, and notices it's gone
  await page.locator('.mini:has(#buffOn)').click();
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'gone', { timeout: 11000 });
});

test('both switches are remembered after a reload', async ({ page }) => {
  await page.locator('.mini:has(#ldOn)').click();
  await page.locator('.mini:has(#buffOn)').click();
  await page.reload();
  await expect(page.locator('#ldOn')).not.toBeChecked();
  await expect(page.locator('#buffOn')).not.toBeChecked();
  await expect(page.locator('body')).toHaveAttribute('data-ld', 'off');
});

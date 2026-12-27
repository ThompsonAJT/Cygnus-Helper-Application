// End-to-end: the buff watcher, using a fake screen share with a made-up buff bar.
import { test, expect } from '@playwright/test';

const APP = '/maple-monitor.html'; // served by scripts/serve.mjs (see playwright.config.js)
const FW = 1280, FH = 720, ICON = 27, BAR_X = 900, BAR_Y = 20, STEP = 32;

const fakeShare = ({ ICON, BAR_X, BAR_Y, STEP }) => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const x = c.getContext('2d');
    window.__buffs = ['sun', 'leaf', 'moon', 'bolt']; // left to right
    const icons = {
      sun: () => { x.fillStyle = '#e8a33a'; x.fillRect(0, 0, ICON, ICON); x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(13, 13, 8, 0, 7); x.fill(); },
      leaf: () => { x.fillStyle = '#2f7d3a'; x.fillRect(0, 0, ICON, ICON); x.fillStyle = '#b8f28a'; x.fillRect(4, 3, 19, 6); x.fillRect(10, 9, 6, 15); },
      moon: () => { x.fillStyle = '#2b3a7a'; x.fillRect(0, 0, ICON, ICON); x.fillStyle = '#dfe6ff'; x.fillRect(3, 3, 8, 8); x.fillRect(16, 3, 8, 8); x.fillRect(8, 15, 11, 9); },
      bolt: () => { x.fillStyle = '#7a2b6e'; x.fillRect(0, 0, ICON, ICON); x.fillStyle = '#ffd1f4'; for (let i = 0; i < 4; i++) x.fillRect(i * 7, 2, 3, 23); },
    };
    let t = 0;
    setInterval(() => {
      t++;
      x.fillStyle = `hsl(${(t * 2) % 360} 40% 25%)`; x.fillRect(0, 0, 1280, 720); // moving "game"
      window.__buffs.forEach((name, i) => {
        x.save(); x.translate(BAR_X + i * STEP, BAR_Y); icons[name](); x.restore();
      });
      // a skill effect flashing over the buff bar: covered for 1.5 s out of every 2.5 s
      if (window.__flicker && (Date.now() % 2500) < 1500) {
        x.fillStyle = '#fff6c0'; x.fillRect(BAR_X - 10, BAR_Y - 6, STEP * 4 + 20, ICON + 12);
      }
    }, 50);
    return c.captureStream(20);
  };
};

/** Starts watching and waits until the (fake) screen share is actually running. */
async function startWatching(page) {
  await page.click('#go');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'watch');
}

/** Client coordinates of the i-th buff icon's centre on the preview while teaching. */
async function iconOnPreview(page, i) {
  const r = await page.locator('#pv').boundingBox();
  const sw = FW * 0.45, sh = FH * 0.2, k = Math.min(r.width / sw, r.height / sh);
  const dx = (r.width - sw * k) / 2, dy = (r.height - sh * k) / 2;
  const fx = BAR_X + i * STEP + ICON / 2 - FW * 0.55, fy = BAR_Y + ICON / 2;
  return { x: r.x + dx + fx * k, y: r.y + dy + fy * k };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(fakeShare, { ICON, BAR_X, BAR_Y, STEP });
  await page.goto(APP);
  await page.evaluate(() => {
    window.__sines = 0; window.__squares = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) {
      if (this.type === 'sine') window.__sines++; else window.__squares++;
      return start.apply(this, a);
    };
  });
});

test('teach a buff, lose it, get a gentle chime, get it back', async ({ page }) => {
  await startWatching(page);
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');

  const p = await iconOnPreview(page, 1); // the "leaf" buff
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');
  await page.waitForTimeout(2500);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok'); // still there: no alert
  expect(await page.evaluate(() => window.__sines)).toBe(0);

  // the buff wears off (you died)
  await page.evaluate(() => { window.__buffs = ['sun', 'moon', 'bolt']; });
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'gone', { timeout: 11000 });
  expect(await page.evaluate(() => window.__sines)).toBeGreaterThan(0);    // soft chime
  expect(await page.evaluate(() => window.__squares)).toBe(0);             // not the loud alarm
  await expect(page.locator('#alarm')).not.toHaveAttribute('open', '');    // and no alarm dialog
  await expect(page.locator('#say')).toContainText('buff is gone');
  await expect(page.locator('#buffState')).toHaveText('gone!');

  // you reuse it; it comes back in a different slot
  await page.evaluate(() => { window.__buffs = ['moon', 'bolt', 'sun', 'leaf']; });
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok', { timeout: 4000 });
});

test('a reshuffled buff bar does not count as losing the buff', async ({ page }) => {
  await startWatching(page);
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');
  const p = await iconOnPreview(page, 2); // "moon"
  await page.mouse.click(p.x, p.y);
  await page.evaluate(() => { window.__buffs = ['moon', 'leaf']; }); // other buffs ended, moon moved
  await page.waitForTimeout(5000);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');
  expect(await page.evaluate(() => window.__sines)).toBe(0);
});

test('the learned buff is remembered after a reload, and holding the button forgets it', async ({ page }) => {
  await startWatching(page);
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');
  const p = await iconOnPreview(page, 0);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');

  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');

  const b = await page.locator('#buff').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'none');
});

test('teaching a buff before sharing the screen explains what to do', async ({ page }) => {
  await page.click('#buff');
  await expect(page.locator('body')).not.toHaveAttribute('data-buff', 'learn');
  await expect(page.locator('#say')).toContainText('Start watching first');
});

test('during a Lie Detector alarm the buff shows as gone but the chime waits', async ({ page }) => {
  await startWatching(page);
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');
  const p = await iconOnPreview(page, 1);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');

  await page.click('#test'); // loud alarm for 2.5 s
  await page.evaluate(() => { window.__buffs = ['sun', 'moon']; });
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'gone', { timeout: 11000 });
  // the gentle chime comes once the alarm is over
  await expect.poll(() => page.evaluate(() => window.__sines), { timeout: 11000 }).toBeGreaterThan(0);
});

test('you can drag a box around the buff instead of clicking', async ({ page }) => {
  await startWatching(page);
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');
  const c = await iconOnPreview(page, 3); // "bolt"
  const half = 18; // a bit bigger than the icon on the preview
  await page.mouse.move(c.x - half, c.y - half);
  await page.mouse.down();
  await page.mouse.move(c.x, c.y, { steps: 4 });
  await page.mouse.move(c.x + half, c.y + half, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');

  await page.evaluate(() => { window.__buffs = ['sun', 'leaf', 'moon']; });
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'gone', { timeout: 11000 });
});

test('skill effects flashing over the buff bar do not set off the chime', async ({ page }) => {
  await startWatching(page);
  await page.click('#buff');
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'learn');
  const p = await iconOnPreview(page, 1);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');
  await expect(page.locator('#buffState')).toContainText('active ·', { timeout: 10000 });

  await page.evaluate(() => { window.__flicker = true; });
  await page.waitForTimeout(12000);
  await expect(page.locator('body')).toHaveAttribute('data-buff', 'ok');
  expect(await page.evaluate(() => window.__sines)).toBe(0);
});

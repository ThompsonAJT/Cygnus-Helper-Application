// End-to-end: runs the BUILT single file in a real browser with a fake screen share.
// The fake "game" is a colourful moving scene; a flat light-grey panel is drawn in the
// bottom-right to stand in for the Lie Detector popup.
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const APP = 'file://' + fileURLToPath(new URL('../../dist/lie-detector-alarm.html', import.meta.url));

const fakeShare = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const x = c.getContext('2d');
    window.__popup = false;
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
        x.fillStyle = '#ececec'; x.fillRect(856, 372, 388, 130);
        x.fillStyle = '#d5d8dc'; x.fillRect(856, 502, 388, 180);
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
  expect(Number(await page.textContent('#score'))).toBeGreaterThan(30);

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
  await expect(page.locator('#tag')).toHaveText('35%');
  await page.reload();
  await expect(page.locator('#tag')).toHaveText('35%');
});

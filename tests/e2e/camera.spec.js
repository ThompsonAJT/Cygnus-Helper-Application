// End-to-end: the OBS camera button must never end up watching a regular webcam.
import { test, expect } from '@playwright/test';

const APP = '/maple-monitor.html'; // served by scripts/serve.mjs (see playwright.config.js)

/** Fakes cameras: `devices` is a list of {deviceId, label}; the first one is the browser's default. */
const fakeCameras = (devices) => {
  window.__stopped = [];
  const make = (d) => {
    const c = document.createElement('canvas');
    c.width = 640; c.height = 360;
    const x = c.getContext('2d');
    setInterval(() => { x.fillStyle = `hsl(${Date.now() / 20 % 360} 50% 40%)`; x.fillRect(0, 0, 640, 360); }, 50);
    const s = c.captureStream(10), t = s.getVideoTracks()[0];
    Object.defineProperty(t, 'label', { value: d.label });
    t.getSettings = () => ({ deviceId: d.deviceId });
    const stop = t.stop.bind(t);
    t.stop = () => { window.__stopped.push(d.label); stop(); };
    return s;
  };
  navigator.mediaDevices.getUserMedia = async ({ video }) => {
    const id = video && video.deviceId && video.deviceId.exact;
    const d = id ? devices.find((v) => v.deviceId === id) : devices[0];
    if (!d) throw new DOMException('not found', 'NotFoundError');
    return make(d);
  };
  navigator.mediaDevices.enumerateDevices = async () => devices.map((d) => ({ kind: 'videoinput', ...d }));
};

test('with no OBS camera, it explains and does not watch the webcam', async ({ page }) => {
  await page.addInitScript(fakeCameras, [{ deviceId: 'cam1', label: 'Integrated Webcam' }]);
  await page.goto(APP);
  await page.click('#cam');
  await expect(page.locator('#say')).toContainText('No OBS camera found');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'idle');
  expect(await page.evaluate(() => window.__stopped)).toContain('Integrated Webcam'); // webcam released
});

test('switches from the default webcam to OBS Virtual Camera and remembers it', async ({ page }) => {
  await page.addInitScript(fakeCameras, [
    { deviceId: 'cam1', label: 'Integrated Webcam' },
    { deviceId: 'obs1', label: 'OBS Virtual Camera' },
  ]);
  await page.goto(APP);
  await page.click('#cam');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'watch');
  await expect(page.locator('body')).toHaveAttribute('data-src', 'cam');
  expect(await page.evaluate(() => localStorage.getItem('ld_cam'))).toBe('obs1');
  expect(await page.evaluate(() => window.__stopped)).toContain('Integrated Webcam');
});

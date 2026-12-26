// Popup detection. scoreRegion() is pure so it can be unit-tested without a browser.
import { REGION, SAMPLE_W } from './config.js';

/**
 * Scores RGBA pixels of the watched region.
 * The Lie Detector panel is a large, flat, light-grey area: bright (185–248)
 * with almost no colour (channel spread ≤ 14). Normal gameplay rarely is.
 * @param {Uint8ClampedArray|Uint8Array} d RGBA pixel data
 * @returns {{score:number, sig:number}} score = fraction of panel-grey pixels,
 *   sig = cheap signature used to notice a frozen feed
 */
export function scoreRegion(d) {
  let n = 0, sig = 0;
  for (let i = 0; i < d.length; i += 36) sig = (sig * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx - mn <= 14 && mn >= 185 && mx <= 248) n++;
  }
  return { score: n / (d.length / 4), sig };
}

/** Source rectangle of the watched region for a frame of size W×H. */
export function regionRect(W, H) {
  return {
    sx: W * REGION.x0,
    sy: H * REGION.y0,
    sw: W * (REGION.x1 - REGION.x0),
    sh: H * (REGION.y1 - REGION.y0),
  };
}

const work = document.createElement('canvas');
const wx = work.getContext('2d', { willReadFrequently: true });

/** Crops + downsamples a frame (ImageBitmap or <video>) and scores it. */
export function analyse(src) {
  const W = src.width || src.videoWidth, H = src.height || src.videoHeight;
  if (!W) return null;
  const { sx, sy, sw, sh } = regionRect(W, H);
  const w = SAMPLE_W, h = Math.round(w * sh / sw);
  work.width = w;
  work.height = h;
  wx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  return scoreRegion(wx.getImageData(0, 0, w, h).data);
}

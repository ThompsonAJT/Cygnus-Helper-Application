// Popup detection: crops the watched region out of a frame and scores it.
import { REGION, SAMPLE_W } from './config.js';
import { scoreRegion } from './score.js';

export { scoreRegion };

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

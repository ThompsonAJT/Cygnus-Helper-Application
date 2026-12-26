// Popup detection: grabs the search area out of a frame and looks for the popup in it.
import { SEARCH, SAMPLE_W } from './config.js';
import { findPopup } from './score.js';

/** Source rectangle of the search area for a frame of size W×H. */
export function searchRect(W, H) {
  return {
    sx: W * SEARCH.x0,
    sy: H * SEARCH.y0,
    sw: W * (SEARCH.x1 - SEARCH.x0),
    sh: H * (SEARCH.y1 - SEARCH.y0),
  };
}

const work = document.createElement('canvas');
const wx = work.getContext('2d', { willReadFrequently: true });

/**
 * Downsamples the search area of a frame (ImageBitmap or <video>) and finds the popup.
 * @returns {{score:number, sig:number, box:{x:number,y:number,w:number,h:number}|null}|null}
 *   box is in fractions of the search area (0–1), ready to draw on the preview
 */
export function analyse(src) {
  const W = src.width || src.videoWidth, H = src.height || src.videoHeight;
  if (!W) return null;
  const { sx, sy, sw, sh } = searchRect(W, H);
  const w = SAMPLE_W, h = Math.round(w * sh / sw);
  work.width = w;
  work.height = h;
  wx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  const frameW = w / (SEARCH.x1 - SEARCH.x0); // whole-frame width in sample pixels
  const r = findPopup(wx.getImageData(0, 0, w, h).data, w, h, frameW);
  const box = r.box && { x: r.box.x / w, y: r.box.y / h, w: r.box.w / w, h: r.box.h / h };
  return { score: r.score, sig: r.sig, box };
}

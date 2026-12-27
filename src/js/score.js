// Pure scoring logic with no DOM access, so it runs in Node tests too.
//
// The Lie Detector popup always has the same layout:
//
//   ┌──────────────────────────────┐
//   │  light panel   (≈ 239,239,239)│  top band:  y  8–32 %
//   ├──────────────────────────────┤
//   │  grey panel    (≈ 202,206,209)│  mid band:  y 40–62 %
//   │     [tile] [tile] [tile]      │  tile row:  y 70–90 %, warm sepia/gold
//   └──────────────────────────────┘
//
// Other game windows (equipment, inventory…) are also grey, but they are a
// single shade and don't have a much lighter band sitting on top of a darker
// one, or a row of sepia tiles. Each band is split into columns and we count
// how many columns look right, so a panel covering only part of the box fails.
//
// Where the popup lands depends on the game's resolution and UI scale, so
// findPopup() slides that layout over the bottom-right of the screen at many
// sizes and keeps the best match.

const TOP = { y0: 0.08, y1: 0.32, x0: 0.03, x1: 0.97, cols: 8, need: 0.5 };
const MID = { y0: 0.40, y1: 0.62, x0: 0.03, x1: 0.97, cols: 8, need: 0.5 };
const TILES = { y0: 0.70, y1: 0.90, x0: 0.18, x1: 0.82, cols: 6, need: 0.25 };
const WEIGHTS = { top: 0.35, mid: 0.35, tiles: 0.3 };

/** Popup width ÷ height. */
export const POPUP_ASPECT = 1.19;
/** Popup widths to try, as fractions of the frame width. */
const MIN_W = 0.19, MAX_W = 0.62, SCALE_STEP = 1.1;

const flat = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) <= 16;
export const isLight = (r, g, b) => flat(r, g, b) && Math.min(r, g, b) >= 226 && Math.max(r, g, b) <= 250;
export const isMidGrey = (r, g, b) => flat(r, g, b) && Math.min(r, g, b) >= 186 && Math.max(r, g, b) <= 224;
export const isWarm = (r, g, b) => r - b >= 35 && r >= g && g >= b && r >= 90;

/** Summed-area table of a pixel test, so any rectangle's count is O(1). */
function integral(d, w, h, test) {
  const W = w + 1, s = new Int32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (test(d[i], d[i + 1], d[i + 2])) row++;
      s[(y + 1) * W + x + 1] = s[y * W + x + 1] + row;
    }
  }
  return { s, W };
}
const count = ({ s, W }, x0, y0, x1, y1) => s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0];

/** Fraction of a band's columns (inside box bx,by,bw,bh) where enough pixels match. */
function band(sat, bx, by, bw, bh, b) {
  const y0 = Math.round(by + b.y0 * bh), y1 = Math.max(y0 + 1, Math.round(by + b.y1 * bh));
  const x0 = bx + b.x0 * bw, x1 = bx + b.x1 * bw;
  let good = 0;
  for (let c = 0; c < b.cols; c++) {
    const cx0 = Math.round(x0 + (x1 - x0) * c / b.cols);
    const cx1 = Math.max(cx0 + 1, Math.round(x0 + (x1 - x0) * (c + 1) / b.cols));
    if (count(sat, cx0, y0, cx1, y1) >= b.need * (cx1 - cx0) * (y1 - y0)) good++;
  }
  return good / b.cols;
}

// A band only earns credit once more than half its columns match, and full
// credit when all of them do: menus that are partly grey score little.
const banded = (c) => Math.max(0, (c - 0.5) / 0.5);
// The tile row needs about two thirds of its columns to be sepia for full credit.
const tiled = (c) => Math.min(1, c / 0.67);

function layoutScore(sats, bx, by, bw, bh) {
  const top = band(sats.light, bx, by, bw, bh, TOP);
  if (top <= 0.5) return { score: 0, parts: { top, mid: 0, tiles: 0 } }; // cheap early exit
  const mid = band(sats.mid, bx, by, bw, bh, MID);
  const tiles = band(sats.warm, bx, by, bw, bh, TILES);
  let score = WEIGHTS.top * banded(top) + WEIGHTS.mid * banded(mid) + WEIGHTS.tiles * tiled(tiles);
  if (tiles < 0.34) score *= 0.5; // no tile row: almost certainly some other grey window
  return { score, parts: { top, mid, tiles } };
}

function signature(d) {
  let sig = 0;
  for (let i = 0; i < d.length; i += 36) sig = (sig * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
  return sig;
}

function saturations(d, w, h) {
  return { light: integral(d, w, h, isLight), mid: integral(d, w, h, isMidGrey), warm: integral(d, w, h, isWarm) };
}

/**
 * Scores an image that is exactly the popup's bounding box.
 * @returns {{score:number, parts:{top:number, mid:number, tiles:number}, sig:number}}
 */
export function scoreRegion(d, w, h) {
  return { ...layoutScore(saturations(d, w, h), 0, 0, w, h), sig: signature(d) };
}

/**
 * Searches an image (usually the bottom-right of the screen) for the popup at any position and size.
 * @param {Uint8ClampedArray|Uint8Array} d RGBA pixels, row-major
 * @param {number} w width
 * @param {number} h height
 * @param {number} frameW width of the whole captured frame in the same pixel units
 *   (popup sizes are relative to it)
 * @returns {{score:number, parts:object, box:{x:number,y:number,w:number,h:number}|null, sig:number}}
 *   box is in pixels of this image
 */
export function findPopup(d, w, h, frameW = w) {
  const sats = saturations(d, w, h);
  let best = { score: 0, parts: { top: 0, mid: 0, tiles: 0 }, box: null };
  for (let pw = MIN_W * frameW; pw <= MAX_W * frameW; pw *= SCALE_STEP) {
    const bw = Math.round(pw), bh = Math.round(pw / POPUP_ASPECT);
    if (bw > w || bh > h) break;
    const step = Math.max(2, Math.round(bw / 24));
    for (let by = h - bh; by >= 0; by -= step) {
      for (let bx = w - bw; bx >= 0; bx -= step) {
        const r = layoutScore(sats, bx, by, bw, bh);
        // on a tie, prefer the bigger box so the outline wraps the whole popup
        if (r.score > best.score || (r.score > 0 && r.score === best.score && bw > best.box.w)) {
          best = { ...r, box: { x: bx, y: by, w: bw, h: bh } };
        }
      }
    }
  }
  return { ...best, sig: signature(d) };
}

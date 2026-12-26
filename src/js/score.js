// Pure scoring logic with no DOM access, so it runs in Node tests too.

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

// Pure buff-icon matching (no DOM), so it runs in Node tests too.
//
// The player "teaches" the app a buff by clicking its icon once. We keep a
// small patch from the middle of that icon, then look for it anywhere in the
// buff bar with normalised cross-correlation (NCC). Searching the whole bar
// matters because buff icons shuffle around as other buffs come and go.
//
// NCC compares the *pattern* of the pixels, not their absolute brightness, so
// small changes in lighting or compression don't matter. 1 = identical,
// 0 = unrelated. Each colour channel is compared, so two icons with the same
// shapes but different colours don't match.

/**
 * Copies a size×size patch centred on (cx, cy) out of an RGBA image.
 * @returns {{w:number, h:number, data:Uint8ClampedArray}|null} null if it doesn't fit
 */
export function cutPatch(d, w, h, cx, cy, size) {
  const x0 = Math.round(cx - size / 2), y0 = Math.round(cy - size / 2);
  if (x0 < 0 || y0 < 0 || x0 + size > w || y0 + size > h) return null;
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    const from = ((y0 + y) * w + x0) * 4;
    out.set(d.subarray(from, from + size * 4), y * size * 4);
  }
  return { w: size, h: size, data: out };
}

/** Mean-centred template channels plus their energy, computed once per template. */
function prepare(tpl) {
  const n = tpl.w * tpl.h, v = new Float32Array(n * 3);
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mean[c] += tpl.data[i * 4 + c];
  for (let c = 0; c < 3; c++) mean[c] /= n;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      const x = tpl.data[i * 4 + c] - mean[c];
      v[i * 3 + c] = x;
      energy += x * x;
    }
  }
  return { v, energy, n };
}

/**
 * Finds the best match of a template anywhere in an RGBA image.
 * @param {Uint8ClampedArray} d image pixels (RGBA, row-major)
 * @param {number} w image width
 * @param {number} h image height
 * @param {{w:number,h:number,data:Uint8ClampedArray}} tpl the learned patch
 * @returns {{score:number, x:number, y:number}} score in [-1, 1]; x/y = top-left of the best match
 */
export function matchTemplate(d, w, h, tpl) {
  const { v, energy } = prepare(tpl);
  const tw = tpl.w, th = tpl.h, n = tw * th;
  let best = { score: -1, x: 0, y: 0 };
  if (energy < 1e-6) return best; // a flat template can't be matched meaningfully
  for (let y = 0; y + th <= h; y++) {
    for (let x = 0; x + tw <= w; x++) {
      // mean of this window, per channel
      let m0 = 0, m1 = 0, m2 = 0;
      for (let j = 0; j < th; j++) {
        let i = ((y + j) * w + x) * 4;
        for (let k = 0; k < tw; k++, i += 4) { m0 += d[i]; m1 += d[i + 1]; m2 += d[i + 2]; }
      }
      m0 /= n; m1 /= n; m2 /= n;
      let dot = 0, e = 0, t = 0;
      for (let j = 0; j < th; j++) {
        let i = ((y + j) * w + x) * 4;
        for (let k = 0; k < tw; k++, i += 4, t += 3) {
          const a = d[i] - m0, b = d[i + 1] - m1, c = d[i + 2] - m2;
          dot += a * v[t] + b * v[t + 1] + c * v[t + 2];
          e += a * a + b * b + c * c;
        }
      }
      t = 0;
      const score = e > 1e-6 ? dot / Math.sqrt(e * energy) : 0;
      if (score > best.score) best = { score, x, y };
    }
  }
  return best;
}

/** Template ⇄ string, so a learned buff survives reloads (localStorage). */
export function encodeTemplate(tpl) {
  let s = '';
  for (const b of tpl.data) s += String.fromCharCode(b);
  return JSON.stringify({ w: tpl.w, h: tpl.h, data: btoa(s) });
}
export function decodeTemplate(str) {
  try {
    const o = JSON.parse(str);
    const bin = atob(o.data), data = new Uint8ClampedArray(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    return data.length === o.w * o.h * 4 ? { w: o.w, h: o.h, data } : null;
  } catch (e) {
    return null;
  }
}

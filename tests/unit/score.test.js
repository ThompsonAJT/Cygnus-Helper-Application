import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRegion, findPopup, POPUP_ASPECT } from '../../src/js/score.js';

const W = 160, H = 120;

/** Paints a W×H RGBA image: fill(x, y) returns [r, g, b] for each pixel. */
const image = (fill) => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) d.set([...fill(x / W, y / H), 255], (y * W + x) * 4);
  }
  return d;
};

let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 256;
const noise = () => [rnd(), rnd(), rnd()];

/** A synthetic popup: light top panel, mid-grey lower panel, three warm tiles. */
const popup = (x, y) => {
  if (y < 0.36) return [236, 236, 236];
  const inTile = y > 0.68 && y < 0.92 && [0.2, 0.42, 0.64].some((t) => x > t && x < t + 0.16);
  return inTile ? [190, 150, 90] : [213, 216, 220];
};

test('the popup layout scores 100%', () => {
  const r = scoreRegion(image(popup), W, H);
  assert.equal(r.score, 1);
  assert.deepEqual(r.parts, { top: 1, mid: 1, tiles: 1 });
});

test('a popup partly covered by a pet still scores high', () => {
  const covered = (x, y) => (x > 0.7 && y > 0.25 ? [200, 120, 160] : popup(x, y));
  assert.ok(scoreRegion(image(covered), W, H).score >= 0.6);
});

test('colourful gameplay scores near 0%', () => {
  assert.ok(scoreRegion(image(noise), W, H).score < 0.1);
});

test('a grey menu on one side of the box (e.g. equipment window) stays low', () => {
  // left 40%: flat grey panel; right 60%: busy item grid
  const menu = (x) => (x < 0.4 ? [222, 224, 226] : noise());
  assert.ok(scoreRegion(image(menu), W, H).score < 0.3);
});

test('a plain grey screen without the tile row does not reach a full score', () => {
  const r = scoreRegion(image(() => [222, 222, 222]), W, H);
  assert.equal(r.parts.tiles, 0);
  assert.ok(r.score < 1);
});

test('warm colours alone (brown map) do not trigger', () => {
  assert.ok(scoreRegion(image(() => [150, 100, 60]), W, H).score <= 0.2);
});

test('signature is stable for the same picture and changes when it moves', () => {
  const a = image((x) => [Math.floor(x * 255), 80, 160]);
  const b = image((x) => [Math.floor(x * 255), 80, 160]);
  const c = image((x) => [Math.floor(x * 255) ^ 8, 80, 160]);
  assert.equal(scoreRegion(a, W, H).sig, scoreRegion(b, W, H).sig);
  assert.notEqual(scoreRegion(a, W, H).sig, scoreRegion(c, W, H).sig);
});

/* ---------- findPopup: searching a bigger area ---------- */

const SW = 240, SH = 166;
/** A noisy search area with the synthetic popup drawn at (fx, fy) with width fw (fractions of the area). */
const scene = (fx, fy, fw, draw = popup) => {
  const fh = (fw * SW) / POPUP_ASPECT / SH;
  const d = new Uint8ClampedArray(SW * SH * 4);
  for (let y = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++) {
      const u = (x / SW - fx) / fw, v = (y / SH - fy) / fh;
      const px = u >= 0 && u < 1 && v >= 0 && v < 1 ? draw(u, v) : noise();
      d.set([...px, 255], (y * SW + x) * 4);
    }
  }
  return d;
};
const FRAME_W = SW / 0.65;

for (const [fx, fy, fw] of [[0.45, 0.35, 0.5], [0.2, 0.1, 0.62], [0.6, 0.5, 0.36], [0.05, 0.05, 0.9]]) {
  test(`finds the popup wherever it sits (x=${fx}, y=${fy}, width=${fw})`, () => {
    const r = findPopup(scene(fx, fy, fw), SW, SH, FRAME_W);
    assert.ok(r.score >= 0.9, `score was ${r.score}`);
    // the reported box overlaps the drawn popup
    const cx = (r.box.x + r.box.w / 2) / SW, cy = (r.box.y + r.box.h / 2) / SH;
    assert.ok(cx > fx && cx < fx + fw, `box centre x ${cx}`);
    assert.ok(cy > fy && cy < fy + (fw * SW) / POPUP_ASPECT / SH, `box centre y ${cy}`);
  });
}

test('a generic window (light header over grey body, no tiles) stays under the default 50% trigger', () => {
  const generic = (u, v) => (v < 0.36 ? [236, 236, 236] : [205, 208, 211]);
  assert.ok(findPopup(scene(0.4, 0.3, 0.5, generic), SW, SH, FRAME_W).score < 0.5);
});

test('gameplay with no popup scores 0', () => {
  const d = new Uint8ClampedArray(SW * SH * 4).map((_, i) => (i % 4 === 3 ? 255 : rnd()));
  assert.equal(findPopup(d, SW, SH, FRAME_W).score, 0);
});

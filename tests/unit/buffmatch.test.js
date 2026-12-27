import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutPatch, matchTemplate, encodeTemplate, decodeTemplate } from '../../src/js/buffmatch.js';

// atob/btoa exist in Node 16+; a synthetic "buff bar" of 22 px icons on a dark strip.
const W = 200, H = 40, S = 22;

/** Draws icons (each a little pattern function) at the given x positions. */
function bar(icons) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) d.set([20, 22, 30, 255], i * 4);
  for (const { x, draw } of icons) {
    for (let y = 0; y < S; y++) for (let k = 0; k < S; k++) d.set([...draw(k / S, y / S), 255], ((y + 9) * W + x + k) * 4);
  }
  return d;
}
// three made-up icons with distinct patterns
const stripes = (u) => (Math.floor(u * 6) % 2 ? [230, 190, 60] : [40, 110, 210]);
const rings = (u, v) => (Math.hypot(u - 0.5, v - 0.5) * 8 % 2 < 1 ? [200, 60, 80] : [250, 230, 230]);
const checks = (u, v) => ((Math.floor(u * 4) + Math.floor(v * 4)) % 2 ? [60, 200, 120] : [20, 70, 40]);

const learn = (d, x) => cutPatch(d, W, H, x + S / 2, 9 + S / 2, 16);

test('finds a learned icon at the same spot', () => {
  const d = bar([{ x: 20, draw: stripes }, { x: 60, draw: rings }, { x: 100, draw: checks }]);
  const r = matchTemplate(d, W, H, learn(d, 60));
  assert.ok(r.score > 0.99);
  assert.equal(r.x, 63);
});

test('still finds it after the buff bar reshuffles', () => {
  const before = bar([{ x: 20, draw: stripes }, { x: 60, draw: rings }, { x: 100, draw: checks }]);
  const after = bar([{ x: 20, draw: checks }, { x: 140, draw: rings }]);
  const r = matchTemplate(after, W, H, learn(before, 60));
  assert.ok(r.score > 0.99);
  assert.equal(r.x, 143);
});

test('scores low once the icon is gone', () => {
  const before = bar([{ x: 20, draw: stripes }, { x: 60, draw: rings }, { x: 100, draw: checks }]);
  const after = bar([{ x: 20, draw: stripes }, { x: 60, draw: checks }]);
  assert.ok(matchTemplate(after, W, H, learn(before, 60)).score < 0.6);
});

test('the same shape coloured differently does not count', () => {
  // same stripes, but the light and dark colours trade places (like two icons from one art set)
  const recoloured = (u) => (Math.floor(u * 6) % 2 ? [60, 90, 40] : [210, 230, 250]);
  const before = bar([{ x: 60, draw: stripes }]);
  const after = bar([{ x: 60, draw: recoloured }]);
  assert.ok(matchTemplate(after, W, H, learn(before, 60)).score < 0.5);
});

test('a slightly brighter or darker icon still matches', () => {
  const before = bar([{ x: 60, draw: rings }]);
  const after = bar([{ x: 60, draw: (u, v) => rings(u, v).map((c) => Math.min(255, c * 0.85 + 20)) }]);
  assert.ok(matchTemplate(after, W, H, learn(before, 60)).score > 0.95);
});

test('learned icons survive a save and reload', () => {
  const tpl = learn(bar([{ x: 60, draw: rings }]), 60);
  const back = decodeTemplate(encodeTemplate(tpl));
  assert.equal(back.w, tpl.w);
  assert.deepEqual(Array.from(back.data), Array.from(tpl.data));
  assert.equal(decodeTemplate('not json'), null);
});

test('a patch too close to the edge is refused', () => {
  assert.equal(cutPatch(new Uint8ClampedArray(W * H * 4), W, H, 3, 3, 16), null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRegion } from '../../src/js/score.js';

/** Builds an RGBA buffer of `n` pixels where pixel i is colour(i). */
const pixels = (n, colour) => {
  const d = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colour(i);
    d.set([r, g, b, 255], i * 4);
  }
  return d;
};

test('a flat light-grey panel scores 100%', () => {
  const { score } = scoreRegion(pixels(1000, () => [222, 224, 226]));
  assert.equal(score, 1);
});

test('colourful gameplay scores near 0%', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 256;
  const { score } = scoreRegion(pixels(5000, () => [rnd(), rnd(), rnd()]));
  assert.ok(score < 0.05, `score was ${score}`);
});

test('pure white and dark grey do not count', () => {
  assert.equal(scoreRegion(pixels(100, () => [255, 255, 255])).score, 0);
  assert.equal(scoreRegion(pixels(100, () => [90, 90, 90])).score, 0);
});

test('tinted light colours do not count', () => {
  assert.equal(scoreRegion(pixels(100, () => [230, 200, 200])).score, 0);
});

test('half panel, half scene scores about 50%', () => {
  const { score } = scoreRegion(pixels(1000, (i) => (i < 500 ? [220, 220, 222] : [40, 120, 200])));
  assert.equal(score, 0.5);
});

test('signature is stable for the same picture and changes when it moves', () => {
  const a = pixels(900, (i) => [i % 256, 80, 160]);
  const b = pixels(900, (i) => [i % 256, 80, 160]);
  const c = pixels(900, (i) => [(i + 9) % 256, 80, 160]);
  assert.equal(scoreRegion(a).sig, scoreRegion(b).sig);
  assert.notEqual(scoreRegion(a).sig, scoreRegion(c).sig);
});

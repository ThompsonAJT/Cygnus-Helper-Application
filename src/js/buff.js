// Buff watcher: the player teaches it one buff icon; it chimes softly when that buff disappears
// (usually because the character died), and stays quiet otherwise.
import { $, body, store } from './dom.js';
import { state } from './state.js';
import {
  BUFF_REGION, BUFF_FRAME_W, BUFF_ICON, BUFF_MATCH, BUFF_KEEP, BUFF_GONE_MS, BUFF_REMIND_MS,
} from './config.js';
import { matchTemplate, encodeTemplate, decodeTemplate } from './buffmatch.js';
import { chime } from './alarm.js';
import { sayNote } from './guide.js';

const ICON = Math.round(BUFF_ICON * BUFF_FRAME_W); // icon size in sample pixels

let tpl = decodeTemplate(store('ld_buff') || ''); // the learned patch, if any
let missingSince = 0, lastChime = 0, gone = false;
let seen = false;   // recognised since it was learned / came back, so the looser BUFF_KEEP applies
let lastScore = 0;  // shown next to "active"

const work = document.createElement('canvas');
const wx = work.getContext('2d', { willReadFrequently: true });

/** Source rectangle of the buff strip for a W×H frame. */
export function buffRect(W, H) {
  return {
    sx: W * BUFF_REGION.x0,
    sy: H * BUFF_REGION.y0,
    sw: W * (BUFF_REGION.x1 - BUFF_REGION.x0),
    sh: H * (BUFF_REGION.y1 - BUFF_REGION.y0),
  };
}

/** The buff strip of a frame, scaled so icons are about ICON pixels wide. */
function sample(src) {
  const W = src.width || src.videoWidth, H = src.height || src.videoHeight;
  if (!W) return null;
  const { sx, sy, sw, sh } = buffRect(W, H);
  const k = BUFF_FRAME_W / W;
  const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  work.width = w;
  work.height = h;
  wx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  return { d: wx.getImageData(0, 0, w, h).data, w, h };
}

/**
 * The part of an icon we remember: its top strip. Many buff icons draw a
 * countdown number across their middle that changes every second, so the
 * middle would stop matching; the top strip stays the same.
 */
function topStrip(img, cx, cy, size = ICON) {
  const w = Math.max(4, Math.round(0.8 * size)), h = Math.max(3, Math.round(0.3 * size));
  const x0 = Math.round(cx - w / 2), y0 = Math.round(cy - 0.47 * size);
  if (x0 < 0 || y0 < 0 || x0 + w > img.w || y0 + h > img.h) return null;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y0 + y) * img.w + x0) * 4;
    data.set(img.d.subarray(from, from + w * 4), y * w * 4);
  }
  return { w, h, data };
}

const BUFF_LABEL = { none: 'not set', learn: 'picking…', ok: 'active', gone: 'gone!', off: 'paused' };
function setBuff(s) {
  body.dataset.buff = s;
  // while watching, show how well the icon matches so it's easy to see if tracking is shaky
  $('buffState').textContent = s === 'ok' && seen && state.stream
    ? `active · ${Math.round(lastScore * 100)}%`
    : BUFF_LABEL[s];
}
const showState = () => setBuff(state.buffLearning ? 'learn' : !tpl ? 'none' : !state.buffOn ? 'off' : gone ? 'gone' : 'ok');

/** Best score of the new template anywhere else on the bar (the learned icon itself blanked out). */
function lookalike(img, cx, cy, size) {
  const d = new Uint8ClampedArray(img.d);
  const r = Math.ceil(size * 0.75);
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(img.h, cy + r); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(img.w, cx + r); x++) {
      const i = (y * img.w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 0;
    }
  }
  return matchTemplate(d, img.w, img.h, tpl).score;
}

/* ---------- teaching ---------- */

export function startLearning() {
  if (!state.stream) {
    sayNote('Start watching first', 'Press the big play button and share your game, then press me again so I can see your buffs.');
    return;
  }
  state.buffLearning = true;
  showState();
  sayNote('Show me the buff', 'Your buff bar is in my window now. Click the buff you want me to keep an eye on, or drag a box around it. Press my button again to cancel.');
}

export function cancelLearning() {
  state.buffLearning = false;
  showState();
}

/**
 * Learns the icon the player picked on the preview.
 * @param {HTMLVideoElement|ImageBitmap} src current frame
 * @param {number} fx centre of the icon across the buff strip, 0–1
 * @param {number} fy centre of the icon down the buff strip, 0–1
 * @param {number} [fsize] icon size as a fraction of the strip's width, when the player
 *   dragged a box around it; a plain click uses the usual icon size
 */
export function learnAt(src, fx, fy, fsize) {
  const img = sample(src);
  const size = fsize ? Math.max(8, fsize * img.w) : ICON;
  const patch = img && topStrip(img, fx * img.w, fy * img.h, size);
  if (!patch) {
    sayNote('A little closer to the middle', 'That spot is too close to the edge for me to read. Try clicking right in the middle of the icon.');
    return false;
  }
  tpl = patch;
  store('ld_buff', encodeTemplate(tpl));
  if (!state.buffOn) setBuffOn(true); // teaching a buff means you want it watched
  state.buffLearning = false;
  missingSince = 0;
  gone = false;
  seen = true;    // it was just picked from the current frame, so it's clearly there
  lastScore = 1;  // and matches itself perfectly; the next check refreshes the score
  lastChime = 0;
  showState();
  if (lookalike(img, fx * img.w, fy * img.h, size) >= BUFF_KEEP) {
    sayNote('That one looks like another icon', 'I can see something very similar elsewhere on your buff bar, so I might mix them up. Try dragging a tight box around just the buff you want.');
  } else {
    sayNote('Got it!', 'I\'ll watch that buff. If it\'s gone for a few seconds I\'ll give you a soft chime. Hold my button to make me forget it.');
  }
  return true;
}

export function forget() {
  tpl = null;
  store('ld_buff', '');
  state.buffLearning = false;
  gone = false;
  showState();
  sayNote('Buff forgotten', 'I\'ve stopped watching your buff. Press my button any time to teach me a new one.');
}

/* ---------- watching ---------- */

/**
 * Switches buff watching on or off. Off keeps the learned buff, so switching
 * back on needs no re-teaching.
 */
export function setBuffOn(on) {
  state.buffOn = on;
  store('ld_on_buff', on ? '1' : '0');
  $('buffOn').checked = on;
  missingSince = 0;
  gone = false;
  seen = false; // when switched back on, it has to be clearly there again
  lastChime = 0;
  showState();
}

/** Runs on a detection tick with the current frame. */
export function checkBuff(src) {
  if (!tpl || state.buffLearning || !state.buffOn) return;
  const img = sample(src);
  if (!img) return;
  lastScore = matchTemplate(img.d, img.w, img.h, tpl).score;
  const present = lastScore >= (seen ? BUFF_KEEP : BUFF_MATCH);
  if (lastScore >= BUFF_MATCH) seen = true;
  const now = Date.now();
  if (present) {
    if (gone) sayNote('Buff\'s back', 'I can see your buff again. Back to grinding!');
    missingSince = 0;
    gone = false;
    lastChime = 0;
  } else {
    if (!missingSince) missingSince = now;
    if (now - missingSince >= BUFF_GONE_MS) {
      gone = true;  // the button turns orange right away
      seen = false; // once it has really been gone, it has to come back clearly (BUFF_MATCH)
    }
    // ...but hold the chime while the Lie Detector alarm is going; that matters more
    if (gone && !state.alarming && (!lastChime || now - lastChime >= BUFF_REMIND_MS)) {
      chime();
      lastChime = now;
      sayNote('Your buff is gone', 'I can\'t see the buff you asked me to watch. Did you die? Time to use it again.');
      try {
        if (Notification.permission === 'granted') new Notification('Buff gone', { body: 'The buff you asked me to watch has disappeared.' });
      } catch (e) { /* notifications unsupported */ }
    }
  }
  showState();
}

/** Called when watching stops. */
export function resetBuff() {
  state.buffLearning = false;
  missingSince = 0;
  seen = false;
  gone = false;
  lastChime = 0;
  showState();
}

/* ---------- the button: click to teach (or cancel), hold to forget ---------- */

export function initBuff() {
  $('buffOn').checked = state.buffOn;
  const btn = $('buff');
  let holdT = null, held = false;
  btn.addEventListener('pointerdown', () => {
    held = false;
    holdT = setTimeout(() => { held = true; if (tpl) forget(); }, 800);
  });
  const release = () => clearTimeout(holdT);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('click', () => {
    if (held) return; // that was a hold
    if (state.buffLearning) cancelLearning();
    else startLearning();
  });
  showState();
}

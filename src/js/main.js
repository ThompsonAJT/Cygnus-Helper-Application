// Entry point: wires the live preview, threshold meter and detection loop together.
import { $, store } from './dom.js';
import { state } from './state.js';
import { CLEAR_MS, FROZEN_TICKS, HITS_NEEDED, TH_MAX, TH_MIN } from './config.js';
import { analyse, searchRect } from './detect.js';
import { initAlarm, startAlarm, stopAlarm } from './alarm.js';
import { initGuide, setFrozen } from './guide.js';
import { initTheme } from './theme.js';
import { grab, start, stop } from './capture.js';
import { buffRect, checkBuff, initBuff, learnAt } from './buff.js';

$('vol').value = store('ld_vol') || 70;
$('vol').oninput = (e) => store('ld_vol', e.target.value);

/* ---------- live preview ---------- */
const pvc = $('pv');
const pv = pvc.getContext('2d');
function fitPv() {
  const d = devicePixelRatio || 1;
  pvc.width = pvc.clientWidth * d;
  pvc.height = pvc.clientHeight * d;
}
new ResizeObserver(fitPv).observe(pvc);

/** Where the buff strip is drawn on the preview while teaching a buff (canvas pixels). */
function learnView(v) {
  const { sx, sy, sw, sh } = buffRect(v.videoWidth, v.videoHeight);
  const W2 = pvc.width, H2 = pvc.height, k = Math.min(W2 / sw, H2 / sh);
  return { sx, sy, sw, sh, dx: (W2 - sw * k) / 2, dy: (H2 - sh * k) / 2, dw: sw * k, dh: sh * k };
}

// Clicking the preview while teaching a buff picks the icon under the cursor.
pvc.addEventListener('click', (e) => {
  const v = state.video;
  if (!state.buffLearning || !v || !v.videoWidth) return;
  const L = learnView(v), r = pvc.getBoundingClientRect(), d = pvc.width / r.width;
  const fx = ((e.clientX - r.left) * d - L.dx) / L.dw;
  const fy = ((e.clientY - r.top) * d - L.dy) / L.dh;
  if (fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1) learnAt(v, fx, fy);
});

// Draws the watched corner whenever the capture delivers a NEW frame.
// requestVideoFrameCallback fires once per decoded video frame (≤30/s here)
// instead of every display refresh; older browsers fall back to rAF.
// The loop only runs while a stream is active and pauses on its own when the tab is hidden.
function paintLoop(v) {
  const next = v.requestVideoFrameCallback
    ? (fn) => v.requestVideoFrameCallback(fn)
    : (fn) => requestAnimationFrame(fn);
  const draw = () => {
    if (state.video !== v) return; // stream stopped or replaced: end this loop
    if (v.videoWidth && state.buffLearning) {
      // teaching a buff: show the buff strip (top-right) instead, big enough to click an icon
      const L = learnView(v);
      pv.clearRect(0, 0, pvc.width, pvc.height);
      pv.drawImage(v, L.sx, L.sy, L.sw, L.sh, L.dx, L.dy, L.dw, L.dh);
    } else if (v.videoWidth) {
      const { sx, sy, sw, sh } = searchRect(v.videoWidth, v.videoHeight);
      const W2 = pvc.width, H2 = pvc.height, k = Math.min(W2 / sw, H2 / sh); // fit, so the whole search area shows
      const dw = sw * k, dh = sh * k, dx = (W2 - dw) / 2, dy = (H2 - dh) / 2;
      pv.clearRect(0, 0, W2, H2);
      pv.drawImage(v, sx, sy, sw, sh, dx, dy, dw, dh);
      // outline the best popup match once it looks plausible
      if (state.box && state.boxScore >= 0.3) {
        const b = state.box, d = devicePixelRatio || 1;
        pv.lineWidth = 3 * d;
        pv.strokeStyle = state.boxScore * 100 >= state.th ? '#ff7a45' : '#ffd66b';
        pv.setLineDash(state.boxScore * 100 >= state.th ? [] : [8 * d, 6 * d]);
        pv.strokeRect(dx + b.x * dw, dy + b.y * dh, b.w * dw, b.h * dh);
        pv.setLineDash([]);
      }
    }
    next(draw);
  };
  next(draw);
}

/* ---------- threshold meter ---------- */
const meter = $('meter');
const clampTh = (v) => Math.max(TH_MIN, Math.min(TH_MAX, v));
function showTh() {
  $('tag').style.left = state.th + '%';
  $('tag').textContent = state.th + '%';
  meter.setAttribute('aria-valuenow', state.th);
  meter.setAttribute('aria-valuetext', `Alarm at ${state.th}% match`);
}
function setTh(v) {
  state.th = clampTh(v);
  store('ld_th2', state.th);
  showTh();
}
const fromPointer = (e) => {
  const r = meter.getBoundingClientRect();
  setTh(Math.round((e.clientX - r.left) / r.width * 100));
};
meter.onpointerdown = (e) => { meter.setPointerCapture(e.pointerId); fromPointer(e); meter.onpointermove = fromPointer; };
meter.onpointerup = meter.onpointercancel = () => { meter.onpointermove = null; };
meter.tabIndex = 0;
meter.setAttribute('role', 'slider');
meter.setAttribute('aria-label', 'Alarm threshold');
meter.setAttribute('aria-valuemin', TH_MIN);
meter.setAttribute('aria-valuemax', TH_MAX);
meter.onkeydown = (e) => {
  const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (k) { setTh(state.th + k); e.preventDefault(); }
};
showTh();

/* ---------- detection loop ---------- */
let busy = false, ticks = 0;
async function tick() {
  // grabFrame() can take longer than one interval; never run two checks at once
  if (busy) return;
  busy = true;
  let res = null;
  try {
    const f = await grab();
    if (!f) return;
    res = analyse(f);
    if (++ticks % 2 === 0) checkBuff(f); // buffs change slowly: once a second is plenty
    if (f.close) f.close();
  } finally {
    busy = false;
  }
  if (res == null) return;
  state.lastSig = res.sig;
  state.box = res.box;
  state.boxScore = res.score;

  const pct = Math.round(res.score * 100);
  $('score').textContent = pct;
  $('fill').style.width = `calc(${Math.min(100, pct)}% - 6px)`;

  if (state.lastSig === state.prevSig) {
    if (++state.sameFor === FROZEN_TICKS) setFrozen(true);
  } else {
    state.sameFor = 0;
    if (state.frozen) setFrozen(false);
  }
  state.prevSig = state.lastSig;

  if (pct >= state.th) {
    state.hits++;
    state.lastSeen = Date.now();
    if (state.hits >= HITS_NEEDED && !state.acked) startAlarm();
  } else {
    state.hits = 0;
    if (Date.now() - state.lastSeen > CLEAR_MS) {
      state.acked = false;
      if (state.alarming) stopAlarm(false);
    }
  }
}

/* ---------- wiring ---------- */
initTheme();
initAlarm();
initGuide();
initBuff();
const onStart = () => paintLoop(state.video);
$('go').onclick = async () => {
  if (state.stream) return stop();
  if (await start('screen', tick)) onStart();
};
$('cam').onclick = async () => {
  if (state.stream) stop();
  if (await start('cam', tick)) onStart();
};

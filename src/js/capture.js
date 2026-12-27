// Getting frames: screen share (getDisplayMedia) or a camera such as OBS Virtual Camera.
import { $, body, setState, store } from './dom.js';
import { state } from './state.js';
import { audio, stopAlarm } from './alarm.js';
import { sayNote, setFrozen } from './guide.js';
import { resetBuff } from './buff.js';
import { INTERVAL } from './config.js';

const pvc = $('pv');
let starting = false; // a share prompt is open; ignore extra clicks
const pv = pvc.getContext('2d');

/** Latest frame: ImageBitmap via ImageCapture where supported, else the <video>. */
export async function grab() {
  if (state.imgCap) {
    try { return await state.imgCap.grabFrame(); } catch (e) { /* fall back to video */ }
  }
  return state.video && state.video.videoWidth ? state.video : null;
}

/** Ticks from a Worker so background-tab timer throttling doesn't slow checks. */
function timer(onTick) {
  try {
    const u = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${INTERVAL})`], { type: 'text/javascript' }));
    state.worker = new Worker(u);
    URL.revokeObjectURL(u);
    state.worker.onmessage = onTick;
  } catch (e) {
    const id = setInterval(onTick, INTERVAL);
    state.worker = { terminate: () => clearInterval(id) };
  }
}

/** A virtual camera that carries the game: OBS's, or one whose name says it's virtual. */
const isVirtual = (d) => /obs|virtual/i.test(d.label);
const stopAll = (s) => s && s.getTracks().forEach((t) => t.stop());
const NO_OBS = 'No OBS camera found';

/**
 * Opens OBS Virtual Camera, never a regular webcam. Returns null (after explaining)
 * when no virtual camera is available.
 */
async function openCamera() {
  const want = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
  const open = (deviceId) => navigator.mediaDevices.getUserMedia({ video: { ...want, deviceId: { exact: deviceId } }, audio: false });

  // The camera that worked last time, if it's still there.
  const saved = store('ld_cam');
  if (saved) {
    try {
      const s = await open(saved);
      if (isVirtual({ label: s.getVideoTracks()[0].label })) return s;
      stopAll(s);
    } catch (e) { /* gone or blocked: look again below */ }
  }

  // Device names are only readable after permission, so ask once with any camera.
  // (Firefox lets you pick a camera in this prompt: picking OBS here is fine too.)
  let stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false });
  const current = stream.getVideoTracks()[0];
  if (isVirtual({ label: current.label })) {
    store('ld_cam', current.getSettings().deviceId);
    return stream;
  }
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  const obs = cams.find((d) => /obs/i.test(d.label)) || cams.find(isVirtual);
  stopAll(stream); // never watch the regular webcam
  if (!obs) {
    sayNote(NO_OBS, 'I didn\'t start your webcam. In OBS, click "Start Virtual Camera", then press my camera button again. In Firefox you can also pick "OBS Virtual Camera" in the camera prompt.');
    return null;
  }
  stream = await open(obs.deviceId);
  store('ld_cam', obs.deviceId);
  return stream;
}

/** @returns {Promise<boolean>} true once watching has started */
export async function start(src, onTick) {
  if (starting || state.stream) return false;
  starting = true;
  try { return await open(src, onTick); } finally { starting = false; }
}

async function open(src, onTick) {
  audio();
  try { if (Notification.permission === 'default') Notification.requestPermission(); } catch (e) { /* ignore */ }
  try {
    state.stream = src === 'cam'
      ? await openCamera()
      : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30, max: 30 } }, audio: false });
    if (!state.stream) return false; // no OBS camera: openCamera already explained
  } catch (e) {
    if (src === 'cam') sayNote('Camera blocked', 'I couldn\'t open the OBS camera. Allow camera access in the address bar, and make sure OBS has the Virtual Camera running.');
    return false;
  }
  body.dataset.src = src || 'screen';
  const track = state.stream.getVideoTracks()[0];
  if ('ImageCapture' in window) {
    try { state.imgCap = new ImageCapture(track); } catch (e) { /* unsupported */ }
  }
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = state.stream;
  // Keep it in the page (invisible) so Firefox keeps decoding frames when the tab is in the background.
  video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
  video.play().catch(() => {});
  state.video = video;

  pv.clearRect(0, 0, pvc.width, pvc.height);
  state.prevSig = null;
  state.sameFor = 0;
  setFrozen(false);
  track.onended = stop;
  state.hits = 0;
  state.acked = false;
  timer(onTick);
  setState('watch');
  $('go').setAttribute('aria-label', 'Stop watching');
  $('go').title = 'Stop';
  return true;
}

export function stop() {
  delete body.dataset.src;
  if (state.worker) state.worker.terminate();
  state.worker = null;
  if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  state.stream = null;
  state.imgCap = null;
  if (state.video) { state.video.srcObject = null; state.video.remove(); }
  state.video = null;
  stopAlarm(false);
  setFrozen(false);
  resetBuff();
  pv.clearRect(0, 0, pvc.width, pvc.height);
  setState('idle');
  $('score').textContent = '--';
  $('fill').style.width = '0';
  $('go').setAttribute('aria-label', 'Start watching');
  $('go').title = 'Start: share the MapleStory window';
}

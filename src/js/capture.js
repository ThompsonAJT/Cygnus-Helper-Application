// Getting frames: screen share (getDisplayMedia) or a camera such as OBS Virtual Camera.
import { $, body, setState } from './dom.js';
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

async function openCamera() {
  const want = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
  let stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false });
  // Device labels are only readable after permission; switch to OBS if it isn't the one we got.
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  const obs = cams.find((d) => /obs/i.test(d.label));
  const got = stream.getVideoTracks()[0].getSettings().deviceId;
  if (obs && obs.deviceId !== got) {
    stream.getTracks().forEach((t) => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ video: { ...want, deviceId: { exact: obs.deviceId } }, audio: false });
  } else if (!obs) {
    sayNote('No OBS camera found', 'I opened your regular webcam instead. Start OBS, click "Start Virtual Camera", then press my camera button again.');
  }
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

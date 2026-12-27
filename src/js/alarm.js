// Alarm: beeps (Web Audio), flashing title, modal dialog and desktop notification.
import { $, setState } from './dom.js';
import { state } from './state.js';

let ac = null, titleT = null, notif = null;

// Beeps are scheduled on the AudioContext clock instead of setInterval:
// browsers throttle timers in background tabs (where this page usually is),
// but audio scheduled ahead of time always plays on time.
const BEEP_EVERY = 0.4; // seconds between beeps
const LOOKAHEAD = 2;    // keep this many seconds of beeps queued
let nextBeep = 0, pump = null;
const queued = new Set();

/** Creates/resumes the AudioContext. Must first run inside a user gesture. */
export function audio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
}

function beep(t) {
  const g = ac.createGain(), o = ac.createOscillator();
  o.type = 'square';
  o.frequency.setValueAtTime(880, t);
  o.frequency.setValueAtTime(1320, t + 0.15);
  g.gain.setValueAtTime($('vol').value / 100 * 0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.32);
  queued.add(o);
  o.onended = () => queued.delete(o);
}

/** A soft, friendly two-note chime for gentle alerts (e.g. a buff wore off). */
export function chime() {
  audio();
  const t = ac.currentTime, vol = $('vol').value / 100 * 0.3;
  [[659, 0], [523, 0.22]].forEach(([freq, at]) => {
    const g = ac.createGain(), o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t + at);
    g.gain.setValueAtTime(0.0001, t + at);
    g.gain.exponentialRampToValueAtTime(vol, t + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.5);
    o.connect(g).connect(ac.destination);
    o.start(t + at);
    o.stop(t + at + 0.55);
  });
}

/** Queues beeps up to LOOKAHEAD seconds ahead of the audio clock. */
function topUp() {
  if (!state.alarming) return;
  nextBeep = Math.max(nextBeep, ac.currentTime);
  while (nextBeep < ac.currentTime + LOOKAHEAD) {
    beep(nextBeep);
    nextBeep += BEEP_EVERY;
  }
}

/** Worker timers keep running in background tabs; it just asks us to top up the queue. */
function startPump() {
  try {
    const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),500)'], { type: 'text/javascript' }));
    pump = new Worker(u);
    URL.revokeObjectURL(u);
    pump.onmessage = topUp;
  } catch (e) {
    const id = setInterval(topUp, 500);
    pump = { terminate: () => clearInterval(id) };
  }
}

function silence() {
  if (pump) pump.terminate();
  pump = null;
  for (const o of queued) { try { o.stop(); } catch (e) { /* already stopped */ } }
  queued.clear();
  nextBeep = 0;
}

export function startAlarm() {
  if (state.alarming) return;
  state.alarming = true;
  audio();
  setState('alarm');
  topUp();
  startPump();
  let f = 0;
  titleT = setInterval(() => { document.title = (f ^= 1) ? '⚠ LIE DETECTOR ⚠' : 'Lie Detector Alarm'; }, 500);
  if (!$('alarm').open) $('alarm').showModal();
  try {
    if (Notification.permission === 'granted') {
      notif = new Notification('LIE DETECTOR!', { requireInteraction: true });
      notif.onclick = () => { focus(); stopAlarm(true); };
    }
  } catch (e) { /* notifications unsupported */ }
}

/** @param {boolean} user true when the player dismissed it (suppresses re-firing for this popup) */
export function stopAlarm(user) {
  if (!state.alarming) return;
  state.alarming = false;
  if (user) state.acked = true;
  silence();
  clearInterval(titleT);
  document.title = 'Lie Detector Alarm';
  if ($('alarm').open) $('alarm').close();
  try { notif && notif.close(); } catch (e) { /* ignore */ }
  setState(state.stream ? 'watch' : 'idle');
}

export function initAlarm() {
  $('ack').onclick = () => stopAlarm(true);
  $('alarm').oncancel = (e) => { e.preventDefault(); stopAlarm(true); };
  $('test').onclick = () => { audio(); startAlarm(); setTimeout(() => stopAlarm(false), 2500); };
}

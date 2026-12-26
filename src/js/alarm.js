// Alarm: beeps (Web Audio), flashing title, modal dialog and desktop notification.
import { $, setState } from './dom.js';
import { state } from './state.js';

let ac = null, beepT = null, titleT = null, notif = null;

/** Creates/resumes the AudioContext. Must first run inside a user gesture. */
export function audio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
}

function beep() {
  const t = ac.currentTime, g = ac.createGain(), o = ac.createOscillator();
  o.type = 'square';
  o.frequency.setValueAtTime(880, t);
  o.frequency.setValueAtTime(1320, t + 0.15);
  g.gain.setValueAtTime($('vol').value / 100 * 0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.32);
}

export function startAlarm() {
  if (state.alarming) return;
  state.alarming = true;
  audio();
  setState('alarm');
  beep();
  beepT = setInterval(beep, 400);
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
  clearInterval(beepT);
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

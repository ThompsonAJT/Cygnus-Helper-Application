// Guide mode: the helper character pops up from the bottom with tips.
import { $, body, store } from './dom.js';
import { state } from './state.js';

const HELP = {
  go: ['Start watching', 'This is the big one! Your browser will ask what to share. Pick your MapleStory window (or your entire screen) so I can keep an eye on it while you grind. Click again when you\'re done for the day.'],
  view: ['My little window', 'This is what I\'m looking at. I only watch the bottom-right corner, because that\'s where the Lie Detector always shows up. If your game isn\'t in here, you shared the wrong window.'],
  meter: ['The "uh oh" meter', 'This fills up when I spot the Lie Detector\'s gray box. Drag the flag to choose how full it has to get before I ring the alarm. 30% works well. Bump it up if I ever cry wolf.'],
  talk: ['How sure I am', 'Normal grinding sits around 0%, and the popup jumps way up. The little cloud shows my mood: napping when off, smiling while watching, panicking when it\'s go time.'],
  cam: ['Watch through OBS', 'If your browser keeps showing an old frame when you tab away, use this. In OBS, add a Window Capture of MapleStory (capture method: Windows 10), make it fill the canvas, then click Start Virtual Camera. Press this and I\'ll watch that feed instead.'],
  test: ['Practice run', 'Plays the alarm for a couple of seconds. Better to find out it\'s too quiet now than after you\'ve missed a Lie Detector!'],
  vol: ['Volume', 'Turn it up if you play with headphones on, or down if it keeps scaring your roommates.'],
  theme: ['Day or night', 'Pick whichever you like. Night mode dims the background, which is nicer when you play with the lights off.'],
  status: ['Status light', 'A quick way to check from across the room: green means I\'m watching, blinking red means go solve that Lie Detector!'],
  guide: ['Guide', 'Once you\'ve got the hang of things, flip this off and I\'ll stop popping in. You can always turn me back on.'],
};

const helper = $('helper'), say = $('say'), sw = $('guideSw');
let hideT = null;

function speak(title, msg) {
  say.innerHTML = '';
  const t = document.createElement('b');
  t.textContent = title;
  say.append(t, msg);
}

function showTip(el) {
  if (!body.classList.contains('help')) return;
  const h = HELP[el.dataset.help];
  if (!h) return;
  clearTimeout(hideT);
  speak(h[0], h[1]);
  // restart the pop-in animation
  helper.classList.remove('on');
  void helper.offsetWidth;
  helper.classList.add('on');
}

function hideTip() {
  clearTimeout(hideT);
  hideT = setTimeout(() => (state.frozen ? sayFrozen() : helper.classList.remove('on')), 1800);
}

/** A one-off message that hides itself after a few seconds. */
export function sayNote(title, msg) {
  speak(title, msg);
  clearTimeout(hideT);
  helper.classList.add('on');
  hideT = setTimeout(() => helper.classList.remove('on'), 7000);
}

function sayFrozen() {
  speak('Your game looks frozen', "I haven't seen anything move for a while, so I might be stuck on an old picture. If you tab away from the game a lot, try the camera button and route the game through OBS.");
  helper.classList.add('on');
}

export function setFrozen(v) {
  state.frozen = v;
  $('view').classList.toggle('stale', v);
  if (v) sayFrozen();
  else if (!body.classList.contains('help')) helper.classList.remove('on');
}

function guideOn(v) {
  body.classList.toggle('help', v);
  sw.checked = v;
  store('ld_guide', v ? '1' : '0');
  if (!v) hideTip();
}

export function initGuide() {
  guideOn(store('ld_guide') !== '0');
  sw.onchange = () => guideOn(sw.checked);
  document.querySelectorAll('[data-help]').forEach((el) => {
    el.addEventListener('pointerenter', () => showTip(el));
    el.addEventListener('pointerleave', hideTip);
    el.addEventListener('focusin', () => showTip(el));
    el.addEventListener('focusout', hideTip);
  });
}

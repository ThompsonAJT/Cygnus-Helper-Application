// Guide mode: the helper character pops up from the bottom with tips.
import { $, body, store } from './dom.js';
import { state } from './state.js';

const HELP = {
  go: ['Start watching', 'This is the big one! Your browser will ask what to share. Pick your MapleStory window (or your entire screen) so I can keep an eye on it while you grind. Click again when you\'re done for the day.'],
  view: ['My little window', 'This is what I\'m looking at: the bottom-right of your screen, where the Lie Detector shows up. When I spot something popup-shaped I outline it: dashed if I\'m unsure, solid orange when I\'m sure. If your game isn\'t in here, you shared the wrong window.'],
  meter: ['The "uh oh" meter', 'This fills up as the corner starts to look like the Lie Detector popup. Drag the flag to choose how full it has to get before I ring the alarm. 50% works well. Bump it up if I ever cry wolf.'],
  talk: ['Lie Detector check', 'Normal grinding and open menus stay low, and the real popup jumps to 80% or more. The little cloud shows my mood: napping when off, smiling while watching, panicking when it\'s go time.'],
  cam: ['Watch through OBS', 'If your browser keeps showing an old frame when you tab away, use this. In OBS, add a Window Capture of MapleStory (capture method: Windows 10), make it fill the canvas, then click Start Virtual Camera. Press this and I\'ll watch that feed instead.'],
  buff: ['Buff watcher', 'Teach me a buff to keep an eye on, like a potion that saves you from one fatal hit. Start watching, press this, then click the buff\'s icon in my window. If it disappears for a few seconds, usually because you died, I\'ll give you a soft chime so you can use it again. Hold this button to make me forget the buff.'],
  ldOn: ['Lie Detector on/off', 'Switch this off when you don\'t need Lie Detector alerts, and I\'ll stay quiet about popups. I remember the setting next time.'],
  buffOn: ['Buff watch on/off', 'Switch this off when you\'re not using the potion, and I\'ll stop checking it. I\'ll still remember the buff you taught me, so you can switch it back on any time without teaching me again.'],
  test: ['Practice run', 'Plays the alarm for a couple of seconds. Better to find out it\'s too quiet now than after you\'ve missed a Lie Detector!'],
  vol: ['Volume', 'Turn it up if you play with headphones on, or down if it keeps scaring your roommates.'],
  theme: ['Day or night', 'Pick whichever you like. Night mode dims the background, which is nicer when you play with the lights off.'],
  status: ['Maple Monitor', 'I keep an eye on your game and give you a heads-up when something needs you: a Lie Detector check, or a buff that wore off. I only look at the screen you share. I never click, type or touch the game; you do all the playing. The light is green while I\'m watching and blinks red when something needs you.'],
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

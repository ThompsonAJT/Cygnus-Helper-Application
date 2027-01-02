# Maple Monitor

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

A small browser tool that keeps an eye on your MapleStory (GMS) screen and gives you a heads-up when something needs you: an alarm when the **Lie Detector** check pops up, and a gentle chime when a buff you care about wears off. Handy when you're in the zone and stop watching the corners of the screen.

**It is not a bot.** It only *looks* at the screen you choose to share and alerts *you*; you still do all the playing, including solving the Lie Detector yourself. It never touches the game client, never clicks or types, and never sends your screen anywhere — everything runs locally in your browser, and it works offline.

## Use it

1. Download **`maple-monitor.html`** from the [latest release](../../releases/latest) and open it in Chrome, Edge or Firefox. It's a single self-contained file, so you can send it to friends.
2. Press the big ▶ button and share your MapleStory window (or your entire screen).
3. Leave the tab open and go grind. When the popup shows up you'll get a beep, a desktop notification and a flashing tab.

Flip on **Guide** (top right) and hover over anything for a quick explanation.

### Buff watcher (gentle)

Want to know when a buff wears off, like a potion that saves you from one fatal hit? Teach the app the buff once and it will give you a soft chime when that icon disappears from your buff bar (usually because you died), so you can use it again.

1. Start watching, with the buff active in the game.
2. Press the 🧪 button. The live view switches to your buff bar (top-right of the screen), and a dashed square follows your cursor to show what it will remember.
3. Click the buff's icon, or drag a box around it to choose the area yourself. Press the button again to cancel.

The button turns green while the buff is there and orange once it has been gone for 3 seconds. You'll hear one soft two-note chime and a desktop notification (no alarm dialog), and another chime every minute until the buff is back. Hold the button for a second to make it forget the buff. The learned icon is remembered between sessions.

It looks for the icon anywhere in the buff bar, so it doesn't matter when icons shuffle around as other buffs come and go. It only remembers the top strip of the icon, because many buffs draw a countdown number across their middle that changes every second.

### Turning watchers on and off

Each watcher has its own switch in the status bubble next to the play button: one for the **Lie Detector** and one for the **buff**. Switch the buff watcher off when you're not using the potion; it keeps the buff you taught it, so switching it back on needs no re-teaching. Both switches remember their setting.

### Tabbing away from a fullscreen game?

Some browsers (notably Firefox on Windows) can't get fresh frames from a single covered or fullscreen game window. If the preview freezes, the app will warn you. The reliable fix is to route the game through OBS:

1. In OBS, add **Window Capture** → MapleStory, capture method **Windows 10 (1903 and up)**, and *Fit to screen*.
2. Click **Start Virtual Camera**.
3. In the app, press the 🎥 camera button instead of ▶.

## Project layout

```
src/
  index.html          markup
  css/styles.css      all styling (light + dark themes)
  js/
    main.js           entry: preview, threshold meter, detection loop
    capture.js        screen share / OBS camera input
    detect.js         popup scoring (pure, testable)
    alarm.js          beeps, notification, alarm dialog
    buff.js           buff watcher: teaching, checking, gentle chime
    buffmatch.js      buff icon matching (pure, testable)
    guide.js          helper pop-up tips
    theme.js          light/dark toggle
    config.js         detection tunables
  assets/             artwork (used with permission, see assets/CREDITS.md) and the Fredoka font
custom/               your own art, git-ignored (see custom/README.md)
scripts/build.mjs     bundles everything into one HTML file
```

## Build

Requires Node 18+.

```sh
npm install
npm run build   # -> dist/maple-monitor.html
npm run dev     # rebuild on every change
```

### Tests

```sh
npm test          # unit tests for the popup scoring (Node's built-in test runner)
npm run test:e2e  # builds, then drives the real page in Chromium with a fake screen share
```

The end-to-end tests feed the page a synthetic "game" and check that it stays quiet during normal play, alarms when a popup-like panel appears, warns about a frozen feed, remembers the threshold, and that the buff watcher learns an icon, chimes softly when it disappears, ignores a reshuffled buff bar and forgets on a long press. CI runs both on every pull request.

### Releasing

Push a version tag and GitHub Actions builds the file and attaches it to a release:

```sh
git tag v1.0.0 && git push origin v1.0.0
```

Want a different background or guide character in your own build? Drop `background.*` / `guide.*` into `custom/` and rebuild; those override the defaults. That folder is git-ignored, so your own art stays on your machine.

## How it detects the popup

The Lie Detector window has a fixed layout: a light panel across the top (≈ RGB 239), a slightly darker grey panel below it (≈ RGB 205), and a row of sepia picture tiles. Twice a second the app downsamples the bottom-right of the screen and slides that layout over it at many positions and sizes (the popup moves and scales with the game's resolution and UI scale), scoring each candidate box:

| Band | Looks for | Weight |
| ---- | --------- | ------ |
| top (8–32% down the box) | flat light grey | 35% |
| middle (40–62%) | flat mid grey | 35% |
| tile row (70–90%) | warm sepia/gold | 30% |

Each band is checked column by column and only earns credit once most columns match, and a box with no tile row is halved. That is what separates the popup from other grey windows: menus such as the equipment window are nearly the same grey, but they don't fill both bands edge to edge or have the tile row. Summed-area tables make each candidate box O(1) per column, so the whole search takes a few milliseconds.

On test screenshots the real popup scored 100% wherever it was placed (shifted, scaled 0.6–1.5×, or partly covered by a pet), an open equipment window at most 39%, and normal gameplay 0%. The default trigger is 50%, and it must hold for two checks in a row. The live view outlines the best match: dashed when unsure, solid orange when it's over the trigger.

## License

MIT — see [LICENSE](LICENSE). The **code** is MIT licensed. The **artwork** (the Ellinia background and the Cygnus guide) is not: it's used with permission and credited in [`src/assets/CREDITS.md`](src/assets/CREDITS.md), so please don't reuse it elsewhere. MapleStory and Cygnus are © NEXON; this project is not affiliated with or endorsed by NEXON. The Fredoka font is included under the SIL Open Font License (see `src/assets/fonts/OFL.txt`).

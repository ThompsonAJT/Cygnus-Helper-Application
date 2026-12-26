# Cygnus Helper — Lie Detector Alarm

A tiny browser tool that watches your MapleStory (GMS) screen and sounds an alarm when the **Lie Detector** bot-check popup appears, so you don't miss it when you're in the zone.

It only *looks* at pixels you choose to share. It never touches the game client, never clicks or types, and never sends your screen anywhere — everything runs locally in your browser.

## Use it

1. Build it (see below) and open `dist/lie-detector-alarm.html` in Chrome, Edge or Firefox. It's a single self-contained file, so you can send it to friends.
2. Press the big ▶ button and share your MapleStory window (or your entire screen).
3. Leave the tab open and go grind. When the popup shows up you'll get a beep, a desktop notification and a flashing tab.

Flip on **Guide** (top right) and hover over anything for a quick explanation.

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
    guide.js          helper pop-up tips
    theme.js          light/dark toggle
    config.js         detection tunables
  assets/             default art (original, MIT)
custom/               your own art, git-ignored (see custom/README.md)
scripts/build.mjs     bundles everything into one HTML file
```

## Build

Requires Node 18+.

```sh
npm install
npm run build   # -> dist/lie-detector-alarm.html
npm run dev     # rebuild on every change
```

Want your own background or guide character? Drop `background.*` / `guide.*` into `custom/` and rebuild. That folder is git-ignored, so personal or copyrighted art never ends up in the repo.

## How it detects the popup

The Lie Detector window always appears in the bottom-right corner as a large, flat, light-grey panel — something normal gameplay almost never produces. Twice a second the app samples that corner and measures what fraction of pixels are light grey with almost no colour. Real popups scored 50–74% on test screenshots; normal gameplay stayed under 7%. The default trigger is 30%, and it must hold for two checks in a row so a single bright skill effect can't set it off.

## License

MIT — see [LICENSE](LICENSE). MapleStory is a trademark of NEXON; this project is not affiliated with or endorsed by NEXON. The background and guide art in this repo are original.

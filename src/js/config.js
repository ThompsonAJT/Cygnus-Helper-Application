// Tunables for detection. Region values are fractions of the captured frame.

/**
 * Area searched for the Lie Detector popup, as fractions of the captured frame.
 * The popup sits bottom-right, but its exact spot and size depend on the game's
 * resolution and UI scale, so we search a generous chunk of the screen.
 */
export const SEARCH = { x0: 0.35, y0: 0.2, x1: 1, y1: 1 };

/** The search area is downscaled to this width before analysis. */
export const SAMPLE_W = 240;

/** Milliseconds between detection checks. */
export const INTERVAL = 500;

/** Consecutive checks above threshold before the alarm fires. */
export const HITS_NEEDED = 2;

/** The alarm auto-stops once the popup has been gone this long (ms). */
export const CLEAR_MS = 4000;

/** Checks with an identical picture before we call the feed frozen. */
export const FROZEN_TICKS = 24;

/** Allowed range for the threshold flag (percent). */
export const TH_MIN = 10;
export const TH_MAX = 80;

/* ---------- buff watcher ---------- */

/** Where buff icons live: the top-right strip of the screen (fractions of the frame). */
export const BUFF_REGION = { x0: 0.55, y0: 0, x1: 1, y1: 0.2 };

/** The frame is scaled to this width before matching, so icons are ~22 px. */
export const BUFF_FRAME_W = 1040;

/** A buff icon's size as a fraction of the frame width. */
export const BUFF_ICON = 0.021;

/** Match score (0–1) needed to recognise the buff (when learning it, or when it comes back). */
export const BUFF_MATCH = 0.8;

/**
 * Once recognised, the buff stays "present" down to this score. Skill effects and damage
 * numbers often fly over the buff bar and dent the score; other icons score ≤ ~0.6.
 */
export const BUFF_KEEP = 0.7;

/** How long the buff must be missing before we chime (ms). Long enough to ride out busy mobbing. */
export const BUFF_GONE_MS = 6000;

/** While it stays missing, chime again this often (ms). */
export const BUFF_REMIND_MS = 60000;

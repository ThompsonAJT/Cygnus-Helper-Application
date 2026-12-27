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

// Tunables for detection. Region values are fractions of the captured frame.

/** Where the Lie Detector popup appears (bottom-right of the game window). */
export const REGION = { x0: 0.665, y0: 0.49, x1: 0.98, y1: 0.96 };

/** The region is downscaled to this width before analysis. */
export const SAMPLE_W = 160;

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

export const HISTORY = 150;

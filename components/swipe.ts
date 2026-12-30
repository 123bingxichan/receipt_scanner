/** The arithmetic of swiping a card aside, kept apart from the pointer events so it can be tested. */

/** How far an open card sits to the left: the delete button plus the gap beside it. */
export const REVEAL = 92;

/** Travel before a touch counts as a swipe or a scroll, so a tap can wobble. */
const SLOP = 8;

/** Speed (px per ms) at which a flick decides, however short it was. Easy to reach: opening a card changes nothing. */
const FLICK = 0.2;

/** Whether a touch is moving sideways or scrolling the page; null while it's too early to tell. */
export function swipeAxis(dx: number, dy: number): "x" | "y" | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return null;
  // Lean towards scrolling: a thumb moving down the list always drifts sideways a little.
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
}

/** Where the card goes for a finger at `x`: along with it up to the button, then with more and more resistance. */
export function dragOffset(x: number): number {
  if (x >= 0) return 0;
  return x >= -REVEAL ? x : -REVEAL - Math.min(40, (-REVEAL - x) * 0.25);
}

/** Whether the card should rest open once let go at `x`, moving at `velocity` px per ms (negative is left). */
export function restsOpen(x: number, velocity: number): boolean {
  if (velocity <= -FLICK) return true;
  if (velocity >= FLICK) return false;
  return x < -REVEAL / 2;
}

export interface Sample {
  x: number;
  /** Milliseconds. */
  t: number;
}

/** Speed as the finger lifts, over its last 100 ms: one event alone is noisy, and a finger that paused has stopped. */
export function dragSpeed(samples: Sample[], end: Sample): number {
  const start = samples.find((s) => end.t - s.t <= 100);
  return start && end.t > start.t ? (end.x - start.x) / (end.t - start.t) : 0;
}

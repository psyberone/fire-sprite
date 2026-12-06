/**
 * The sprite's height above the plain: where it floats, how low it dips and how high it rises.
 * The three heights are settings. This module turns them and the two keys into a height, smoothly.
 */

/** One foot in world units. World units are roughly metres. */
export const FEET = 0.3048;

/** The lowest any height may be set, so the sprite never sinks into the plain. */
export const HEIGHT_FLOOR = 0.05;

/** How quickly the sprite moves toward its target height, per second. */
export const HEIGHT_RATE = 4;

/** The three heights, in world units. */
export interface Heights {
  /** Where the dip key takes the sprite. */
  low: number;
  /** Where the sprite floats with no key held. */
  float: number;
  /** Where the rise key takes the sprite. */
  high: number;
}

/** Dip to 1 ft, float at 3 ft, rise to 5 ft. Lower than about 1 ft starts to feel like racing, or like miniatures. */
export const HEIGHTS: Readonly<Heights> = { low: 1 * FEET, float: 3 * FEET, high: 5 * FEET };

function usable(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return value < HEIGHT_FLOOR ? HEIGHT_FLOOR : value;
}

/**
 * Makes any three numbers safe to use. A height that is not a finite number becomes the default for that
 * height. Every height stays above the plain. The dip height is never above the float height, and the rise
 * height is never below it, so the two keys always mean what they say. Returns a new object.
 */
export function resolveHeights(h: Heights): Heights {
  const float = usable(h.float, HEIGHTS.float);
  const low = usable(h.low, HEIGHTS.low);
  const high = usable(h.high, HEIGHTS.high);
  return { low: low > float ? float : low, float, high: high < float ? float : high };
}

/** The height the sprite is heading for. Rise wins when both keys are held. */
export function targetHeight(up: boolean, down: boolean, h: Heights = HEIGHTS): number {
  const r = resolveHeights(h);
  return up ? r.high : down ? r.low : r.float;
}

/**
 * Advances the height by dt seconds and returns the new height. The approach is exponential, so the result
 * is the same at any step size and never passes the target. A step that is zero, negative or not a number
 * leaves the height alone. A height that is not a finite number is replaced by the target.
 */
export function stepHeight(y: number, up: boolean, down: boolean, dt: number, h: Heights = HEIGHTS): number {
  const target = targetHeight(up, down, h);
  if (!Number.isFinite(y)) return target;
  if (!(dt > 0)) return y;
  return y + (target - y) * (1 - Math.exp(-HEIGHT_RATE * dt));
}

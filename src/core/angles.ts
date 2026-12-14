export const TAU = Math.PI * 2;

/** Signed smallest difference a - b, in the range -PI..PI. */
export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/** Wraps any angle into 0..TAU. */
export function wrapAngle(a: number): number {
  return ((a % TAU) + TAU) % TAU;
}

export const broken: number = "not a number";

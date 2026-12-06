import { describe, expect, it } from 'vitest';
import {
  FEET, HEIGHTS, HEIGHT_FLOOR, HEIGHT_RATE, resolveHeights, stepHeight, targetHeight,
} from '../src/core/index.ts';

/** The heights the page used before they became settings. */
const OLD = { low: 0.5, float: 1.25, high: 2.5 };

describe('default heights', () => {
  it('dip to 1 ft, float at 3 ft, rise to 5 ft', () => {
    expect(HEIGHTS.low).toBeCloseTo(1 * FEET, 12);
    expect(HEIGHTS.float).toBeCloseTo(3 * FEET, 12);
    expect(HEIGHTS.high).toBeCloseTo(5 * FEET, 12);
  });
});

describe('targetHeight', () => {
  it('floats when no key is held', () => {
    expect(targetHeight(false, false, OLD)).toBe(1.25);
  });
  it('rises while the rise key is held', () => {
    expect(targetHeight(true, false, OLD)).toBe(2.5);
  });
  it('dips while the dip key is held', () => {
    expect(targetHeight(false, true, OLD)).toBe(0.5);
  });
  it('rises when both keys are held, as the page always has', () => {
    expect(targetHeight(true, true, OLD)).toBe(2.5);
  });
});

describe('stepHeight', () => {
  it('matches the formula the page used, to the last bit', () => {
    const dt = 1 / 60;
    expect(stepHeight(1.25, true, false, dt, OLD)).toBe(1.25 + (2.5 - 1.25) * (1 - Math.exp(-4 * dt)));
    expect(stepHeight(1.25, false, true, dt, OLD)).toBe(1.25 + (0.5 - 1.25) * (1 - Math.exp(-4 * dt)));
  });

  it('closes 1 - 1/e of the gap in one time constant', () => {
    const y = stepHeight(1.25, true, false, 1 / HEIGHT_RATE, OLD);
    expect((y - 1.25) / (2.5 - 1.25)).toBeCloseTo(1 - 1 / Math.E, 12);
  });

  it('approaches the target without ever passing it', () => {
    let y = 1.25;
    for (let i = 0; i < 600; i++) {
      const next = stepHeight(y, true, false, 1 / 60, OLD);
      expect(next).toBeGreaterThanOrEqual(y);
      expect(next).toBeLessThanOrEqual(2.5);
      y = next;
    }
    expect(y).toBeCloseTo(2.5, 6);
  });

  it('gives the same height at 60 and at 120 steps a second', () => {
    let a = 1.25, b = 1.25;
    for (let i = 0; i < 60; i++) a = stepHeight(a, false, true, 1 / 60, OLD);
    for (let i = 0; i < 120; i++) b = stepHeight(b, false, true, 1 / 120, OLD);
    expect(a).toBeCloseTo(b, 12);
  });

  it('lands on the target after a very long step, not beyond it', () => {
    expect(stepHeight(1.25, true, false, 1000, OLD)).toBe(2.5);
  });

  it('returns to the float height when the key is let go', () => {
    let y = 2.5;
    for (let i = 0; i < 600; i++) y = stepHeight(y, false, false, 1 / 60, OLD);
    expect(y).toBeCloseTo(1.25, 6);
  });

  it('uses the default heights when none are given', () => {
    expect(stepHeight(HEIGHTS.float, false, false, 1 / 60)).toBeCloseTo(HEIGHTS.float, 12);
  });
});

describe('stepHeight with a bad time step', () => {
  it('does not move on a zero step', () => {
    expect(stepHeight(1.25, true, false, 0, OLD)).toBe(1.25);
  });
  it('does not move on a negative step', () => {
    expect(stepHeight(1.25, true, false, -0.5, OLD)).toBe(1.25);
  });
  it('does not move on a step that is not a number', () => {
    expect(stepHeight(1.25, true, false, NaN, OLD)).toBe(1.25);
  });
  it('recovers to the target when the current height is not a number', () => {
    expect(stepHeight(NaN, false, false, 1 / 60, OLD)).toBe(1.25);
  });
});

describe('heights set to nonsense', () => {
  it('never rises on the dip key when the dip height is above the float height', () => {
    const h = { low: 3, float: 1, high: 4 };
    expect(targetHeight(false, true, h)).toBe(1);
  });
  it('never sinks on the rise key when the rise height is below the float height', () => {
    const h = { low: 0.2, float: 2, high: 1 };
    expect(targetHeight(true, false, h)).toBe(2);
  });
  it('keeps every height above the plain', () => {
    const r = resolveHeights({ low: -3, float: 0, high: 0.01 });
    expect(r.low).toBe(HEIGHT_FLOOR);
    expect(r.float).toBe(HEIGHT_FLOOR);
    expect(r.high).toBe(HEIGHT_FLOOR);
  });
  it('falls back to the default for a height that is not a finite number', () => {
    const r = resolveHeights({ low: NaN, float: Infinity, high: -Infinity });
    expect(r).toEqual({ low: HEIGHTS.low, float: HEIGHTS.float, high: HEIGHTS.high });
  });
  it('leaves sensible heights exactly as given', () => {
    expect(resolveHeights(OLD)).toEqual(OLD);
  });
  it('does not change the object it was given', () => {
    const h = { low: 9, float: 1, high: -1 };
    resolveHeights(h);
    expect(h).toEqual({ low: 9, float: 1, high: -1 });
  });
});

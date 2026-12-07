import { describe, expect, it } from 'vitest';
import { MOVE, createMoveState, stepMovement } from '../src/core/index.ts';
import type { ControlMode, MoveConfig, MoveState } from '../src/core/index.ts';

/**
 * Found by clicking fast on the sky: every stop gives the sprite a short forward lunge (that is the Catch),
 * and setting off again before the lunge was over kept the extra speed. Tapping about four times a second or
 * faster compounded it without limit. The sprite left at millions of units a second.
 */

const speed = (s: MoveState) => Math.hypot(s.vel.x, s.vel.z);
const MODES: ControlMode[] = ['lead', 'steer', 'sidestep'];
const LIMIT = MOVE.speedCap * MOVE.maxSpeed;
const UNCAPPED: MoveConfig = { ...MOVE, speedCap: Infinity };

/** Press for `on` frames, let go for `off` frames, over and over. Returns the fastest speed seen. */
function tap(s: MoveState, mode: ControlMode, on: number, off: number, seconds: number, fps = 60, cfg: MoveConfig = MOVE): number {
  let peak = 0;
  for (let i = 0; i < seconds * fps; i++) {
    stepMovement(s, { side: 0, fwd: i % (on + off) < on ? 1 : 0 }, mode, 1 / fps, cfg);
    peak = Math.max(peak, speed(s));
  }
  return peak;
}

describe('the speed limit', () => {
  it('is 1.6 times the speed scale, a little above anything ordinary play reaches', () => {
    expect(MOVE.speedCap).toBe(1.6);
    expect(LIMIT).toBeCloseTo(14.4, 9);
  });

  it('shows the fault it is there for: without it, fast tapping runs away', () => {
    expect(tap(createMoveState(), 'lead', 3, 3, 10, 60, UNCAPPED)).toBeGreaterThan(1e6);
  });

  it('holds however fast and however long you tap, in every control scheme', () => {
    for (const mode of MODES) {
      for (const [on, off] of [[1, 1], [2, 2], [3, 3], [3, 6], [4, 4], [6, 6], [8, 8], [12, 12]] as const) {
        const s = createMoveState();
        const peak = tap(s, mode, on, off, 30);
        expect(peak).toBeLessThanOrEqual(LIMIT + 1e-9);
        expect(Number.isFinite(s.pos.x) && Number.isFinite(s.pos.z)).toBe(true);
        expect(Math.hypot(s.pos.x, s.pos.z)).toBeLessThanOrEqual(LIMIT * 30 + 1e-6);
      }
    }
  });

  it('holds at other frame rates too', () => {
    for (const fps of [30, 120, 240]) {
      const frames = Math.max(1, Math.round(fps / 20));
      expect(tap(createMoveState(), 'lead', frames, frames, 20, fps)).toBeLessThanOrEqual(LIMIT + 1e-9);
    }
  });

  it('holds when tapping sideways and diagonally', () => {
    const s = createMoveState();
    let peak = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const on = i % 6 < 3;
      stepMovement(s, { side: on ? (i % 12 < 6 ? 1 : -1) : 0, fwd: on ? 1 : 0 }, 'sidestep', 1 / 60);
      peak = Math.max(peak, speed(s));
    }
    expect(peak).toBeLessThanOrEqual(LIMIT + 1e-9);
  });
});

describe('ordinary play is untouched by the limit', () => {
  /** Cruise and stop, a short hop, stop and go again, a diagonal: the same script with and without the limit. */
  function play(mode: ControlMode, fps: number, cfg: MoveConfig): { s: MoveState; peak: number } {
    const s = createMoveState();
    let peak = 0;
    const run = (seconds: number, side: number, fwd: number) => {
      for (let i = 0; i < Math.round(seconds * fps); i++) {
        stepMovement(s, { side, fwd }, mode, 1 / fps, cfg);
        peak = Math.max(peak, speed(s));
      }
    };
    run(10, 0, 1); run(10, 0, 0); run(0.33, 0, 1); run(10, 0, 0); run(1, 0, 1); run(0.5, 0, 0); run(5, 1, 1); run(10, 0, 0);
    return { s, peak };
  }

  it('gives exactly the same flight with the limit and without it', () => {
    for (const mode of MODES) {
      for (const fps of [30, 60, 120]) {
        const capped = play(mode, fps, MOVE);
        const free = play(mode, fps, UNCAPPED);
        expect(capped.s).toEqual(free.s);
        expect(capped.peak).toBeLessThan(LIMIT);
      }
    }
  });

  it('still lets a stop lunge past cruising speed: that is the Catch', () => {
    const s = createMoveState();
    for (let i = 0; i < 600; i++) stepMovement(s, { side: 0, fwd: 1 }, 'lead', 1 / 60);
    const cruise = speed(s);
    let peak = cruise;
    for (let i = 0; i < 120; i++) {
      stepMovement(s, { side: 0, fwd: 0 }, 'lead', 1 / 60);
      peak = Math.max(peak, speed(s));
    }
    expect(peak).toBeGreaterThan(cruise * 1.2);
  });
});

describe('a limit set to nonsense', () => {
  it('means no limit when it is zero, negative or not a number, and never breaks the numbers', () => {
    for (const speedCap of [0, -1, NaN]) {
      const s = createMoveState();
      for (let i = 0; i < 600; i++) stepMovement(s, { side: 0, fwd: 1 }, 'lead', 1 / 60, { ...MOVE, speedCap });
      expect(speed(s)).toBeCloseTo(10.539, 2);
      expect(Number.isFinite(s.pos.z)).toBe(true);
    }
  });

  it('can be set lower, and then it holds the sprite to that', () => {
    const s = createMoveState();
    for (let i = 0; i < 600; i++) stepMovement(s, { side: 0, fwd: 1 }, 'lead', 1 / 60, { ...MOVE, speedCap: 0.5 });
    expect(speed(s)).toBeCloseTo(4.5, 9);
  });
});

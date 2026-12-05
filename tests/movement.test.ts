import { describe, expect, it } from 'vitest';
import { MOVE, createMoveState, stepMovement } from '../src/core/index.ts';
import type { ControlMode, MoveInput, MoveState } from '../src/core/index.ts';

const DT = 1 / 120;
const NONE: MoveInput = { side: 0, fwd: 0 };
const FORWARD: MoveInput = { side: 0, fwd: 1 };

function run(s: MoveState, input: MoveInput, seconds: number, mode: ControlMode = 'sidestep', dt = DT) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) stepMovement(s, input, mode, dt);
}
const speed = (s: MoveState) => Math.hypot(s.vel.x, s.vel.z);

/** Push forward to top speed, let go, and record how far past the rest point each swing goes. */
function releaseAtSpeed(mode: ControlMode = 'sidestep', dt = DT) {
  const s = createMoveState();
  run(s, FORWARD, 6, mode, dt);
  const from = { x: s.pos.x, z: s.pos.z };
  const vel = { x: s.vel.x, z: s.vel.z };
  const dir = { x: vel.x / speed(s), z: vel.z / speed(s) };
  stepMovement(s, NONE, mode, dt);
  const rest = { x: s.rest.x, z: s.rest.z };
  const lead = Math.hypot(rest.x - from.x, rest.z - from.z);
  const swings: number[] = [];
  let last = -lead;
  let rising = true;
  let settledAt: number | null = null;
  for (let t = dt; t < 8; t += dt) {
    stepMovement(s, NONE, mode, dt);
    const past = (s.pos.x - rest.x) * dir.x + (s.pos.z - rest.z) * dir.z;
    if (rising && past < last) {
      swings.push(last);
      rising = false;
    } else if (!rising && past > last) {
      swings.push(last);
      rising = true;
    }
    last = past;
    const still = speed(s) < 0.05 && Math.hypot(s.pos.x - rest.x, s.pos.z - rest.z) < 0.05;
    if (still && settledAt === null) settledAt = t;
    if (!still) settledAt = null;
  }
  return { s, from, vel, rest, lead, swings, settledAt };
}

describe('drift while steering', () => {
  it('approaches a top speed of thrust over drag', () => {
    const s = createMoveState();
    run(s, FORWARD, 6);
    const theory = (MOVE.thrust * MOVE.maxSpeed) / MOVE.drag;
    expect(speed(s)).toBeGreaterThan(theory * 0.98);
    expect(speed(s)).toBeLessThan(theory * 1.005);
  });

  it('moves relative to the camera: forward is south, right is west, at the starting yaw', () => {
    const south = createMoveState();
    run(south, FORWARD, 1);
    expect(south.pos.z).toBeGreaterThan(1);
    expect(south.pos.x).toBeCloseTo(0, 10);

    const west = createMoveState();
    run(west, { side: 1, fwd: 0 }, 1);
    expect(west.pos.x).toBeGreaterThan(1);
    expect(west.pos.z).toBeCloseTo(0, 10);
  });

  it('is no faster on a diagonal', () => {
    const straight = createMoveState();
    const diagonal = createMoveState();
    run(straight, FORWARD, 3);
    run(diagonal, { side: 1, fwd: 1 }, 3);
    expect(speed(diagonal)).toBeCloseTo(speed(straight), 9);
  });
});

describe('Catch: letting go', () => {
  it('aims for a rest point 0.22 seconds of travel ahead', () => {
    const { from, vel, rest } = releaseAtSpeed();
    expect(rest.x).toBeCloseTo(from.x + vel.x * 0.22, 9);
    expect(rest.z).toBeCloseTo(from.z + vel.z * 0.22, 9);
  });

  it('overshoots the rest point by a little over half the lead distance', () => {
    const { lead, swings } = releaseAtSpeed();
    const first = swings[0]! / lead;
    expect(first).toBeGreaterThan(0.5);
    expect(first).toBeLessThan(0.62);
  });

  it('then swings back and forth, each swing under half the size of the last', () => {
    const { swings } = releaseAtSpeed();
    expect(swings.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < 4; i++) {
      expect(Math.sign(swings[i]!)).toBe(-Math.sign(swings[i - 1]!));
      expect(Math.abs(swings[i]!)).toBeLessThan(Math.abs(swings[i - 1]!) * 0.5);
      expect(Math.abs(swings[i]!)).toBeGreaterThan(Math.abs(swings[i - 1]!) * 0.35);
    }
  });

  it('comes to rest on the rest point within four seconds and stays there', () => {
    const { s, rest, settledAt } = releaseAtSpeed();
    expect(settledAt).not.toBeNull();
    expect(settledAt!).toBeLessThan(4);
    expect(Math.hypot(s.pos.x - rest.x, s.pos.z - rest.z)).toBeLessThan(1e-4);
    expect(speed(s)).toBeLessThan(1e-4);
  });

  it('behaves the same in every direction', () => {
    const south = releaseAtSpeed();
    const s = createMoveState();
    run(s, { side: 1, fwd: 0 }, 6);
    const from = { x: s.pos.x, z: s.pos.z };
    run(s, NONE, 8);
    expect(Math.hypot(s.pos.x - from.x, s.pos.z - from.z)).toBeCloseTo(south.lead, 4);
  });

  it('is cancelled the moment you steer again', () => {
    const s = createMoveState();
    run(s, FORWARD, 3);
    run(s, NONE, 0.2);
    expect(s.settling).toBe(true);
    stepMovement(s, { side: 1, fwd: 0 }, 'sidestep', DT);
    expect(s.settling).toBe(false);
  });

  it('does not trigger from a touch too light to build speed', () => {
    const s = createMoveState();
    stepMovement(s, FORWARD, 'sidestep', DT);
    expect(speed(s)).toBeLessThan(MOVE.catchMinSpeed * MOVE.maxSpeed);
    stepMovement(s, NONE, 'sidestep', DT);
    expect(s.settling).toBe(false);
  });

  it('happens once per push: a finished catch does not restart by itself', () => {
    const { s } = releaseAtSpeed();
    expect(s.settling).toBe(true);
    expect(s.hadInput).toBe(false);
  });
});

describe('time step', () => {
  function scripted(dt: number) {
    const s = createMoveState();
    run(s, FORWARD, 2, 'sidestep', dt);
    run(s, { side: 1, fwd: 1 }, 1.5, 'sidestep', dt);
    run(s, NONE, 3, 'sidestep', dt);
    return s;
  }

  it('gives nearly the same journey at 60 and 120 steps a second', () => {
    const a = scripted(1 / 60);
    const b = scripted(1 / 120);
    const travelled = Math.hypot(b.pos.x, b.pos.z);
    expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeLessThan(travelled * 0.02);
  });

  it('is deterministic: the same inputs give exactly the same state', () => {
    expect(scripted(DT)).toEqual(scripted(DT));
  });

  it('replays a recorded session to a known end state', () => {
    const s = scripted(DT);
    expect({ x: +s.pos.x.toFixed(3), z: +s.pos.z.toFixed(3), settling: s.settling }).toEqual(GOLDEN);
  });
});

describe('Steer', () => {
  it('turns the heading with left and right, and thrusts along it', () => {
    const s = createMoveState();
    run(s, { side: 1, fwd: 0 }, 1, 'steer');
    expect(s.heading).toBeCloseTo(MOVE.turnRate, 6);
    expect(speed(s)).toBe(0);
  });

  it('carves: while turning, travel stays close to the heading', () => {
    const s = createMoveState();
    run(s, FORWARD, 2, 'steer');
    run(s, { side: 1, fwd: 1 }, 2, 'steer');
    const travel = Math.atan2(s.vel.x, s.vel.z);
    const behind = Math.atan2(Math.sin(s.heading - travel), Math.cos(s.heading - travel));
    expect(behind).toBeGreaterThan(0);
    expect(behind).toBeLessThan(0.9);
  });

  it('brings the camera round behind the heading', () => {
    const s = createMoveState();
    run(s, { side: 1, fwd: 0 }, 1, 'steer');
    run(s, NONE, 3, 'steer');
    expect(s.camYaw).toBeCloseTo(s.heading, 3);
  });

  it('reverses at half thrust', () => {
    const forward = createMoveState();
    const back = createMoveState();
    stepMovement(forward, FORWARD, 'steer', DT);
    stepMovement(back, { side: 0, fwd: -1 }, 'steer', DT);
    expect(speed(back)).toBeCloseTo(speed(forward) * MOVE.reverseThrust, 9);
  });
});

describe('camera', () => {
  it('holds its direction in Sidestep', () => {
    const s = createMoveState();
    run(s, { side: 1, fwd: 0 }, 4, 'sidestep');
    expect(s.camYaw).toBe(0);
  });

  it('stays put in Lead while you travel straight ahead', () => {
    const s = createMoveState();
    run(s, FORWARD, 4, 'lead');
    expect(s.camYaw).toBeCloseTo(0, 9);
  });

  it('drifts round toward the direction of travel in Lead', () => {
    const s = createMoveState();
    run(s, { side: 1, fwd: 0 }, 2, 'lead');
    expect(s.camYaw).toBeGreaterThan(0.3);
  });

  it('follows on a leash: at top speed the focus trails by speed over the follow rate', () => {
    const s = createMoveState();
    run(s, FORWARD, 6);
    const trail = s.pos.z - s.focus.z;
    expect(trail).toBeCloseTo(speed(s) / MOVE.focusRate, 1);
  });
});

/** End state of the scripted session at 120 steps a second. If this changes, the feel has changed. */
const GOLDEN = { x: 7.076, z: 27.01, settling: true };

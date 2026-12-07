/**
 * Movement on the ground plane, and the camera's lazy follow.
 *
 * World axes: +x is west, +z is south. A heading or yaw of 0 points south and grows toward the west.
 * Everything here is a pure function of state, input and the time step: no clock, no randomness, no DOM.
 *
 * The feel is "Catch": drift while you steer, and on letting go the sprite swings to a stop a short way
 * ahead, on an underdamped spring.
 */
import { angleDiff } from './angles.ts';

export type ControlMode = 'steer' | 'sidestep' | 'lead';

export interface Vec2 {
  x: number;
  z: number;
}

export interface MoveConfig {
  /** Reference top speed, in units per second. Thrust and thresholds scale from it. */
  maxSpeed: number;
  /** Thrust while steering, as a multiple of maxSpeed per second. */
  thrust: number;
  /** Drag while steering or coasting, per second. */
  drag: number;
  /** On release the rest point is position + velocity x this many seconds. */
  catchLead: number;
  /** Spring that pulls the sprite to the rest point. */
  springK: number;
  springC: number;
  /** Below this fraction of maxSpeed a release does not trigger a catch. */
  catchMinSpeed: number;
  /** Steer mode: turn rate in radians per second, and thrust multiplier in reverse. */
  turnRate: number;
  reverseThrust: number;
  /** Steer mode: how fast momentum bends toward the heading, per second. */
  grip: number;
  /** How fast the camera yaw follows: the heading in Steer, the direction of travel in Lead. */
  steerCamRate: number;
  leadCamRate: number;
  /** Lead mode ignores travel slower than this, and follows weakly when travel points back at the camera. */
  leadMinSpeed: number;
  leadReverseAngle: number;
  leadReverseFactor: number;
  /** How fast the camera's focus point follows the sprite, per second. */
  focusRate: number;
  /**
   * The fastest the sprite may go, as a multiple of maxSpeed. It sits a little above anything ordinary play
   * reaches, so it changes nothing there. It exists because setting off again during the lunge of a stop
   * keeps the lunge's speed, and fast tapping compounds that without end. Zero, negative or not a number
   * means no limit.
   */
  speedCap: number;
}

/** The values chosen by hand in the sketches. Tests pin the behaviour they produce. */
export const MOVE: Readonly<MoveConfig> = {
  maxSpeed: 9,
  thrust: 1.3,
  drag: 1.1,
  catchLead: 0.22,
  springK: 38,
  springC: 3.2,
  catchMinSpeed: 0.04,
  turnRate: 1.9,
  reverseThrust: 0.5,
  grip: 2.5,
  steerCamRate: 3.2,
  leadCamRate: 0.9,
  leadMinSpeed: 0.4,
  leadReverseAngle: 2.3,
  leadReverseFactor: 0.12,
  focusRate: 5,
  speedCap: 1.6,
};

export interface MoveState {
  pos: Vec2;
  vel: Vec2;
  /** Steer mode's facing. */
  heading: number;
  /** True while the catch spring is bringing the sprite to rest. */
  settling: boolean;
  /** True once the player has steered since the last catch. */
  hadInput: boolean;
  /** Where the current catch is heading. */
  rest: Vec2;
  camYaw: number;
  /** The point the camera looks past. It lags the sprite, so a swoop moves the sprite within the frame. */
  focus: Vec2;
}

export interface MoveInput {
  /** -1 (left) to 1 (right). */
  side: number;
  /** -1 (back) to 1 (forward). */
  fwd: number;
}

export interface MoveResult {
  /** True when the player is pushing in a direction this step. */
  steering: boolean;
  /** The pushed direction in world space. Zero when not steering. */
  thrustX: number;
  thrustZ: number;
  /** Speed after this step. */
  speed: number;
}

export function createMoveState(): MoveState {
  return {
    pos: { x: 0, z: 0 },
    vel: { x: 0, z: 0 },
    heading: 0,
    settling: false,
    hadInput: false,
    rest: { x: 0, z: 0 },
    camYaw: 0,
    focus: { x: 0, z: 0 },
  };
}

/** Advances movement and the camera follow by dt seconds. Mutates and returns nothing but the state passed in. */
export function stepMovement(
  s: MoveState,
  input: MoveInput,
  mode: ControlMode,
  dt: number,
  cfg: Readonly<MoveConfig> = MOVE,
): MoveResult {
  const sinY = Math.sin(s.camYaw);
  const cosY = Math.cos(s.camYaw);
  let tx = 0;
  let tz = 0;
  let steering = false;

  if (mode === 'steer') {
    // Thrust along a heading you turn.
    s.heading += input.side * cfg.turnRate * dt;
    const m = input.fwd < 0 ? cfg.reverseThrust : 1;
    tx = Math.sin(s.heading) * input.fwd * m;
    tz = Math.cos(s.heading) * input.fwd * m;
    steering = input.fwd !== 0;
  } else {
    // Thrust relative to where the camera looks.
    tx = cosY * input.side + sinY * input.fwd;
    tz = -sinY * input.side + cosY * input.fwd;
    const l = Math.hypot(tx, tz);
    if (l > 1) {
      tx /= l;
      tz /= l;
    }
    steering = l > 0;
  }

  let sp = Math.hypot(s.vel.x, s.vel.z);
  if (steering) {
    s.settling = false;
    s.hadInput = true;
  } else if (!s.settling && s.hadInput && sp > cfg.catchMinSpeed * cfg.maxSpeed) {
    s.settling = true;
    s.hadInput = false;
    s.rest.x = s.pos.x + s.vel.x * cfg.catchLead;
    s.rest.z = s.pos.z + s.vel.z * cfg.catchLead;
  }

  if (s.settling) {
    s.vel.x += (cfg.springK * (s.rest.x - s.pos.x) - cfg.springC * s.vel.x) * dt;
    s.vel.z += (cfg.springK * (s.rest.z - s.pos.z) - cfg.springC * s.vel.z) * dt;
  } else {
    s.vel.x += tx * cfg.maxSpeed * cfg.thrust * dt;
    s.vel.z += tz * cfg.maxSpeed * cfg.thrust * dt;
    const d = Math.exp(-cfg.drag * dt);
    s.vel.x *= d;
    s.vel.z *= d;
    if (mode === 'steer') {
      // Grip: momentum bends toward the heading, so turning carves.
      sp = Math.hypot(s.vel.x, s.vel.z);
      if (sp > 0.01) {
        const fx = Math.sin(s.heading);
        const fz = Math.cos(s.heading);
        const sgn = s.vel.x * fx + s.vel.z * fz >= 0 ? 1 : -1;
        const g = 1 - Math.exp(-cfg.grip * dt);
        s.vel.x += (fx * sp * sgn - s.vel.x) * g;
        s.vel.z += (fz * sp * sgn - s.vel.z) * g;
      }
    }
  }
  sp = Math.hypot(s.vel.x, s.vel.z);
  const limit = cfg.speedCap * cfg.maxSpeed;
  if (limit > 0 && sp > limit) {
    s.vel.x *= limit / sp;
    s.vel.z *= limit / sp;
  }
  s.pos.x += s.vel.x * dt;
  s.pos.z += s.vel.z * dt;
  sp = Math.hypot(s.vel.x, s.vel.z);

  if (mode === 'steer') {
    s.camYaw += angleDiff(s.heading, s.camYaw) * (1 - Math.exp(-cfg.steerCamRate * dt));
  } else if (mode === 'lead' && sp > cfg.leadMinSpeed) {
    const d = angleDiff(Math.atan2(s.vel.x, s.vel.z), s.camYaw);
    const k = Math.abs(d) > cfg.leadReverseAngle ? cfg.leadReverseFactor : 1;
    s.camYaw += d * (1 - Math.exp(-cfg.leadCamRate * dt * k * Math.min(1, (sp / cfg.maxSpeed) * 1.5)));
  }
  const fk = 1 - Math.exp(-cfg.focusRate * dt);
  s.focus.x += (s.pos.x - s.focus.x) * fk;
  s.focus.z += (s.pos.z - s.focus.z) * fk;

  return { steering, thrustX: tx, thrustZ: tz, speed: sp };
}

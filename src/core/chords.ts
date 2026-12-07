/**
 * Which chord sounds, and when.
 *
 * The guitar is tuned FACGCE. Its open strings stack in thirds (F A C E G), and carrying that stack one step
 * further each way (D below, B above) gives six triads in a chain where each shares two notes with the next:
 * D minor, F, A minor, C, E minor, G. Each triad owns a 60 degree slice of the compass, so the direction you
 * travel chooses the harmony and crossing a border moves a single note.
 *
 * Angles follow the world axes: 0 is south and they grow toward the west.
 * This module decides and reports. It makes no sound: the caller turns its events into audio.
 */
import { TAU, angleDiff, wrapAngle } from './angles.ts';

export interface Voicing {
  readonly name: string;
  /** MIDI note numbers, low to high. */
  readonly notes: readonly number[];
}

export interface Zone {
  readonly chord: string;
  /** Pitch classes (0 = C) of the root, third and fifth. */
  readonly triad: readonly [number, number, number];
  /** Rotated through on each visit, so a return never repeats exactly. */
  readonly voicings: readonly Voicing[];
}

/** The open strings, low to high: F A C G C E. Together they are F major 9, the chord heard at rest. */
export const OPEN_STRINGS: readonly number[] = [41, 45, 48, 55, 60, 64];

/** In compass order, starting with the zone that faces south (toward the galactic centre) and turning west. */
export const ZONES: readonly Zone[] = [
  {
    chord: 'F',
    triad: [5, 9, 0],
    voicings: [
      { name: 'F major 7', notes: [41, 48, 57, 60, 64] },
      { name: 'F add 9', notes: [41, 48, 55, 57, 60] },
      { name: 'F', notes: [41, 45, 48, 53, 57] },
    ],
  },
  {
    chord: 'A minor',
    triad: [9, 0, 4],
    voicings: [
      { name: 'A minor 7, open strings', notes: [45, 48, 55, 60, 64] },
      { name: 'A minor', notes: [45, 52, 57, 60, 64] },
      { name: 'A minor 7', notes: [45, 52, 55, 60, 64] },
    ],
  },
  {
    chord: 'C',
    triad: [0, 4, 7],
    voicings: [
      { name: 'C, open strings', notes: [48, 55, 60, 64] },
      { name: 'C major 7', notes: [48, 55, 59, 64] },
      { name: 'C add 9', notes: [48, 52, 55, 62, 64] },
    ],
  },
  {
    chord: 'E minor',
    triad: [4, 7, 11],
    voicings: [
      { name: 'E minor', notes: [52, 55, 59, 64] },
      { name: 'E minor, wide', notes: [52, 59, 64, 67] },
      { name: 'E minor 7', notes: [52, 55, 62, 64] },
    ],
  },
  {
    chord: 'G',
    triad: [7, 11, 2],
    voicings: [
      { name: 'G', notes: [43, 50, 55, 59, 62] },
      { name: 'G 6', notes: [43, 50, 55, 59, 64] },
      { name: 'G add 9', notes: [43, 50, 57, 59, 62] },
    ],
  },
  {
    chord: 'D minor',
    triad: [2, 5, 9],
    voicings: [
      { name: 'D minor', notes: [50, 57, 62, 65] },
      { name: 'D minor 7', notes: [50, 57, 60, 65] },
      { name: 'D minor over A', notes: [45, 50, 57, 62, 65] },
    ],
  },
];

export const ZONE_COUNT = ZONES.length;
export const ZONE_WIDTH = TAU / ZONE_COUNT;

/**
 * Where zone 0 begins. Chosen so that no border falls on any of the keyboard's eight directions:
 * the nearest border is 7.5 degrees from one.
 */
export const ZONE_OFFSET = (-37.5 * Math.PI) / 180;

/** Below this speed the direction of travel is not trusted, and no mid-flight change is considered. */
export const FLIGHT_SPEED = 1.2;
/** How long a chord counts as still sounding after it is let go, in seconds. The sustain takes about this long to die away. */
export const RELEASE_TAIL = 2;

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;

/** The zone a heading falls in. Every heading belongs to exactly one. */
export function zoneOf(angle: number): number {
  return Math.floor(wrapAngle(angle - ZONE_OFFSET) / ZONE_WIDTH) % ZONE_COUNT;
}

/** The heading at the middle of a zone. */
export function zoneCentre(zone: number): number {
  return ZONE_OFFSET + (zone + 0.5) * ZONE_WIDTH;
}

/** The nearest of the eight compass points, in words. */
export function compassName(angle: number): string {
  return COMPASS[Math.round(wrapAngle(angle + Math.PI) / (TAU / 8)) % 8]!;
}

export interface ChordSettings {
  /** A border must be crossed by this many degrees before the new zone counts. */
  stickyDeg: number;
  /** How many seconds a strum counts as still ringing. Anything that is not a finite, positive number is zero. */
  ring: number;
  /**
   * While a strum key is held, strum again on every this-many-th 1 after the last strum, leaving the bars
   * between quiet. Left out, or not a whole number of at least 1, it is every 1.
   */
  restrumEvery?: number;
}

export interface ChordState {
  /** Seconds of simulated time. All of this module's timing is measured on it. */
  time: number;
  /** True from setting off until letting go. */
  moving: boolean;
  /** The zone whose shape the hand is on, or -1 before the first chord. */
  zone: number;
  /** The voicing under the hand, or null. It is what a placing hints at and what the next strum plays. */
  shape: Voicing | null;
  /** True once the shape under the hand has been strummed. The next strum there takes the zone's next voicing. */
  shapeStruck: boolean;
  /** The voicing last strummed, which is the chord that is sounding, or null before the first strum. */
  voicing: Voicing | null;
  /** The zone of the chord that is sounding, or -1. */
  soundingZone: number;
  /** The heading that the current readout refers to. */
  angle: number;
  /** The zone the sprite is heading for, or -1 before the first movement. */
  target: number;
  /** When the sounding chord was strummed. */
  chordAt: number;
  /** A strum has been asked for and not played yet. */
  wantStrum: boolean;
  /** True while the sounding chord is being held, from a held strum or a hold until letting go. */
  holding: boolean;
  /** Until this time the sounding chord counts as still ringing even though it is not held. */
  liveUntil: number;
  /** For each zone, which voicing comes next. */
  nextVoicing: number[];
  /** How many 1s have passed since the last strum. */
  onesSinceStrum: number;
}

export type ChordEvent =
  /** Strum this voicing now. If held, keep it sounding until a release. If not, the player has already let go: let it ring out. */
  | { type: 'strum'; zone: number; voicing: Voicing; held: boolean }
  /** The hand lands on a new shape while the old chord rings on: a quiet, muted note of this voicing. No strum. */
  | { type: 'place'; zone: number; voicing: Voicing }
  /** Hold the sounding chord again without a new strum. */
  | { type: 'hold'; zone: number; voicing: Voicing }
  /** Stop holding. The strum rings out. */
  | { type: 'release' };

export interface ChordInput {
  /** True while the player is pushing in a direction. */
  steering: boolean;
  /** The pushed direction in world space. */
  thrustX: number;
  thrustZ: number;
  /** Current velocity in world space. */
  velX: number;
  velZ: number;
  /** True on the step where a 1 lands: the first beat of a bar. Leave it out and every step counts as a 1. */
  beat?: boolean;
  /** True on the step where a strum key went down. Which keys those are is the caller's business. */
  strumKey?: boolean;
  /** True while a strum key is down. Held, it strums again on every 1. */
  strumHeld?: boolean;
}

export function createChordState(): ChordState {
  return {
    time: 0,
    moving: false,
    zone: -1,
    shape: null,
    shapeStruck: false,
    voicing: null,
    soundingZone: -1,
    angle: 0,
    target: -1,
    chordAt: -Infinity,
    wantStrum: false,
    holding: false,
    liveUntil: -Infinity,
    nextVoicing: ZONES.map(() => 0),
    onesSinceStrum: 0,
  };
}

function ringOf(settings: ChordSettings): number {
  return Number.isFinite(settings.ring) && settings.ring > 0 ? settings.ring : 0;
}

/** Is the last strum still ringing: held now, or struck or let go too recently to have died away? */
function ringing(s: ChordState): boolean {
  return s.voicing !== null && (s.holding || s.time < s.liveUntil);
}

function nextVoicing(s: ChordState, zone: number): Voicing {
  const voicings = ZONES[zone]!.voicings;
  const index = s.nextVoicing[zone]!;
  s.nextVoicing[zone] = index + 1;
  return voicings[index % voicings.length]!;
}

/** Puts the hand on a zone's next voicing. */
function place(s: ChordState, zone: number): Voicing {
  s.zone = zone;
  s.shape = nextVoicing(s, zone);
  s.shapeStruck = false;
  return s.shape;
}

function strum(s: ChordState, settings: ChordSettings): ChordEvent {
  // Strumming the same shape a second time takes the zone's next voicing, so a chord never repeats itself exactly.
  if (s.shape === null || s.shapeStruck) s.shape = nextVoicing(s, s.zone);
  s.shapeStruck = true;
  s.voicing = s.shape;
  s.soundingZone = s.zone;
  s.chordAt = s.time;
  s.liveUntil = s.time + ringOf(settings);
  s.holding = s.moving;
  s.wantStrum = false;
  s.onesSinceStrum = 0;
  return { type: 'strum', zone: s.zone, voicing: s.shape, held: s.moving };
}

/**
 * Advances by dt seconds and returns what should happen to the sound this step, usually nothing.
 *
 * The guitarist counts 1-2-3 and only changes anything on a 1:
 * - if the sprite is heading for a different zone from the shape the hand is on, the hand moves. While the
 *   old chord is still ringing that is a "place" and nothing more: the strum waits for a later 1. With
 *   nothing ringing, the hand moves and strums on the same 1;
 * - otherwise, if a strum has been asked for, the guitarist strums the shape under the hand.
 *
 * A strum is asked for by the first movement from rest and by a strum key. It is remembered until played.
 * While a strum key is held down, a strum is also due every few bars (a setting), and at once for a shape
 * that has not been strummed yet.
 */
export function stepChords(s: ChordState, input: ChordInput, dt: number, settings: ChordSettings): ChordEvent[] {
  const events: ChordEvent[] = [];
  s.time += dt;

  if (input.steering) {
    // The direction of travel decides, but only once the sprite is really going the way it is being pushed.
    // Setting off, or reversing, it may still be drifting the other way: then the push is what counts.
    const speed = Math.hypot(input.velX, input.velZ);
    const along = input.velX * input.thrustX + input.velZ * input.thrustZ;
    const angle =
      s.moving && speed > FLIGHT_SPEED && along > 0
        ? Math.atan2(input.velX, input.velZ)
        : Math.atan2(input.thrustX, input.thrustZ);
    s.angle = angle;

    if (!s.moving) {
      s.moving = true;
      s.wantStrum = true; // the first movement from rest asks for a strum
      if (ringing(s) && s.voicing !== null) {
        s.holding = true;
        events.push({ type: 'hold', zone: s.soundingZone, voicing: s.voicing });
      }
    }
    if (input.strumKey === true) s.wantStrum = true;

    const sticky = ZONE_WIDTH / 2 + (settings.stickyDeg * Math.PI) / 180;
    s.target = s.zone >= 0 && Math.abs(angleDiff(angle, zoneCentre(s.zone))) <= sticky ? s.zone : zoneOf(angle);
  } else if (s.moving) {
    s.moving = false;
    if (s.holding) s.liveUntil = Math.max(s.liveUntil, s.time + RELEASE_TAIL);
    s.holding = false;
    events.push({ type: 'release' });
  }

  if (input.beat !== false && s.target >= 0) {
    s.onesSinceStrum++;
    // A strum is due if one was asked for. While a strum key is held down it is also due when the shape under
    // the hand has not been strummed yet, and otherwise once enough bars have passed since the last strum.
    const every = Number.isFinite(settings.restrumEvery) && settings.restrumEvery! >= 1 ? Math.floor(settings.restrumEvery!) : 1;
    const held = input.steering && input.strumHeld === true;
    const due = s.wantStrum || (held && (!s.shapeStruck || s.onesSinceStrum >= every));
    if (s.target !== s.zone && (s.moving || s.wantStrum)) {
      const wasRinging = ringing(s);
      const shape = place(s, s.target);
      if (wasRinging) events.push({ type: 'place', zone: s.zone, voicing: shape });
      else if (due) events.push(strum(s, settings));
    } else if (due && s.zone >= 0) {
      events.push(strum(s, settings));
    }
  }
  return events;
}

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

/** Setting the dwell to this value or more turns mid-flight changes off. */
export const NEVER_DWELL = 8;
/** Setting off again into the same zone sooner than this many seconds re-holds the chord without a new strum. */
export const RESTRUM_GAP = 1.2;
/** Below this speed the direction of travel is not trusted, and no mid-flight change is considered. */
export const FLIGHT_SPEED = 1.2;
/** How long a chord counts as still sounding after it is let go, in seconds. The sustain takes about this long to die away. */
export const RELEASE_TAIL = 2;
/** A request made by a tap that has since been let go is still played if a beat comes within this many seconds. */
export const TAP_GRACE = 1.5;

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
  /** A chord that is still sounding must ring at least this many seconds before it changes. */
  minRing: number;
  /** A new zone must be held this many seconds before a mid-flight change. NEVER_DWELL or more means never. */
  dwell: number;
  /** A border must be crossed by this many degrees before the new zone counts. */
  stickyDeg: number;
}

export interface ChordState {
  /** Seconds of simulated time. All of this module's timing is measured on it. */
  time: number;
  /** True from setting off until letting go. */
  moving: boolean;
  /** The current zone, or -1 before the first chord. */
  zone: number;
  /** The voicing last strummed, or null before the first chord. */
  voicing: Voicing | null;
  /** The heading that the current readout refers to. */
  angle: number;
  /** When the current chord was strummed. */
  chordAt: number;
  /** The zone the sprite has been travelling toward, or -1, and for how long. It may be the current zone. */
  candidate: number;
  candidateTime: number;
  /** For each zone, which voicing comes next. */
  nextVoicing: number[];
  /** The zone the player has asked for and the guitarist has not played yet, or -1. */
  wanted: number;
  /** When that request was made. */
  wantedAt: number;
  /** True while the current chord is being held, from a held strum or a hold until letting go or settling. */
  holding: boolean;
  /** Until this time the last chord counts as still sounding even though it is not held. */
  liveUntil: number;
}

export type ChordEvent =
  /** Strum this voicing now. If held, keep it sounding until a release. If not, the player has already let go: let it ring out. */
  | { type: 'strum'; zone: number; voicing: Voicing; held: boolean }
  /** Hold this voicing again without a new strum. */
  | { type: 'hold'; zone: number; voicing: Voicing }
  /** The hand settles on a new shape: let the sounding chord fade softly. The new chord is strummed on a later beat. */
  | { type: 'settle' }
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
  /** True on the step where a beat lands. Leave it out and every step counts as a beat. */
  beat?: boolean;
}

export function createChordState(): ChordState {
  return {
    time: 0,
    moving: false,
    zone: -1,
    voicing: null,
    angle: 0,
    chordAt: -Infinity,
    candidate: -1,
    candidateTime: 0,
    nextVoicing: ZONES.map(() => 0),
    wanted: -1,
    wantedAt: -Infinity,
    holding: false,
    liveUntil: -Infinity,
  };
}

/** The minimum ring as a usable number. Anything that is not a finite, positive number counts as zero. */
function ringOf(settings: ChordSettings): number {
  return Number.isFinite(settings.minRing) && settings.minRing > 0 ? settings.minRing : 0;
}

/** Is the last chord still sounding: held now, or let go too recently to have died away? */
function sounding(s: ChordState): boolean {
  return s.voicing !== null && (s.holding || s.time < s.liveUntil);
}

function request(s: ChordState, zone: number): void {
  s.wanted = zone;
  s.wantedAt = s.time;
}

function strum(s: ChordState, zone: number, settings: ChordSettings): ChordEvent {
  const voicings = ZONES[zone]!.voicings;
  const index = s.nextVoicing[zone]!;
  const voicing = voicings[index % voicings.length]!;
  s.nextVoicing[zone] = index + 1;
  s.zone = zone;
  s.voicing = voicing;
  s.chordAt = s.time;
  s.liveUntil = s.time + ringOf(settings);
  s.holding = s.moving;
  s.candidate = -1;
  s.wanted = -1;
  return { type: 'strum', zone, voicing, held: s.moving };
}

/**
 * Advances by dt seconds and returns what should happen to the sound this step, usually nothing.
 *
 * What the player does is a request, and the guitarist answers in their own time:
 * - every strum lands on a beat;
 * - a chord that is still sounding gets its minimum ring before it changes. Then, on a beat, the hand
 *   settles and the old chord fades, and the new chord is strummed on a later beat;
 * - the latest request is the one played. A request is forgotten if the player has stopped and it is older
 *   than TAP_GRACE when its beat comes.
 */
export function stepChords(s: ChordState, input: ChordInput, dt: number, settings: ChordSettings): ChordEvent[] {
  const events: ChordEvent[] = [];
  s.time += dt;
  const speed = Math.hypot(input.velX, input.velZ);
  const ring = ringOf(settings);

  if (input.steering) {
    // In flight the direction of travel decides. At the moment of setting off it is the direction pushed,
    // because the sprite may still be swinging back from its last stop.
    const angle =
      s.moving && speed > FLIGHT_SPEED ? Math.atan2(input.velX, input.velZ) : Math.atan2(input.thrustX, input.thrustZ);
    s.angle = angle;

    if (!s.moving) {
      s.moving = true;
      const zone = zoneOf(angle);
      const live = sounding(s);
      // The same chord, struck a moment ago: there is nothing to ask for.
      if (live && zone === s.zone && s.time - s.chordAt <= RESTRUM_GAP) s.wanted = -1;
      else request(s, zone);
      if (live && s.voicing !== null) {
        s.holding = true;
        events.push({ type: 'hold', zone: s.zone, voicing: s.voicing });
      }
    } else {
      const off = Math.abs(angleDiff(angle, zoneCentre(s.zone)));
      const zone = off <= ZONE_WIDTH / 2 + (settings.stickyDeg * Math.PI) / 180 ? s.zone : zoneOf(angle);
      if (s.zone >= 0 && speed > FLIGHT_SPEED && settings.dwell < NEVER_DWELL) {
        // Travelling steadily one way for the dwell time is what counts, whether that is toward a new zone
        // or back in the direction of the chord that is sounding.
        if (zone !== s.candidate) {
          s.candidate = zone;
          s.candidateTime = 0;
        }
        s.candidateTime += dt;
        if (s.candidateTime >= settings.dwell) {
          if (zone === s.zone) {
            if (s.wanted !== s.zone) s.wanted = -1; // you came back: a different chord is no longer wanted
          } else if (s.time - s.chordAt >= ring - 1e-9) {
            request(s, zone);
          }
        }
      } else {
        s.candidate = -1;
      }
    }
  } else if (s.moving) {
    s.moving = false;
    s.candidate = -1;
    if (s.holding) s.liveUntil = Math.max(s.liveUntil, s.time + RELEASE_TAIL);
    s.holding = false;
    events.push({ type: 'release' });
  }

  if (s.wanted >= 0 && input.beat !== false) {
    if (!s.moving && s.time - s.wantedAt > TAP_GRACE) {
      s.wanted = -1; // nobody is asking any more
    } else if (!sounding(s)) {
      events.push(strum(s, s.wanted, settings));
    } else if (s.wanted !== s.zone) {
      if (s.time - s.chordAt >= ring - 1e-9) {
        // The old chord has had its ring. The hand settles; the strum waits for a later beat.
        s.holding = false;
        s.liveUntil = s.time;
        events.push({ type: 'settle' });
      }
    } else {
      // The same chord again. Setting off only asks for this once the chord is older than RESTRUM_GAP.
      events.push(strum(s, s.wanted, settings));
    }
  }
  return events;
}

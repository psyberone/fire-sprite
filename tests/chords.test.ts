import { describe, expect, it } from 'vitest';
import {
  NEVER_DWELL,
  OPEN_STRINGS,
  TAU,
  ZONES,
  ZONE_COUNT,
  ZONE_OFFSET,
  ZONE_WIDTH,
  compassName,
  createChordState,
  stepChords,
  zoneCentre,
  zoneOf,
} from '../src/core/index.ts';
import type { ChordEvent, ChordInput, ChordSettings, ChordState } from '../src/core/index.ts';

const DT = 1 / 120;
const DEG = Math.PI / 180;
const SETTINGS: ChordSettings = { minRing: 5, dwell: 2.5, stickyDeg: 8 };
const FAST = 9;

/** Angles run from south toward west. */
const SOUTH = 0;
const WEST = 90 * DEG;
const NORTH = 180 * DEG;
const EAST = 270 * DEG;

const pitchClasses = (notes: readonly number[]) => new Set(notes.map((n) => n % 12));
const shared = (a: readonly number[], b: readonly number[]) => a.filter((n) => b.includes(n)).length;

function pushing(angle: number, speed = FAST): ChordInput {
  return { steering: true, thrustX: Math.sin(angle), thrustZ: Math.cos(angle), velX: Math.sin(angle) * speed, velZ: Math.cos(angle) * speed };
}
const RESTING: ChordInput = { steering: false, thrustX: 0, thrustZ: 0, velX: 0, velZ: 0 };

function run(s: ChordState, input: ChordInput, seconds: number, settings = SETTINGS): ChordEvent[] {
  const events: ChordEvent[] = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) events.push(...stepChords(s, input, DT, settings));
  return events;
}
const strums = (events: ChordEvent[]) => events.filter((e) => e.type === 'strum');

describe('the wheel of zones', () => {
  it('puts every heading in exactly one zone', () => {
    const seen = new Set<number>();
    for (let tenth = -7200; tenth <= 7200; tenth++) {
      const zone = zoneOf((tenth / 10) * DEG);
      expect(Number.isInteger(zone)).toBe(true);
      expect(zone).toBeGreaterThanOrEqual(0);
      expect(zone).toBeLessThan(ZONE_COUNT);
      seen.add(zone);
    }
    expect(seen.size).toBe(ZONE_COUNT);
  });

  it('gives each zone an equal slice, centred where zoneCentre says', () => {
    expect(ZONE_COUNT).toBe(6);
    for (let zone = 0; zone < ZONE_COUNT; zone++) {
      expect(zoneOf(zoneCentre(zone))).toBe(zone);
      expect(zoneOf(zoneCentre(zone) + ZONE_WIDTH * 0.49)).toBe(zone);
      expect(zoneOf(zoneCentre(zone) - ZONE_WIDTH * 0.49)).toBe(zone);
    }
  });

  it('keeps every border at least 7.5 degrees from the keyboard directions', () => {
    for (let key = 0; key < 8; key++) {
      for (let border = 0; border < ZONE_COUNT; border++) {
        const gap = Math.abs(Math.atan2(Math.sin(key * 45 * DEG - (ZONE_OFFSET + border * ZONE_WIDTH)), Math.cos(key * 45 * DEG - (ZONE_OFFSET + border * ZONE_WIDTH))));
        expect(gap / DEG).toBeGreaterThanOrEqual(7.5 - 1e-9);
      }
    }
  });

  it('maps the keyboard directions to the chords in the design record', () => {
    const chordAt = (deg: number) => ZONES[zoneOf(deg * DEG)]!.chord;
    expect(chordAt(0)).toBe('F'); // south, toward the galactic centre
    expect(chordAt(45)).toBe('A minor'); // south-west
    expect(chordAt(90)).toBe('C'); // west
    expect(chordAt(135)).toBe('C'); // north-west
    expect(chordAt(180)).toBe('E minor'); // north
    expect(chordAt(225)).toBe('G'); // north-east
    expect(chordAt(270)).toBe('D minor'); // east
    expect(chordAt(315)).toBe('D minor'); // south-east
  });

  it('names headings by the nearest compass point', () => {
    expect(compassName(SOUTH)).toBe('south');
    expect(compassName(WEST)).toBe('west');
    expect(compassName(NORTH)).toBe('north');
    expect(compassName(EAST)).toBe('east');
    expect(compassName(45 * DEG)).toBe('south-west');
    expect(compassName(-TAU)).toBe('south');
  });
});

describe('the harmony', () => {
  it('chains the zones in thirds: neighbours share two notes of their triads', () => {
    // The chain is D minor, F, A minor, C, E minor, G. On the wheel D minor sits last, next to F.
    const chain = [5, 0, 1, 2, 3, 4];
    expect(chain.map((z) => ZONES[z]!.chord)).toEqual(['D minor', 'F', 'A minor', 'C', 'E minor', 'G']);
    for (let i = 0; i < chain.length - 1; i++) {
      expect(shared(ZONES[chain[i]!]!.triad, ZONES[chain[i + 1]!]!.triad)).toBe(2);
    }
  });

  it('has one rough join, G back to D minor, sharing a single note', () => {
    expect(ZONES[ZONE_COUNT - 1]!.chord).toBe('D minor');
    expect(ZONES[ZONE_COUNT - 2]!.chord).toBe('G');
    expect(shared(ZONES[ZONE_COUNT - 2]!.triad, ZONES[ZONE_COUNT - 1]!.triad)).toBe(1);
    expect(shared(ZONES[ZONE_COUNT - 1]!.triad, ZONES[0]!.triad)).toBe(2);
  });

  it('gives every zone three different voicings that contain its root and third', () => {
    for (const zone of ZONES) {
      expect(zone.voicings.length).toBe(3);
      expect(new Set(zone.voicings.map((v) => v.notes.join())).size).toBe(3);
      for (const voicing of zone.voicings) {
        const pcs = pitchClasses(voicing.notes);
        expect(pcs.has(zone.triad[0])).toBe(true);
        expect(pcs.has(zone.triad[1])).toBe(true);
      }
    }
  });

  it('uses only white notes, within reach of a guitar in FACGCE', () => {
    const white = new Set([0, 2, 4, 5, 7, 9, 11]);
    for (const zone of ZONES) {
      for (const voicing of zone.voicings) {
        for (const note of voicing.notes) {
          expect(white.has(note % 12)).toBe(true);
          expect(note).toBeGreaterThanOrEqual(OPEN_STRINGS[0]!);
          expect(note).toBeLessThanOrEqual(OPEN_STRINGS[5]! + 12);
        }
        expect([...voicing.notes]).toEqual([...voicing.notes].sort((a, b) => a - b));
      }
    }
  });

  it('tunes the open strings F A C G C E', () => {
    expect(OPEN_STRINGS.map((n) => n % 12)).toEqual([5, 9, 0, 7, 0, 4]);
  });
});

describe('setting off', () => {
  it('strums the chord for the direction pushed', () => {
    const s = createChordState();
    const events = stepChords(s, pushing(NORTH), DT, SETTINGS);
    expect(events).toEqual([{ type: 'strum', zone: 3, voicing: ZONES[3]!.voicings[0], held: true }]);
    expect(s.moving).toBe(true);
  });

  it('uses the direction pushed, not leftover swing from the last stop', () => {
    // Regression: after a Catch the sprite is still swinging south-north when the player pushes west.
    // The chord asked for must be the one for west. (F is still sounding, so it is held and C waits its turn.)
    const s = createChordState();
    run(s, pushing(SOUTH), 1);
    run(s, RESTING, 1.6);
    const swingingNorth: ChordInput = { steering: true, thrustX: 1, thrustZ: 0, velX: 0, velZ: -3 };
    const events = stepChords(s, swingingNorth, DT, SETTINGS);
    expect(ZONES[s.wanted]!.chord).toBe('C');
    expect(events).toEqual([{ type: 'hold', zone: 0, voicing: ZONES[0]!.voicings[0] }]);
    const later = run(s, swingingNorth, 4);
    expect(strums(later).map((e) => (e.type === 'strum' ? ZONES[e.zone]!.chord : ''))).toEqual(['C']);
  });

  it('uses the direction pushed, not leftover swing, when setting off from quiet', () => {
    const s = createChordState();
    const swingingNorth: ChordInput = { steering: true, thrustX: 1, thrustZ: 0, velX: 0, velZ: -3 };
    const events = stepChords(s, swingingNorth, DT, SETTINGS);
    expect(strums(events).map((e) => (e.type === 'strum' ? ZONES[e.zone]!.chord : ''))).toEqual(['C']);
  });

  it('says nothing more while the heading stays in the zone', () => {
    const s = createChordState();
    const events = run(s, pushing(SOUTH), 20);
    expect(events).toHaveLength(1);
  });

  it('rotates the voicings, so a return visit never repeats the last one', () => {
    const s = createChordState();
    const names: string[] = [];
    for (let visit = 0; visit < 7; visit++) {
      names.push(...strums(run(s, pushing(SOUTH), 0.5)).map((e) => (e.type === 'strum' ? e.voicing.name : '')));
      run(s, RESTING, 2);
    }
    expect(names.slice(0, 4)).toEqual(['F major 7', 'F add 9', 'F', 'F major 7']);
    for (let i = 1; i < names.length; i++) expect(names[i]).not.toBe(names[i - 1]);
  });

  it('holds the same chord without a new strum when you set off again within 1.2 seconds', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 0.3);
    run(s, RESTING, 0.3);
    const events = stepChords(s, pushing(SOUTH), DT, SETTINGS);
    expect(events).toEqual([{ type: 'hold', zone: 0, voicing: ZONES[0]!.voicings[0] }]);
  });

  it('does not strum over a chord that is still sounding: it holds it and remembers the request', () => {
    // Before the calm guitarist this strummed at once. See tests/chord-pocket.test.ts for the whole rule.
    const s = createChordState();
    run(s, pushing(SOUTH), 0.3);
    run(s, RESTING, 0.1);
    const events = stepChords(s, pushing(NORTH), DT, SETTINGS);
    expect(events).toEqual([{ type: 'hold', zone: 0, voicing: ZONES[0]!.voicings[0] }]);
    expect(ZONES[s.wanted]!.chord).toBe('E minor');
  });
});

describe('letting go', () => {
  it('releases the hold once', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 1);
    const events = run(s, RESTING, 3);
    expect(events).toEqual([{ type: 'release' }]);
    expect(s.moving).toBe(false);
  });

  it('ignores the swing back at the end of a stop', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 6);
    run(s, RESTING, 0.1);
    const swingingBack: ChordInput = { steering: false, thrustX: 0, thrustZ: 0, velX: 0, velZ: -FAST };
    expect(run(s, swingingBack, 10)).toEqual([]);
    expect(ZONES[s.zone]!.chord).toBe('F');
  });
});

describe('changing chord in flight', () => {
  it('waits for the chord to ring five seconds, even when the new zone has been held long enough', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 1);
    expect(run(s, pushing(NORTH), 3.9)).toEqual([]);
    const events = run(s, pushing(NORTH), 0.2);
    expect(strums(events)).toHaveLength(1);
    expect(ZONES[s.zone]!.chord).toBe('E minor');
    expect(s.chordAt).toBeGreaterThanOrEqual(5);
    expect(s.chordAt).toBeLessThan(5.02);
  });

  it('waits for the new zone to be held 2.5 seconds, even when the chord has rung long enough', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 10);
    expect(run(s, pushing(NORTH), 2.4)).toEqual([]);
    expect(strums(run(s, pushing(NORTH), 0.2))).toHaveLength(1);
  });

  it('starts the wait again if the heading moves to yet another zone', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 10);
    run(s, pushing(NORTH), 2);
    expect(run(s, pushing(WEST), 2.4)).toEqual([]);
    run(s, pushing(WEST), 0.2);
    expect(ZONES[s.zone]!.chord).toBe('C');
  });

  it('forgets a zone you only brushed', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 10);
    run(s, pushing(NORTH), 2);
    run(s, pushing(SOUTH), 0.1);
    expect(run(s, pushing(NORTH), 2.4)).toEqual([]);
  });

  it('has a sticky border: 5 degrees past it changes nothing, 10 degrees does', () => {
    const border = zoneCentre(0) + ZONE_WIDTH / 2;
    const near = createChordState();
    run(near, pushing(SOUTH), 10);
    expect(run(near, pushing(border + 5 * DEG), 10)).toEqual([]);

    const past = createChordState();
    run(past, pushing(SOUTH), 10);
    expect(strums(run(past, pushing(border + 10 * DEG), 3))).toHaveLength(1);
    expect(ZONES[past.zone]!.chord).toBe('A minor');
  });

  it('does not trust the direction of travel while moving slowly', () => {
    const s = createChordState();
    run(s, pushing(SOUTH), 10);
    const crawlingNorth: ChordInput = { steering: true, thrustX: 0, thrustZ: 1, velX: 0, velZ: -1 };
    expect(run(s, crawlingNorth, 10)).toEqual([]);
  });

  it('never changes when the dwell is set to never', () => {
    const s = createChordState();
    const never: ChordSettings = { ...SETTINGS, dwell: NEVER_DWELL };
    run(s, pushing(SOUTH), 10, never);
    expect(run(s, pushing(NORTH), 60, never)).toEqual([]);
  });

  it('walks the chain of thirds when you circle and comes home to F, never faster than the ring time', () => {
    const s = createChordState();
    const heard: string[] = [];
    const times: number[] = [];
    const turn = TAU / 60; // one full circle a minute
    const steps = Math.round(60 / DT);
    for (let i = 0; i < steps; i++) {
      for (const e of stepChords(s, pushing(i * DT * turn), DT, SETTINGS)) {
        if (e.type === 'strum') {
          heard.push(ZONES[e.zone]!.chord);
          times.push(s.time);
        }
      }
    }
    expect(heard).toEqual(['F', 'A minor', 'C', 'E minor', 'G', 'D minor', 'F']);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(SETTINGS.minRing);
  });
});

describe('determinism', () => {
  it('gives the same events for the same inputs', () => {
    const script = (s: ChordState) => [...run(s, pushing(SOUTH), 6), ...run(s, pushing(WEST), 6), ...run(s, RESTING, 1), ...run(s, pushing(EAST), 1)];
    expect(script(createChordState())).toEqual(script(createChordState()));
  });
});

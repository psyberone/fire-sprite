import { describe, expect, it } from 'vitest';
import { RELEASE_TAIL, RESTRUM_GAP, TAP_GRACE, ZONES, beatIndex, createChordState, stepChords } from '../src/core/index.ts';
import type { ChordEvent, ChordSettings, ChordState } from '../src/core/index.ts';

/**
 * The calm guitarist. What the player does with the keys is a request, and the guitarist answers in their
 * own time: every strum lands on a beat, and a chord that is still sounding gets its full ring before the
 * hand moves to a new shape.
 */

const DT = 1 / 120;
const SETTINGS: ChordSettings = { minRing: 5, dwell: 2.5, stickyDeg: 8 };

type Push = 'south' | 'north' | 'west' | null;
const VEC: Record<Exclude<Push, null>, [number, number]> = { south: [0, 1], north: [0, -1], west: [1, 0] };

/** Keeps its own clock and marks a beat once a second, as the page does at 60 beats per minute. */
function rig(settings: ChordSettings = SETTINGS, beats: 'every second' | 'never' | 'not given' = 'every second') {
  const s: ChordState = createChordState();
  const log: { t: number; e: ChordEvent }[] = [];
  let steps = 0;
  /** Push a direction (or nothing) for some seconds. With flying, the sprite is also travelling that way at speed. */
  const hold = (push: Push, seconds: number, flying = false) => {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) {
      steps++;
      const [x, z] = push ? VEC[push] : [0, 0];
      const beat = beats === 'every second' ? steps % 120 === 0 : beats === 'never' ? false : undefined;
      const v = flying ? 9 : 0;
      const events = stepChords(s, { steering: push !== null, thrustX: x, thrustZ: z, velX: x * v, velZ: z * v, beat }, DT, settings);
      for (const e of events) log.push({ t: steps * DT, e });
    }
  };
  const until = (t: number, push: Push, flying = false) => hold(push, t - steps * DT, flying);
  const of = <T extends ChordEvent['type']>(type: T) =>
    log.filter((l) => l.e.type === type) as { t: number; e: Extract<ChordEvent, { type: T }> }[];
  const chords = () => of('strum').map((l) => ZONES[l.e.zone]!.chord);
  return { s, log, hold, until, of, chords };
}

const onABeat = (t: number) => Math.abs(t - Math.round(t)) < 1e-9;

describe('every strum lands on a beat', () => {
  it('waits for the next beat when you set off from quiet', () => {
    const r = rig();
    r.until(0.3, null);
    r.until(0.99, 'south');
    expect(r.log).toEqual([]);
    r.until(1.5, 'south');
    expect(r.chords()).toEqual(['F']);
    expect(r.of('strum')[0]!.t).toBeCloseTo(1, 9);
    expect(r.of('strum')[0]!.e.held).toBe(true);
  });

  it('still plays a tap that was let go before the beat, without holding it', () => {
    const r = rig();
    r.until(0.3, null);
    r.until(0.5, 'south');
    r.until(3, null);
    expect(r.chords()).toEqual(['F']);
    expect(r.of('strum')[0]!.t).toBeCloseTo(1, 9);
    expect(r.of('strum')[0]!.e.held).toBe(false);
    expect(r.of('hold')).toEqual([]);
  });

  it('forgets a tap that is older than the grace time when the beat finally comes', () => {
    const r = rig(SETTINGS, 'never');
    r.until(0.3, null);
    r.until(0.5, 'south');
    r.until(0.5 + TAP_GRACE + 0.5, null);
    // a beat arrives late, by hand
    const late = stepChords(r.s, { steering: false, thrustX: 0, thrustZ: 0, velX: 0, velZ: 0, beat: true }, DT, SETTINGS);
    expect(late).toEqual([]);
    expect(r.s.wanted).toBe(-1);
  });

  it('gives a tap one and a half seconds of grace', () => {
    expect(TAP_GRACE).toBe(1.5);
  });

  it('puts every strum and every settle on a beat, whatever the player does', () => {
    const r = rig();
    const moves: [Push, number][] = [
      ['south', 0.37], [null, 0.11], ['north', 0.83], [null, 0.4], ['west', 2.3], ['south', 0.2], [null, 0.05],
      ['north', 6.1], [null, 1.3], ['south', 0.6], ['west', 0.25], ['north', 7.7], [null, 9], ['west', 3.14],
    ];
    for (const [push, seconds] of moves) r.hold(push, seconds);
    expect(r.of('strum').length).toBeGreaterThanOrEqual(3);
    for (const l of [...r.of('strum'), ...r.of('settle')]) expect(onABeat(l.t)).toBe(true);
  });

  it('strums on the step of setting off when the caller gives no beat information', () => {
    const r = rig(SETTINGS, 'not given');
    r.hold('south', 0.5);
    expect(r.of('strum')).toHaveLength(1);
    expect(r.of('strum')[0]!.t).toBeCloseTo(DT, 9);
  });

  it('plays nothing if no beat ever comes', () => {
    const r = rig(SETTINGS, 'never');
    r.hold('south', 10);
    expect(r.of('strum')).toEqual([]);
  });
});

describe('changing chord while the last one still sounds', () => {
  /** Strums F at 1 s, lets go at 1.5 s, sets off north at 1.6 s. */
  const reversed = (settings: ChordSettings = SETTINGS) => {
    const r = rig(settings);
    r.until(0.5, null);
    r.until(1.5, 'south');
    r.until(1.6, null);
    return r;
  };

  it('holds the old chord, lets it ring five seconds, settles the hand on a beat, and strums on the next', () => {
    const r = reversed();
    r.until(9, 'north');
    expect(r.chords()).toEqual(['F', 'E minor']);
    expect(r.of('hold').map((l) => ZONES[l.e.zone]!.chord)).toEqual(['F']);
    expect(r.of('hold')[0]!.t).toBeCloseTo(1.6 + DT, 9);
    expect(r.of('settle').map((l) => l.t)).toEqual([6]);
    expect(r.of('strum')[1]!.t).toBeCloseTo(7, 9);
  });

  it('does nothing at all to the sound before the ring is up', () => {
    const r = reversed();
    r.until(5.99, 'north');
    expect(r.of('settle')).toEqual([]);
    expect(r.chords()).toEqual(['F']);
  });

  it('plays the latest request when the time comes', () => {
    const r = reversed();
    r.until(3, 'north');
    r.until(3.1, null);
    r.until(9, 'west');
    expect(r.chords()).toEqual(['F', 'C']);
  });

  it('drops the request if you have stopped by the time the ring is up', () => {
    const r = reversed();
    r.until(3, 'north');
    r.until(12, null);
    expect(r.of('settle')).toEqual([]);
    expect(r.chords()).toEqual(['F']);
    expect(r.s.wanted).toBe(-1);
  });

  it('never changes chord when you reverse and come back', () => {
    const r = reversed();
    r.until(2, 'north');
    r.until(2.1, null);
    r.until(12, 'south');
    expect(r.of('settle')).toEqual([]);
    expect(new Set(r.chords())).toEqual(new Set(['F']));
  });

  it('W, S, W, S: no chord ever lands on one that has not had its ring, and a settle always comes first', () => {
    const r = rig();
    for (let i = 0; i < 80; i++) {
      r.hold(i % 2 === 0 ? 'south' : 'north', 0.25);
      r.hold(null, 0.05);
    }
    let zone = -1;
    let struckAt = -Infinity;
    let settledAt = -Infinity;
    let changes = 0;
    for (const { t, e } of r.log) {
      if (e.type === 'settle') settledAt = t;
      if (e.type !== 'strum') continue;
      if (zone !== -1 && e.zone !== zone) {
        changes++;
        expect(t - struckAt).toBeGreaterThanOrEqual(SETTINGS.minRing - 1e-9);
        expect(t - settledAt).toBeCloseTo(1, 9);
      }
      zone = e.zone;
      struckAt = t;
    }
    expect(r.of('strum').length).toBeGreaterThanOrEqual(2);
    expect(changes).toBeLessThanOrEqual(4);
  });

  it('settles and strums within two beats when the minimum ring is zero', () => {
    const r = reversed({ ...SETTINGS, minRing: 0 });
    r.until(5, 'north');
    expect(r.of('settle').map((l) => l.t)).toEqual([2]);
    expect(r.of('strum')[1]!.t).toBeCloseTo(3, 9);
  });

  it('treats a minimum ring that is not a number as zero, so the chord can still change', () => {
    const r = reversed({ ...SETTINGS, minRing: NaN });
    r.until(5, 'north');
    expect(r.chords()).toEqual(['F', 'E minor']);
    expect(r.of('hold')).toHaveLength(1);       // the old chord was still recognised as sounding
    expect(r.of('settle')).toHaveLength(1);
  });
});

describe('once the last chord has gone quiet', () => {
  it('strums the new chord on the next beat, with no hold and no settle', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(1.5, 'south');
    r.until(9.3, null);
    r.until(11, 'north');
    expect(r.of('settle')).toEqual([]);
    expect(r.of('hold')).toEqual([]);
    expect(r.chords()).toEqual(['F', 'E minor']);
    expect(r.of('strum')[1]!.t).toBeCloseTo(10, 9);
  });

  it('counts a let-go chord as sounding for 2 seconds', () => {
    expect(RELEASE_TAIL).toBe(2);
  });

  it('still treats a chord as sounding while its sustain dies away, after the ring is up', () => {
    const r = rig({ ...SETTINGS, minRing: 0.5 });
    r.until(0.5, null);
    r.until(3.5, 'south');               // strum at 1, let go at 3.5
    r.until(4.6, null);                  // 1.1 s later the sustain is still dying
    r.until(8, 'north');
    expect(r.of('settle').map((l) => l.t)).toEqual([5]);
    expect(r.of('strum')[1]!.t).toBeCloseTo(6, 9);
  });
});

describe('asking for the same chord again', () => {
  it('re-strums it on the next beat once it is older than the re-strum gap, with no settle', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(1.5, 'south');
    r.until(1 + RESTRUM_GAP + 0.3, null);
    r.until(5, 'south');
    expect(r.chords()).toEqual(['F', 'F']);
    expect(r.of('strum')[1]!.t).toBeCloseTo(3, 9);
    expect(r.of('settle')).toEqual([]);
  });

  it('only holds it when it was struck a moment ago', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(1.2, 'south');
    r.until(1.3, null);
    r.until(1.9, 'south');
    expect(r.chords()).toEqual(['F']);
    expect(r.of('hold')).toHaveLength(1);
    expect(r.s.wanted).toBe(-1);
  });
});

describe('changing chord in flight', () => {
  it('still needs the ring and the dwell, then settles on a beat and strums on the next', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(4.25, 'south', true);        // strum F at 1
    r.until(12, 'west', true);           // dwell is met at 6.75, ring at 6
    expect(r.chords()).toEqual(['F', 'C']);
    expect(r.of('settle').map((l) => l.t)).toEqual([7]);
    expect(r.of('strum')[1]!.t).toBeCloseTo(8, 9);
  });
});

describe('changing your mind in flight', () => {
  it('does not change to a zone you left before the ring was up', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(1.5, 'south', true);         // strum F at 1
    r.until(4.5, 'west', true);          // held long enough by 4, but F has not had its ring
    r.until(12, 'south', true);
    expect(r.of('settle')).toEqual([]);
    expect(r.chords()).toEqual(['F']);
  });

  it('forgets a waiting request when you turn back and keep going the old way', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(1.5, 'south', true);         // strum F at 1
    r.until(1.6, null);
    r.until(2.6, 'north', true);         // asks for E minor
    expect(ZONES[r.s.wanted]!.chord).toBe('E minor');
    r.until(12, 'south', true);          // back the old way, without letting go
    expect(r.s.wanted).toBe(-1);
    expect(r.of('settle')).toEqual([]);
    expect(r.chords()).toEqual(['F']);
  });

  it('still re-strums the same chord when the dwell is shorter than a beat', () => {
    const r = rig({ ...SETTINGS, dwell: 0.3 });
    r.until(0.5, null);
    r.until(1.5, 'south', true);         // strum F at 1
    r.until(2.6, null);
    r.until(4, 'south', true);           // asks for F again at 2.6; the beat is at 3
    expect(r.chords()).toEqual(['F', 'F']);
    expect(r.of('strum')[1]!.t).toBeCloseTo(3, 9);
  });

  it('keeps a waiting request through the swing back at setting off', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(1.5, 'south', true);
    r.until(1.6, null);
    // pushing north while still drifting south, for less than the dwell
    const drifting = { steering: true, thrustX: 0, thrustZ: -1, velX: 0, velZ: 5, beat: false };
    for (let i = 0; i < 120; i++) stepChords(r.s, drifting, DT, SETTINGS);
    expect(ZONES[r.s.wanted]!.chord).toBe('E minor');
  });
});

describe('beatIndex', () => {
  it('counts beats through the breath', () => {
    expect(beatIndex(0, 12)).toBe(0);
    expect(beatIndex(0.5 / 12, 12)).toBe(0);
    expect(beatIndex(1 / 12, 12)).toBe(1);
    expect(beatIndex(11.9 / 12, 12)).toBe(11);
  });
  it('wraps at the end of the breath', () => {
    expect(beatIndex(1, 12)).toBe(0);
  });
  it('gives 0 for a breath with no beats, or a phase that is not a number', () => {
    expect(beatIndex(0.5, 0)).toBe(0);
    expect(beatIndex(NaN, 12)).toBe(0);
  });
  it('counts half beats when asked for twice as many', () => {
    expect(beatIndex(0.5 / 12, 24)).toBe(1);
    expect(beatIndex(1 / 12, 24)).toBe(2);
  });
});

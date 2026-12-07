import { describe, expect, it } from 'vitest';
import { RELEASE_TAIL, ZONES, createChordState, stepChords, zoneCentre, ZONE_WIDTH } from '../src/core/index.ts';
import type { ChordEvent, ChordSettings, ChordState } from '../src/core/index.ts';

/**
 * The guitarist counts 1-2-3 and only ever changes anything on a 1.
 *
 * - If the sprite is travelling in a different zone from the shape the hand is on, the hand moves. While the
 *   old chord is still ringing that is all that happens: a "place" (a quiet, muted note of the new chord) and
 *   the old chord rings on. The strum waits for the next 1.
 * - If a strum has been asked for and the hand is on the right shape, the guitarist strums.
 * - A strum is asked for by the first movement from rest, or by a strum key. One press, one strum,
 *   remembered until it is played.
 */

const DT = 1 / 120;
const BAR = 3; // seconds: three beats at 60 beats per minute
const SETTINGS: ChordSettings = { stickyDeg: 8, ring: 5 };
const DEG = Math.PI / 180;

type Push = 'south' | 'north' | 'west' | number | null;
const angleOf = (p: Exclude<Push, null>) => (p === 'south' ? 0 : p === 'north' ? Math.PI : p === 'west' ? Math.PI / 2 : p);

/** Keeps its own clock and marks a downbeat every three seconds. */
function rig(settings: ChordSettings = SETTINGS, beats: 'downbeats' | 'never' | 'not given' = 'downbeats') {
  const s: ChordState = createChordState();
  const log: { t: number; e: ChordEvent }[] = [];
  let steps = 0;
  /**
   * Push a direction (or nothing) until time t. `key` marks a strum key going down on the first step.
   * `held` means a strum key is down the whole time.
   * `flying` means the sprite is also travelling that way at speed; a number sets the velocity heading instead.
   */
  const until = (t: number, push: Push, opts: { key?: boolean; held?: boolean; flying?: boolean; drift?: Exclude<Push, null> } = {}) => {
    let first = true;
    while (steps * DT < t - 1e-9) {
      steps++;
      const a = push === null ? 0 : angleOf(push);
      const va = opts.drift !== undefined ? angleOf(opts.drift) : a;
      const v = opts.flying || opts.drift !== undefined ? 9 : 0;
      const beat = beats === 'downbeats' ? steps % (BAR * 120) === 0 : beats === 'never' ? false : undefined;
      const events = stepChords(
        s,
        {
          steering: push !== null,
          thrustX: push === null ? 0 : Math.sin(a),
          thrustZ: push === null ? 0 : Math.cos(a),
          velX: Math.sin(va) * v,
          velZ: Math.cos(va) * v,
          beat,
          strumKey: first && opts.key === true,
          strumHeld: opts.held,
        },
        DT,
        settings,
      );
      first = false;
      for (const e of events) log.push({ t: steps * DT, e });
    }
  };
  const of = <T extends ChordEvent['type']>(type: T) =>
    log.filter((l) => l.e.type === type) as { t: number; e: Extract<ChordEvent, { type: T }> }[];
  const strums = () => of('strum').map((l) => [l.t, ZONES[l.e.zone]!.chord] as const);
  const places = () => of('place').map((l) => [l.t, ZONES[l.e.zone]!.chord] as const);
  return { s, log, until, of, strums, places };
}

describe('setting off from rest, with nothing ringing', () => {
  it('moves the hand and strums on the same 1', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(2.99, 'south');
    expect(r.log).toEqual([]);
    r.until(4, 'south');
    expect(r.strums()).toEqual([[3, 'F']]);
    expect(r.of('strum')[0]!.e.held).toBe(true);
    expect(r.of('place')).toEqual([]);
  });

  it('counts any key as the first movement, not only a strum key', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(4, 'west');
    expect(r.strums()).toEqual([[3, 'C']]);
  });

  it('still plays a tap that was let go before the 1, without holding it', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(0.8, 'south');
    r.until(8, null);
    expect(r.strums()).toEqual([[3, 'F']]);
    expect(r.of('strum')[0]!.e.held).toBe(false);
  });

  it('strums on the step of setting off when the caller gives no beat information', () => {
    const r = rig(SETTINGS, 'not given');
    r.until(0.5, 'north');
    expect(r.strums()).toEqual([[DT, 'E minor']]);
  });

  it('plays nothing if no 1 ever comes', () => {
    const r = rig(SETTINGS, 'never');
    r.until(20, 'south');
    expect(r.log).toEqual([]);
  });
});

describe('changing direction while a chord is ringing', () => {
  /** F is strummed at 3 s and let go at 3.5 s. */
  const ringingF = (settings: ChordSettings = SETTINGS) => {
    const r = rig(settings);
    r.until(0.5, null);
    r.until(3.5, 'south');
    r.until(3.6, null);
    return r;
  };

  it('places the hand on the next 1, lets the old chord ring, and strums on the 1 after', () => {
    const r = ringingF();
    r.until(10, 'north', { key: true });
    expect(r.of('hold').map((l) => ZONES[l.e.zone]!.chord)).toEqual(['F']);
    expect(r.places()).toEqual([[6, 'E minor']]);
    expect(r.strums()).toEqual([[3, 'F'], [9, 'E minor']]);
  });

  it('keeps the old chord as the one sounding until the strum', () => {
    const r = ringingF();
    r.until(8, 'north', { key: true });
    expect(ZONES[r.s.zone]!.chord).toBe('E minor'); // where the hand is
    expect(r.s.voicing!.name).toBe('F major 7'); // what is sounding
    r.until(10, 'north');
    expect(r.s.voicing).toBe(r.of('strum')[1]!.e.voicing);
  });

  it('strums the same voicing that the placing hinted at', () => {
    const r = ringingF();
    r.until(10, 'north', { key: true });
    expect(r.of('strum')[1]!.e.voicing).toBe(r.of('place')[0]!.e.voicing);
  });

  it('moves the hand but never strums when you turn without a strum key', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south', { flying: true });
    r.until(20, 'west', { flying: true });
    expect(r.places()).toEqual([[6, 'C']]);
    expect(r.strums()).toEqual([[3, 'F']]);
    expect(r.s.wantStrum).toBe(false);
  });

  it('then strums on the next 1 after a strum key', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south', { flying: true });
    r.until(10, 'west', { flying: true });
    r.until(13, 'west', { flying: true, key: true });
    expect(r.strums()).toEqual([[3, 'F'], [12, 'C']]);
  });

  it('gives one strum for one press when no strum key is held down, however long you travel', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(30, 'south', { flying: true });
    expect(r.strums()).toEqual([[3, 'F']]);
  });

  it('re-strums the same chord on the next 1 when a strum key is pressed again, with the next voicing', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(4, 'south', { flying: true });
    r.until(7, 'south', { flying: true, key: true });
    expect(r.strums()).toEqual([[3, 'F'], [6, 'F']]);
    expect(r.of('strum').map((l) => l.e.voicing.name)).toEqual(['F major 7', 'F add 9']);
    expect(r.of('place')).toEqual([]);
  });

  it('follows the direction pushed, not the leftover drift, when the 1 lands mid-reversal', () => {
    const r = ringingF();
    r.until(5.9, null);
    r.until(6.1, 'north', { key: true, drift: 'south' });
    expect(r.places()).toEqual([[6, 'E minor']]);
  });

  it('has a sticky border: 5 degrees past it the hand stays, 10 degrees past it moves', () => {
    const border = zoneCentre(0) + ZONE_WIDTH / 2;
    const near = rig();
    near.until(0.5, null);
    near.until(3.5, 'south', { flying: true });
    near.until(10, border + 5 * DEG, { flying: true });
    expect(near.of('place')).toEqual([]);

    const past = rig();
    past.until(0.5, null);
    past.until(3.5, 'south', { flying: true });
    past.until(10, border + 10 * DEG, { flying: true });
    expect(past.places()).toEqual([[6, 'A minor']]);
  });

  it('W, S, W, S: things only happen on a 1, one thing at a time, and no chord is strummed over a different one without the hand moving first', () => {
    const r = rig();
    r.until(0.5, null);
    let t = 0.5;
    for (let i = 0; i < 100; i++) {
      r.until((t += 0.35), i % 2 === 0 ? 'south' : 'north', { key: true });
      r.until((t += 0.05), null);
    }
    const sounding: number[] = [];
    let hand = -1;
    const times = new Map<number, number>();
    for (const { t: at, e } of r.log) {
      if (e.type === 'place' || e.type === 'strum') {
        expect(Math.abs(at / BAR - Math.round(at / BAR))).toBeLessThan(1e-9);
        times.set(at, (times.get(at) ?? 0) + 1);
      }
      if (e.type === 'place') hand = e.zone;
      if (e.type === 'strum') {
        // a strum of a different chord from the one sounding must follow a placing on that chord
        if (sounding.length > 0 && e.zone !== sounding[sounding.length - 1]) expect(hand).toBe(e.zone);
        hand = e.zone;
        sounding.push(e.zone);
      }
    }
    for (const n of times.values()) expect(n).toBe(1);
    expect(r.of('strum').length).toBeGreaterThanOrEqual(2);
    expect(r.of('place').length).toBeGreaterThanOrEqual(1);
  });
});

describe('holding a strum key down', () => {
  it('strums again on every 1, walking through the voicings of the zone', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(13, 'south', { flying: true, held: true });
    expect(r.strums()).toEqual([[3, 'F'], [6, 'F'], [9, 'F'], [12, 'F']]);
    expect(r.of('strum').map((l) => l.e.voicing.name)).toEqual(['F major 7', 'F add 9', 'F', 'F major 7']);
    expect(r.of('place')).toEqual([]);
  });

  it('still moves the hand first when you turn: a placing on one 1, then strums from the next', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south', { flying: true, held: true });
    r.until(13, 'west', { flying: true, held: true });
    expect(r.places()).toEqual([[6, 'C']]);
    expect(r.strums()).toEqual([[3, 'F'], [9, 'C'], [12, 'C']]);
  });

  it('stops re-strumming as soon as the strum key is let go, even if you keep travelling', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(7, 'south', { flying: true, held: true });
    r.until(20, 'south', { flying: true });
    expect(r.strums()).toEqual([[3, 'F'], [6, 'F']]);
  });

  it('leaves bars of quiet between held strums when asked: let it decay, breathe, strum', () => {
    const r = rig({ ...SETTINGS, restrumEvery: 4 });
    r.until(0.5, null);
    r.until(30, 'south', { flying: true, held: true });
    expect(r.strums()).toEqual([[3, 'F'], [15, 'F'], [27, 'F']]);
  });

  it('does not make a new chord wait those bars: after the hand moves, the strum comes on the next 1', () => {
    const r = rig({ ...SETTINGS, restrumEvery: 4 });
    r.until(0.5, null);
    r.until(3.5, 'south', { flying: true, held: true });
    r.until(25, 'west', { flying: true, held: true });
    expect(r.places()).toEqual([[6, 'C']]);
    expect(r.strums()).toEqual([[3, 'F'], [9, 'C'], [21, 'C']]);
  });

  it('does not make a fresh press wait either, and counts the quiet bars from that strum', () => {
    const r = rig({ ...SETTINGS, restrumEvery: 4 });
    r.until(0.5, null);
    r.until(4, 'south', { flying: true, held: true });
    r.until(20, 'south', { flying: true, held: true, key: true });
    expect(r.strums()).toEqual([[3, 'F'], [6, 'F'], [18, 'F']]);
  });

  it('treats a bar count that is zero or not a number as every bar', () => {
    for (const restrumEvery of [0, -2, NaN]) {
      const r = rig({ ...SETTINGS, restrumEvery });
      r.until(0.5, null);
      r.until(10, 'south', { flying: true, held: true });
      expect(r.strums()).toEqual([[3, 'F'], [6, 'F'], [9, 'F']]);
    }
  });

  it('does nothing at rest, whatever the caller says about held keys', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south', { held: true });
    r.until(20, null, { held: true });
    expect(r.strums()).toEqual([[3, 'F']]);
  });
});

describe('once the last chord has gone quiet', () => {
  it('moves the hand and strums on the same 1 again', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south');
    r.until(13.6, null);
    r.until(20, 'north', { key: true });
    expect(r.of('place')).toEqual([]);
    expect(r.of('hold')).toEqual([]);
    expect(r.strums()).toEqual([[3, 'F'], [15, 'E minor']]);
  });

  it('counts a let-go chord as ringing for 2 seconds', () => {
    expect(RELEASE_TAIL).toBe(2);
  });

  it('uses the ring setting: a strum rings that long, and a held chord rings 2 seconds past letting go', () => {
    const short: ChordSettings = { stickyDeg: 8, ring: 1 };
    const quiet = rig(short);
    quiet.until(0.5, null);
    quiet.until(3.5, 'south'); // let go at 3.5: ringing until 5.5
    quiet.until(5.6, null);
    quiet.until(8, 'north', { key: true });
    expect(quiet.strums()).toEqual([[3, 'F'], [6, 'E minor']]);

    const ringing = rig(short);
    ringing.until(0.5, null);
    ringing.until(3.5, 'south');
    ringing.until(5.4, null);
    ringing.until(8, 'north', { key: true });
    expect(ringing.places()).toEqual([[6, 'E minor']]);
  });

  it('treats a ring that is not a number as zero', () => {
    const r = rig({ stickyDeg: 8, ring: NaN });
    r.until(0.5, null);
    r.until(3.5, 'south');
    r.until(5.4, null); // inside the 2 seconds after letting go
    r.until(10, 'north', { key: true });
    expect(r.places()).toEqual([[6, 'E minor']]);
    expect(r.strums()).toEqual([[3, 'F'], [9, 'E minor']]);
  });
});

describe('at rest', () => {
  it('does not move the hand or strum when nothing has been asked for', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south');
    r.until(30, null);
    expect(r.strums()).toEqual([[3, 'F']]);
    expect(r.of('place')).toEqual([]);
    expect(r.of('release')).toHaveLength(1);
  });

  it('leaves the hand where it is if you stop before the 1, having asked for nothing', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(3.5, 'south', { flying: true }); // strum F at 3
    r.until(5, 'west', { flying: true }); // heading for C, no strum key
    r.until(12, null); // stopped before the 1 at 6
    expect(r.of('place')).toEqual([]);
    expect(ZONES[r.s.zone]!.chord).toBe('F');
  });

  it('ignores a strum key when no direction is pushed', () => {
    const r = rig();
    r.until(0.5, null);
    r.until(10, null, { key: true });
    expect(r.log).toEqual([]);
    expect(r.s.wantStrum).toBe(false);
  });
});

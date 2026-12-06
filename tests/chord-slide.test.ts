import { describe, expect, it } from 'vitest';
import {
  OPEN_STRINGS, RELEASE_TAIL, ZONES, beatIndex, createChordState, slideTargets, stepChords,
} from '../src/core/index.ts';
import type { ChordEvent, ChordSettings, ChordState } from '../src/core/index.ts';

const DT = 1 / 120;
const SETTINGS: ChordSettings = { minRing: 5, dwell: 2.5, stickyDeg: 8, slide: true };
const NO_SLIDE: ChordSettings = { ...SETTINGS, slide: false };

type Push = 'south' | 'north' | 'west' | null;
const VEC: Record<Exclude<Push, null>, [number, number]> = { south: [0, 1], north: [0, -1], west: [1, 0] };

/**
 * A little rig around stepChords. It keeps its own clock and marks a beat once a second, as the page does
 * at 60 beats per minute. The sprite never builds up speed here, so only setting off is being exercised.
 */
function rig(settings: ChordSettings = SETTINGS, beats: 'every second' | 'never' | 'not given' = 'every second') {
  const s: ChordState = createChordState();
  const log: { t: number; e: ChordEvent }[] = [];
  let steps = 0;
  const hold = (push: Push, seconds: number) => {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) {
      steps++;
      const [x, z] = push ? VEC[push] : [0, 0];
      const beat = beats === 'every second' ? steps % 120 === 0 : beats === 'never' ? false : undefined;
      const events = stepChords(s, { steering: push !== null, thrustX: x, thrustZ: z, velX: 0, velZ: 0, beat }, DT, settings);
      for (const e of events) log.push({ t: steps * DT, e });
    }
  };
  const of = (type: ChordEvent['type']) => log.filter((l) => l.e.type === type);
  return { s, log, hold, of };
}

const chordOf = (zone: number) => ZONES[zone]!.chord;
const classes = (notes: readonly number[]) => new Set(notes.map((n) => ((n % 12) + 12) % 12));

describe('reversing soon after setting off', () => {
  it('holds the first chord, then slides to the new one on the next beat', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 1.5);

    expect(r.of('strum').map((l) => chordOf((l.e as { zone: number }).zone))).toEqual(['F']);
    const slides = r.of('slide');
    expect(slides).toHaveLength(1);
    const slide = slides[0]!;
    expect(chordOf((slide.e as { zone: number }).zone)).toBe('E minor');
    expect(slide.t).toBeCloseTo(1, 6);
    expect(r.s.zone).toBe((slide.e as { zone: number }).zone);
  });

  it('holds the old chord again between the push and the beat', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 0.2);
    const holds = r.of('hold');
    expect(holds).toHaveLength(1);
    expect(chordOf((holds[0]!.e as { zone: number }).zone)).toBe('F');
    expect(r.of('slide')).toHaveLength(0);
  });

  it('W, S, W, S: the chord only ever changes by sliding, and at most once a beat', () => {
    const r = rig();
    for (let i = 0; i < 20; i++) {
      r.hold(i % 2 === 0 ? 'south' : 'north', 0.25);
      r.hold(null, 0.05);
    }
    let current = -1;
    const changes: number[] = [];
    for (const { t, e } of r.log) {
      if (e.type === 'strum') {
        // after the first, a strum may only re-strike the chord that is already sounding
        if (current !== -1) expect(e.zone).toBe(current);
        current = e.zone;
      } else if (e.type === 'slide') {
        expect(e.zone).not.toBe(current);
        current = e.zone;
        changes.push(t);
      }
    }
    expect(changes.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < changes.length; i++) expect(changes[i]! - changes[i - 1]!).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  it('does nothing when you reverse and come back before the beat', () => {
    const r = rig();
    r.hold('south', 0.2);
    r.hold(null, 0.05);
    r.hold('north', 0.2);
    r.hold(null, 0.05);
    r.hold('south', 2);
    expect(r.of('slide')).toHaveLength(0);
    expect(r.of('strum')).toHaveLength(1);
    expect(chordOf(r.s.zone)).toBe('F');
  });

  it('drops the change when you let go before the beat', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 0.2);
    r.hold(null, 3);
    expect(r.of('slide')).toHaveLength(0);
    expect(chordOf(r.s.zone)).toBe('F');
    expect(r.s.pending).toBe(-1);
  });

  it('still slides when the sustain has gone but the strum is inside its minimum ring', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, RELEASE_TAIL + 1);      // the sustain has died away; the 5 second ring has not run out
    r.hold('north', 1.5);
    expect(r.of('strum')).toHaveLength(1);
    expect(r.of('slide')).toHaveLength(1);
  });

  it('can slide again: a slide restarts the chord clock', () => {
    const r = rig({ ...SETTINGS, minRing: 3 });
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 1.2);            // slides to E minor at 1 s
    r.hold(null, 2.2);               // now 3.75 s: past the first strum's ring, inside the slide's
    r.hold('south', 1.5);
    expect(r.of('strum')).toHaveLength(1);
    expect(r.of('slide').map((l) => chordOf((l.e as { zone: number }).zone))).toEqual(['E minor', 'F']);
  });
});

describe('when a slide is not the right answer', () => {
  it('counts a let-go chord as sounding for 2 seconds', () => {
    expect(RELEASE_TAIL).toBe(2);
  });

  it('strums as before once the old chord has gone quiet', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, 8);
    r.hold('north', 1.5);
    expect(r.of('slide')).toHaveLength(0);
    expect(r.of('strum').map((l) => chordOf((l.e as { zone: number }).zone))).toEqual(['F', 'E minor']);
  });

  it('strums at once when sliding is turned off', () => {
    const r = rig(NO_SLIDE);
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 0.1);
    expect(r.of('slide')).toHaveLength(0);
    expect(r.of('strum').map((l) => chordOf((l.e as { zone: number }).zone))).toEqual(['F', 'E minor']);
  });

  it('strums at once when the setting is missing, as callers written before slides expect', () => {
    const r = rig({ minRing: 5, dwell: 2.5, stickyDeg: 8 });
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 0.1);
    expect(r.of('strum')).toHaveLength(2);
  });

  it('still slides while the sustain of a just-released chord is dying away', () => {
    const r = rig({ ...SETTINGS, minRing: 0.5 });
    r.hold('south', 1.5);
    r.hold(null, RELEASE_TAIL - 0.5);
    r.hold('north', 1.5);
    expect(r.of('slide')).toHaveLength(1);
    expect(r.of('strum')).toHaveLength(1);
  });

  it('strums once that sustain has died away', () => {
    const r = rig({ ...SETTINGS, minRing: 0.5 });
    r.hold('south', 1.5);
    r.hold(null, RELEASE_TAIL + 0.5);
    r.hold('north', 1.5);
    expect(r.of('slide')).toHaveLength(0);
    expect(r.of('strum')).toHaveLength(2);
  });

  it('pushing the same way again is unchanged: no slide', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('south', 2);
    expect(r.of('slide')).toHaveLength(0);
  });
});

describe('beats that do not arrive', () => {
  it('waits, holding the old chord, if no beat is ever marked', () => {
    const r = rig(SETTINGS, 'never');
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 4);
    expect(r.of('slide')).toHaveLength(0);
    expect(chordOf(r.s.zone)).toBe('F');
  });

  it('slides at once if the caller gives no beat information at all', () => {
    const r = rig(SETTINGS, 'not given');
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 0.1);
    expect(r.of('slide')).toHaveLength(1);
    expect(r.of('slide')[0]!.t).toBeCloseTo(0.35 + DT, 6);
  });
});

describe('what a slide event carries', () => {
  it('gives every sounding note a target in the new chord, a short move away', () => {
    const r = rig();
    r.hold('south', 0.3);
    r.hold(null, 0.05);
    r.hold('north', 1.5);
    const e = r.of('slide')[0]!.e as Extract<ChordEvent, { type: 'slide' }>;
    expect(e.from).toEqual(ZONES[0]!.voicings[0]!.notes);
    expect(e.to).toHaveLength(e.from.length);
    const allowed = classes(e.voicing.notes);
    e.to.forEach((n, i) => {
      expect(allowed.has(n % 12)).toBe(true);
      expect(Math.abs(n - e.from[i]!)).toBeLessThanOrEqual(3);
    });
    expect(r.s.sounding).toEqual(e.to);
  });
});

describe('slideTargets', () => {
  const F_MAJ7 = [41, 48, 57, 60, 64];
  const E_MINOR = [52, 55, 59, 64];

  it('moves each note to the nearest note of the new chord, in its own octave', () => {
    const to = slideTargets(F_MAJ7, E_MINOR);
    expect(to).toEqual([43, 47, 55, 59, 64]);
  });
  it('leaves a note that already belongs where it is', () => {
    expect(slideTargets([64], E_MINOR)).toEqual([64]);
  });
  it('goes down when up and down are equally near', () => {
    expect(slideTargets([57], E_MINOR)).toEqual([55]);
  });
  it('never goes below the lowest open string', () => {
    for (const from of [[41], [42], [41, 45, 48]]) {
      for (const n of slideTargets(from, E_MINOR)) expect(n).toBeGreaterThanOrEqual(OPEN_STRINGS[0]!);
    }
  });
  it('returns no targets for no notes', () => {
    expect(slideTargets([], E_MINOR)).toEqual([]);
  });
  it('leaves the notes alone when the new chord has no notes', () => {
    expect(slideTargets(F_MAJ7, [])).toEqual(F_MAJ7);
  });
  it('does not change the arrays it was given', () => {
    const from = [...F_MAJ7];
    slideTargets(from, E_MINOR);
    expect(from).toEqual(F_MAJ7);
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
});

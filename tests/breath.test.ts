import { describe, expect, it } from 'vitest';
import { BREATH_IN, TEMPO_FLOOR, beatIndex, breathLevel, breathPeriod, createBreathState, stepBreath } from '../src/core/index.ts';

const DT = 1 / 120;

describe('the breath', () => {
  it('lasts a number of beats at the tempo: twelve beats at 60 is twelve seconds', () => {
    expect(breathPeriod(60, 12)).toBe(12);
    expect(breathPeriod(60, 10)).toBe(10);
    expect(breathPeriod(72, 12)).toBe(10);
  });

  it('has a tempo floor of 60', () => {
    expect(TEMPO_FLOOR).toBe(60);
  });

  it('is empty at the start, full two fifths of the way through, and empty again at the end', () => {
    expect(BREATH_IN).toBe(0.4);
    expect(breathLevel(0)).toBe(0);
    expect(breathLevel(BREATH_IN)).toBe(1);
    expect(breathLevel(1)).toBeCloseTo(0, 12);
  });

  it('rises all the way in and falls all the way out, staying between 0 and 1', () => {
    let last = breathLevel(0);
    for (let i = 1; i <= 1000; i++) {
      const phase = i / 1000;
      const level = breathLevel(phase);
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(1);
      if (phase <= BREATH_IN) expect(level).toBeGreaterThanOrEqual(last);
      else expect(level).toBeLessThanOrEqual(last);
      last = level;
    }
  });

  it('takes longer to breathe out than in', () => {
    expect(1 - BREATH_IN).toBeGreaterThan(BREATH_IN);
  });

  it('ticks once at the start of each breath in', () => {
    const s = createBreathState();
    const ticks: number[] = [];
    for (let i = 1; i <= 66 / DT; i++) if (stepBreath(s, DT, 60, 12)) ticks.push(i * DT);
    expect(ticks).toHaveLength(5);
    ticks.forEach((t, i) => expect(t).toBeCloseTo(12 * (i + 1), 1));
  });

  it('follows a change of tempo or breath length straight away', () => {
    const s = createBreathState();
    let ticks = 0;
    for (let i = 0; i < 30 / DT; i++) if (stepBreath(s, DT, 72, 6)) ticks++;
    expect(ticks).toBe(6);
  });

  it('can be restarted, which ticks at once and begins from empty', () => {
    const s = createBreathState();
    for (let i = 0; i < 5 / DT; i++) stepBreath(s, DT, 60, 12);
    expect(s.level).toBeGreaterThan(0.5);
    expect(stepBreath(s, DT, 60, 12, true)).toBe(true);
    expect(s.phase).toBeCloseTo(DT / 12, 12);
    expect(s.level).toBeLessThan(0.001);
  });

  it('keeps its phase between 0 and 1 even after a very long step', () => {
    const s = createBreathState();
    expect(stepBreath(s, 100, 60, 12)).toBe(true);
    expect(s.phase).toBeGreaterThanOrEqual(0);
    expect(s.phase).toBeLessThan(1);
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
  it('puts a 1 on every third beat of a twelve-beat breath, four bars in all', () => {
    const ones = [];
    for (let beat = 0; beat < 12; beat++) if (beatIndex((beat + 0.5) / 12, 12) % 3 === 0) ones.push(beat);
    expect(ones).toEqual([0, 3, 6, 9]);
  });
});

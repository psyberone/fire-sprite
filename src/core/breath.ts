/**
 * The breath: one slow cycle that drives the sprite's glow and the return of the open chord.
 * Its length is a number of beats at the tempo. The breath in takes two fifths of the cycle, the breath out the rest.
 */

/** The slowest tempo allowed, in beats per minute. A design decision, not a technical limit. */
export const TEMPO_FLOOR = 60;

/** The share of the cycle spent breathing in. */
export const BREATH_IN = 0.4;

export interface BreathState {
  /** 0..1 through the cycle. 0 is the start of a breath in. */
  phase: number;
  /** 0 (empty) to 1 (full). */
  level: number;
}

export function createBreathState(): BreathState {
  return { phase: 0, level: 0 };
}

/** Length of one breath in seconds. */
export function breathPeriod(tempo: number, beatsPerBreath: number): number {
  return (beatsPerBreath * 60) / tempo;
}

/** Which beat of the breath a phase falls in, counting from 0. A change in this number is a beat landing. */
export function beatIndex(phase: number, beatsPerBreath: number): number {
  const beats = Math.floor(beatsPerBreath);
  if (!(beats > 0) || !Number.isFinite(phase)) return 0;
  return ((Math.floor(phase * beats + 1e-9) % beats) + beats) % beats;
}

/** How full the breath is at a point in the cycle: a smooth rise to the peak, then a longer smooth fall. */
export function breathLevel(phase: number): number {
  const x = phase < BREATH_IN ? phase / BREATH_IN : 1 - (phase - BREATH_IN) / (1 - BREATH_IN);
  return x * x * (3 - 2 * x);
}

/**
 * Advances the breath by dt seconds. Returns true on the step where a new breath in begins.
 * Pass restart to begin a new breath now, which also returns true.
 */
export function stepBreath(s: BreathState, dt: number, tempo: number, beatsPerBreath: number, restart = false): boolean {
  let tick = false;
  if (restart) {
    s.phase = 0;
    tick = true;
  }
  s.phase += dt / breathPeriod(tempo, beatsPerBreath);
  if (s.phase >= 1) {
    s.phase -= Math.floor(s.phase);
    tick = true;
  }
  s.level = breathLevel(s.phase);
  return tick;
}

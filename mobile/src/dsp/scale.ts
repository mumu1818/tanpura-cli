/**
 * Mapping between EQ values and screen coordinates, plus the value formatting
 * used by the readouts.
 *
 * The frequency axis is logarithmic across the audible band and the gain axis
 * is linear, so a shelf drawn at +6 dB sits exactly as far from the centre line
 * as one at -6 dB.
 */

import { FREQ_MAX, FREQ_MIN } from './channelEq';

/** Half-height of the gain axis in dB; the graph spans -30 to +30 dB. */
export const DB_VIEW_RANGE = 30;

/** Labelled frequency ticks, matching the Channel EQ ruler. */
export const FREQUENCY_TICKS = [
  20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000,
];

/** Unlabelled gridlines at every 1-2-3...9 step of each decade. */
export const FREQUENCY_MINOR_TICKS = (() => {
  const ticks: number[] = [];
  for (const decade of [10, 100, 1000, 10000]) {
    for (let step = 1; step <= 9; step += 1) {
      const value = decade * step;
      if (value >= FREQ_MIN && value <= FREQ_MAX) {
        ticks.push(value);
      }
    }
  }
  return ticks;
})();

/** Labelled gain gridlines in dB. */
export const DB_TICKS = [-30, -20, -10, 0, 10, 20, 30];

const LOG_MIN = Math.log10(FREQ_MIN);
const LOG_MAX = Math.log10(FREQ_MAX);
const LOG_SPAN = LOG_MAX - LOG_MIN;

/** Frequency in Hz to a 0-1 position along the horizontal axis. */
export const frequencyToRatio = (hz: number): number =>
  (Math.log10(Math.min(Math.max(hz, FREQ_MIN), FREQ_MAX)) - LOG_MIN) / LOG_SPAN;

/** A 0-1 position along the horizontal axis back to a frequency in Hz. */
export const ratioToFrequency = (ratio: number): number =>
  Math.pow(10, LOG_MIN + Math.min(Math.max(ratio, 0), 1) * LOG_SPAN);

export const frequencyToX = (hz: number, width: number): number =>
  frequencyToRatio(hz) * width;

export const xToFrequency = (x: number, width: number): number =>
  ratioToFrequency(width <= 0 ? 0 : x / width);

/** Gain in dB to a vertical pixel position, with 0 dB at the centre. */
export const dbToY = (
  db: number,
  height: number,
  range = DB_VIEW_RANGE
): number => (height / 2) * (1 - db / range);

/** A vertical pixel position back to gain in dB. */
export const yToDb = (
  y: number,
  height: number,
  range = DB_VIEW_RANGE
): number => (height <= 0 ? 0 : (1 - (2 * y) / height) * range);

/**
 * Builds the logarithmically spaced frequency axis the response curves are
 * sampled on — one sample per pixel column keeps the curve smooth without
 * paying for points nobody can see.
 */
export function buildFrequencyAxis(points: number): Float64Array {
  const axis = new Float64Array(points);
  const last = Math.max(points - 1, 1);
  for (let i = 0; i < points; i += 1) {
    axis[i] = ratioToFrequency(i / last);
  }
  return axis;
}

export function formatFrequency(hz: number): string {
  if (hz >= 1000) {
    const kHz = hz / 1000;
    const text = kHz >= 10 ? kHz.toFixed(1) : kHz.toFixed(2);
    return `${text.replace(/\.?0+$/, '')} kHz`;
  }
  return `${Math.round(hz)} Hz`;
}

export function formatGain(db: number): string {
  const rounded = Math.abs(db) < 0.05 ? 0 : db;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} dB`;
}

export function formatQ(q: number): string {
  return q >= 10 ? q.toFixed(1) : q.toFixed(2);
}

export function formatSlope(slope: number): string {
  return `${slope} dB/Oct`;
}

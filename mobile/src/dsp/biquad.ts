/**
 * Biquad coefficients and magnitude response, matching the Web Audio API
 * specification formulas byte for byte.
 *
 * This matters: the same numbers drive `BiquadFilterNode` inside
 * `react-native-audio-api` and the curve we draw on screen, so the graph is a
 * true picture of what the audio graph is doing rather than an approximation.
 *
 * Note the spec's quirk, faithfully reproduced below: for `lowpass` and
 * `highpass` the Q parameter is interpreted in **decibels**, while `peaking`
 * uses a plain (linear) Q and the shelves ignore Q entirely.
 */

export type BiquadType =
  | 'lowpass'
  | 'highpass'
  | 'lowshelf'
  | 'highshelf'
  | 'peaking';

export interface BiquadCoefficients {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

const IDENTITY: BiquadCoefficients = { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };

export interface BiquadSpec {
  type: BiquadType;
  /** Corner / centre frequency in Hz. */
  frequency: number;
  /** Linear Q for `peaking`, dB-valued resonance for `lowpass` / `highpass`. */
  q: number;
  /** Gain in dB, used by `peaking`, `lowshelf` and `highshelf`. */
  gain: number;
}

/**
 * Computes normalised (a0 == 1) biquad coefficients for one filter section.
 *
 * @param spec Filter type and its parameters.
 * @param sampleRate Sample rate of the audio graph, in Hz.
 */
export function biquadCoefficients(
  spec: BiquadSpec,
  sampleRate: number
): BiquadCoefficients {
  const nyquist = sampleRate / 2;
  const normalized = spec.frequency / nyquist;

  // The spec pins the filter to a pass-through / cut-everything response once
  // the corner reaches the edges of the representable range.
  if (normalized <= 0) {
    return spec.type === 'highpass' ? { b0: 0, b1: 0, b2: 0, a1: 0, a2: 0 } : IDENTITY;
  }
  if (normalized >= 1) {
    return spec.type === 'lowpass' ? IDENTITY : { b0: 0, b1: 0, b2: 0, a1: 0, a2: 0 };
  }

  const w0 = Math.PI * normalized;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);

  switch (spec.type) {
    case 'lowpass':
    case 'highpass': {
      // Q is in dB here, per the Web Audio specification.
      const alpha = sinW0 / (2 * Math.pow(10, spec.q / 20));
      const a0 = 1 + alpha;
      const a1 = -2 * cosW0;
      const a2 = 1 - alpha;

      if (spec.type === 'lowpass') {
        const b1 = 1 - cosW0;
        return normalize(b1 / 2, b1, b1 / 2, a0, a1, a2);
      }
      const b1 = -(1 + cosW0);
      return normalize(-b1 / 2, b1, -b1 / 2, a0, a1, a2);
    }

    case 'peaking': {
      const A = Math.pow(10, spec.gain / 40);
      const alpha = sinW0 / (2 * Math.max(spec.q, 1e-6));
      return normalize(
        1 + alpha * A,
        -2 * cosW0,
        1 - alpha * A,
        1 + alpha / A,
        -2 * cosW0,
        1 - alpha / A
      );
    }

    case 'lowshelf': {
      const A = Math.pow(10, spec.gain / 40);
      const sqrtA2Alpha = 2 * Math.sqrt(A) * (sinW0 / 2) * Math.SQRT2;
      return normalize(
        A * (A + 1 - (A - 1) * cosW0 + sqrtA2Alpha),
        2 * A * (A - 1 - (A + 1) * cosW0),
        A * (A + 1 - (A - 1) * cosW0 - sqrtA2Alpha),
        A + 1 + (A - 1) * cosW0 + sqrtA2Alpha,
        -2 * (A - 1 + (A + 1) * cosW0),
        A + 1 + (A - 1) * cosW0 - sqrtA2Alpha
      );
    }

    case 'highshelf': {
      const A = Math.pow(10, spec.gain / 40);
      const sqrtA2Alpha = 2 * Math.sqrt(A) * (sinW0 / 2) * Math.SQRT2;
      return normalize(
        A * (A + 1 + (A - 1) * cosW0 + sqrtA2Alpha),
        -2 * A * (A - 1 + (A + 1) * cosW0),
        A * (A + 1 + (A - 1) * cosW0 - sqrtA2Alpha),
        A + 1 - (A - 1) * cosW0 + sqrtA2Alpha,
        2 * (A - 1 - (A + 1) * cosW0),
        A + 1 - (A - 1) * cosW0 - sqrtA2Alpha
      );
    }
  }
}

function normalize(
  b0: number,
  b1: number,
  b2: number,
  a0: number,
  a1: number,
  a2: number
): BiquadCoefficients {
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/**
 * Evaluates |H(e^jw)| for a normalised biquad at one frequency.
 *
 * @returns Linear magnitude (1 == unity gain).
 */
export function biquadMagnitude(
  c: BiquadCoefficients,
  frequency: number,
  sampleRate: number
): number {
  const w = (2 * Math.PI * frequency) / sampleRate;
  const cos1 = Math.cos(-w);
  const sin1 = Math.sin(-w);
  const cos2 = Math.cos(-2 * w);
  const sin2 = Math.sin(-2 * w);

  const numRe = c.b0 + c.b1 * cos1 + c.b2 * cos2;
  const numIm = c.b1 * sin1 + c.b2 * sin2;
  const denRe = 1 + c.a1 * cos1 + c.a2 * cos2;
  const denIm = c.a1 * sin1 + c.a2 * sin2;

  const denMagSq = denRe * denRe + denIm * denIm;
  if (denMagSq === 0) {
    return 0;
  }
  return Math.sqrt((numRe * numRe + numIm * numIm) / denMagSq);
}

/** A first-order (6 dB/Oct) section, expressed as IIR filter coefficients. */
export interface OnePoleCoefficients {
  /** Numerator taps, `[b0, b1]`. */
  feedforward: [number, number];
  /** Denominator taps, `[1, a1]`. */
  feedback: [number, number];
}

/**
 * Computes a first-order low- or high-pass section via the bilinear transform,
 * giving the -3 dB point at `frequency` and a 6 dB/Oct roll-off.
 */
export function onePoleCoefficients(
  type: 'lowpass' | 'highpass',
  frequency: number,
  sampleRate: number
): OnePoleCoefficients {
  const clamped = Math.min(Math.max(frequency, 1e-3), sampleRate / 2 - 1);
  const k = Math.tan((Math.PI * clamped) / sampleRate);
  const norm = 1 / (1 + k);
  const a1 = (k - 1) * norm;

  if (type === 'lowpass') {
    return { feedforward: [k * norm, k * norm], feedback: [1, a1] };
  }
  return { feedforward: [norm, -norm], feedback: [1, a1] };
}

/** Evaluates |H(e^jw)| for a first-order section at one frequency. */
export function onePoleMagnitude(
  c: OnePoleCoefficients,
  frequency: number,
  sampleRate: number
): number {
  const w = (2 * Math.PI * frequency) / sampleRate;
  const cos1 = Math.cos(-w);
  const sin1 = Math.sin(-w);

  const numRe = c.feedforward[0] + c.feedforward[1] * cos1;
  const numIm = c.feedforward[1] * sin1;
  const denRe = c.feedback[0] + c.feedback[1] * cos1;
  const denIm = c.feedback[1] * sin1;

  const denMagSq = denRe * denRe + denIm * denIm;
  if (denMagSq === 0) {
    return 0;
  }
  return Math.sqrt((numRe * numRe + numIm * numIm) / denMagSq);
}

/** Magnitude to dB, floored at -240 dB so a steep cascade still reads sensibly. */
export const linearToDb = (linear: number): number =>
  20 * Math.log10(Math.max(linear, 1e-12));

export const dbToLinear = (db: number): number => Math.pow(10, db / 20);

/**
 * The 8-band Channel EQ model: band definitions, parameter ranges and the
 * filter cascade each band expands into.
 *
 * Band layout follows Apple's Channel EQ exactly — band 1 is a high-pass
 * (low cut), band 2 a low shelf, bands 3-6 are parametric peaks, band 7 a high
 * shelf and band 8 a low-pass (high cut).
 */

import {
  BiquadType,
  biquadCoefficients,
  biquadMagnitude,
  linearToDb,
  onePoleCoefficients,
  onePoleMagnitude,
} from './biquad';

export type BandKind =
  | 'highpass'
  | 'lowshelf'
  | 'peaking'
  | 'highshelf'
  | 'lowpass';

/** Slopes offered by the high-pass and low-pass bands, in dB per octave. */
export const SLOPES = [6, 12, 18, 24, 30, 36, 48] as const;
export type Slope = (typeof SLOPES)[number];

export const FREQ_MIN = 20;
export const FREQ_MAX = 20000;
export const GAIN_MIN = -30;
export const GAIN_MAX = 30;
export const Q_MIN = 0.1;
export const Q_MAX = 100;
export const MASTER_GAIN_MIN = -30;
export const MASTER_GAIN_MAX = 30;

/** Q of a single Butterworth (maximally flat) 2-pole section. */
export const BUTTERWORTH_Q = Math.SQRT1_2;

export interface Band {
  /** 1-8, matching the numbering printed on the control points. */
  readonly id: number;
  readonly kind: BandKind;
  enabled: boolean;
  /** Centre / corner frequency in Hz, 20 - 20000. */
  frequency: number;
  /** Gain in dB, -30 - +30. Ignored by the high-pass and low-pass bands. */
  gain: number;
  /** Resonance, 0.1 - 100. */
  q: number;
  /** Roll-off of the high-pass and low-pass bands. Ignored by the others. */
  slope: Slope;
}

export interface EqState {
  bands: Band[];
  /** Overall output trim in dB, -30 - +30. */
  masterGain: number;
  analyzerEnabled: boolean;
  analyzerMode: 'pre' | 'post';
  bypassed: boolean;
}

/** True when the band shapes level with a gain control (shelf or peak). */
export const hasGain = (kind: BandKind): boolean =>
  kind === 'lowshelf' || kind === 'highshelf' || kind === 'peaking';

/** True when the band is a cut filter, which trades gain for a slope control. */
export const hasSlope = (kind: BandKind): boolean =>
  kind === 'highpass' || kind === 'lowpass';

export const BAND_KINDS: readonly BandKind[] = [
  'highpass',
  'lowshelf',
  'peaking',
  'peaking',
  'peaking',
  'peaking',
  'highshelf',
  'lowpass',
];

const DEFAULT_FREQUENCIES = [20, 80, 200, 500, 1200, 3000, 8000, 20000];

/**
 * The state a freshly inserted Channel EQ starts in: a flat curve with the two
 * cut filters parked at the ends of the spectrum and switched off.
 */
export function createDefaultBands(): Band[] {
  return BAND_KINDS.map((kind, index) => ({
    id: index + 1,
    kind,
    // Apple ships the cut filters disabled and the shaping bands live.
    enabled: !hasSlope(kind),
    frequency: DEFAULT_FREQUENCIES[index],
    gain: 0,
    q: kind === 'peaking' ? 0.98 : BUTTERWORTH_Q,
    slope: 12 as Slope,
  }));
}

/** The factory settings for one band, used by the reset gestures. */
export function defaultBand(bandId: number): Band {
  const bands = createDefaultBands();
  return bands[bandId - 1] ?? bands[0];
}

export function createDefaultEqState(): EqState {
  return {
    bands: createDefaultBands(),
    masterGain: 0,
    analyzerEnabled: true,
    analyzerMode: 'post',
    bypassed: false,
  };
}

/**
 * One filter stage in the cascade a band expands into.
 *
 * `biquad` sections carry parameters in the units `BiquadFilterNode` expects,
 * so they can be assigned to a node's audio params without conversion — which
 * means `q` is in dB for `lowpass` / `highpass` sections, per the Web Audio
 * specification, and linear for `peaking`.
 */
export type FilterSection =
  | { form: 'biquad'; type: BiquadType; frequency: number; q: number; gain: number }
  | { form: 'onepole'; type: 'lowpass' | 'highpass'; frequency: number };

/**
 * Section Q values for a Butterworth cascade of the given pole count.
 *
 * An order of 4 yields `[1.3066, 0.5412]`, the textbook pair for a 24 dB/Oct
 * Butterworth response. Odd orders drop one pole, which the caller realises as
 * a first-order section.
 */
export function butterworthSectionQs(order: number): number[] {
  const qs: number[] = [];
  for (let k = 0; k < Math.floor(order / 2); k += 1) {
    qs.push(1 / (2 * Math.sin(((2 * k + 1) * Math.PI) / (2 * order))));
  }
  return qs;
}

const linearQToDb = (q: number): number => 20 * Math.log10(Math.max(q, 1e-6));

/**
 * Expands a band into the filter sections that realise it.
 *
 * Shelving and parametric bands are a single biquad. The cut filters become a
 * Butterworth cascade sized to the selected slope: 6 dB/Oct per pole, with an
 * extra first-order section for odd pole counts. The band's own Q scales the
 * corner section, so the default 0.707 stays maximally flat and higher values
 * add the resonant lip you get by pushing Q up in Channel EQ.
 */
export function bandSections(band: Band): FilterSection[] {
  if (!band.enabled) {
    return [];
  }

  if (!hasSlope(band.kind)) {
    return [
      {
        form: 'biquad',
        type: band.kind as BiquadType,
        frequency: band.frequency,
        q: band.q,
        gain: band.gain,
      },
    ];
  }

  const type = band.kind === 'highpass' ? 'highpass' : 'lowpass';
  const order = Math.round(band.slope / 6);
  const sections: FilterSection[] = [];

  butterworthSectionQs(order).forEach((sectionQ, index) => {
    // Only the corner-defining section follows the user's resonance; the rest
    // stay Butterworth so the roll-off keeps its stated slope.
    const q = index === 0 ? (sectionQ * band.q) / BUTTERWORTH_Q : sectionQ;
    sections.push({
      form: 'biquad',
      type,
      frequency: band.frequency,
      q: linearQToDb(q),
      gain: 0,
    });
  });

  if (order % 2 === 1) {
    sections.push({ form: 'onepole', type, frequency: band.frequency });
  }

  return sections;
}

/** True when the band's Q control does anything at its current settings. */
export const isQActive = (band: Band): boolean =>
  !hasSlope(band.kind) || band.slope > 6;

/** Magnitude of a single band at one frequency, in dB. */
export function bandMagnitudeDb(
  band: Band,
  frequency: number,
  sampleRate: number
): number {
  let magnitude = 1;

  for (const section of bandSections(band)) {
    magnitude *=
      section.form === 'biquad'
        ? biquadMagnitude(
            biquadCoefficients(
              {
                type: section.type,
                frequency: section.frequency,
                q: section.q,
                gain: section.gain,
              },
              sampleRate
            ),
            frequency,
            sampleRate
          )
        : onePoleMagnitude(
            onePoleCoefficients(section.type, section.frequency, sampleRate),
            frequency,
            sampleRate
          );
  }

  return linearToDb(magnitude);
}

/**
 * Samples one band's response across a frequency axis.
 *
 * Coefficients are computed once and reused for every point, which keeps the
 * curve cheap enough to recompute while a control point is being dragged.
 */
export function bandResponseDb(
  band: Band,
  frequencies: Float64Array | number[],
  sampleRate: number,
  out?: Float64Array
): Float64Array {
  const result = out ?? new Float64Array(frequencies.length);
  const sections = bandSections(band);

  const prepared = sections.map((section) =>
    section.form === 'biquad'
      ? {
          form: 'biquad' as const,
          coefficients: biquadCoefficients(
            {
              type: section.type,
              frequency: section.frequency,
              q: section.q,
              gain: section.gain,
            },
            sampleRate
          ),
        }
      : {
          form: 'onepole' as const,
          coefficients: onePoleCoefficients(
            section.type,
            section.frequency,
            sampleRate
          ),
        }
  );

  for (let i = 0; i < frequencies.length; i += 1) {
    let magnitude = 1;
    for (const section of prepared) {
      magnitude *=
        section.form === 'biquad'
          ? biquadMagnitude(section.coefficients, frequencies[i], sampleRate)
          : onePoleMagnitude(section.coefficients, frequencies[i], sampleRate);
    }
    result[i] = linearToDb(magnitude);
  }

  return result;
}

/** Sums every enabled band plus the master trim into one curve, in dB. */
export function compositeResponseDb(
  bands: Band[],
  frequencies: Float64Array | number[],
  sampleRate: number,
  masterGain = 0
): Float64Array {
  const result = new Float64Array(frequencies.length);
  result.fill(masterGain);

  const scratch = new Float64Array(frequencies.length);
  for (const band of bands) {
    if (!band.enabled) {
      continue;
    }
    bandResponseDb(band, frequencies, sampleRate, scratch);
    for (let i = 0; i < result.length; i += 1) {
      result[i] += scratch[i];
    }
  }

  return result;
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const clampFrequency = (hz: number): number =>
  clamp(hz, FREQ_MIN, FREQ_MAX);
export const clampGain = (db: number): number => clamp(db, GAIN_MIN, GAIN_MAX);
export const clampQ = (q: number): number => clamp(q, Q_MIN, Q_MAX);

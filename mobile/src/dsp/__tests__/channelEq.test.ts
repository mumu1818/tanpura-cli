import {
  Band,
  Slope,
  bandMagnitudeDb,
  bandSections,
  butterworthSectionQs,
  compositeResponseDb,
  createDefaultBands,
  createDefaultEqState,
  defaultBand,
  hasGain,
  hasSlope,
  isQActive,
} from '../channelEq';
import { buildFrequencyAxis } from '../scale';

const SR = 48000;

const bandOf = (id: number, overrides: Partial<Band> = {}): Band => ({
  ...defaultBand(id),
  ...overrides,
});

describe('band layout', () => {
  it('matches the Channel EQ band order', () => {
    expect(createDefaultBands().map((band) => band.kind)).toEqual([
      'highpass',
      'lowshelf',
      'peaking',
      'peaking',
      'peaking',
      'peaking',
      'highshelf',
      'lowpass',
    ]);
  });

  it('starts with the cut filters off and the shaping bands on', () => {
    for (const band of createDefaultBands()) {
      expect(band.enabled).toBe(!hasSlope(band.kind));
      expect(band.gain).toBe(0);
    }
  });

  it('gives gain to shelves and peaks, and slope to the cut filters', () => {
    for (const band of createDefaultBands()) {
      expect(hasGain(band.kind)).toBe(!hasSlope(band.kind));
    }
  });
});

describe('Butterworth cascades', () => {
  it('produces the textbook section Q values', () => {
    expect(butterworthSectionQs(2)[0]).toBeCloseTo(0.7071, 4);
    expect(butterworthSectionQs(4)).toHaveLength(2);
    expect(butterworthSectionQs(4)[0]).toBeCloseTo(1.3066, 4);
    expect(butterworthSectionQs(4)[1]).toBeCloseTo(0.5412, 4);
    expect(butterworthSectionQs(3)[0]).toBeCloseTo(1, 4);
  });

  it('expands each slope into the right number of sections', () => {
    const expected: Record<number, { biquads: number; onePoles: number }> = {
      6: { biquads: 0, onePoles: 1 },
      12: { biquads: 1, onePoles: 0 },
      18: { biquads: 1, onePoles: 1 },
      24: { biquads: 2, onePoles: 0 },
      30: { biquads: 2, onePoles: 1 },
      36: { biquads: 3, onePoles: 0 },
      48: { biquads: 4, onePoles: 0 },
    };

    for (const [slope, counts] of Object.entries(expected)) {
      const sections = bandSections(
        bandOf(1, { enabled: true, slope: Number(slope) as Slope })
      );
      expect(sections.filter((s) => s.form === 'biquad')).toHaveLength(
        counts.biquads
      );
      expect(sections.filter((s) => s.form === 'onepole')).toHaveLength(
        counts.onePoles
      );
    }
  });

  it('rolls off at the slope printed on the control', () => {
    for (const slope of [6, 12, 18, 24, 36, 48] as Slope[]) {
      // Measured well below the corner, where the roll-off has settled into
      // its asymptote rather than still rounding through the knee.
      const band = bandOf(1, { enabled: true, frequency: 8000, slope });
      const atOctave = bandMagnitudeDb(band, 1000, SR);
      const atTwoOctaves = bandMagnitudeDb(band, 500, SR);
      expect(atOctave - atTwoOctaves).toBeCloseTo(slope, 0);
    }
  });

  it('lands every Butterworth slope 3 dB down at its corner', () => {
    // Exercises the linear-Q to decibel conversion the cut-filter sections
    // need: get it wrong and the corner lands at 0 dB instead.
    for (const slope of [6, 12, 18, 24, 30, 36, 48] as Slope[]) {
      const band = bandOf(1, {
        enabled: true,
        frequency: 1000,
        slope,
        q: Math.SQRT1_2,
      });
      expect(bandMagnitudeDb(band, 1000, SR)).toBeCloseTo(-3.01, 1);
    }
  });

  it('adds a resonant lip as Q is raised above Butterworth', () => {
    const flat = bandOf(1, { enabled: true, frequency: 1000, slope: 24 });
    const resonant = bandOf(1, {
      enabled: true,
      frequency: 1000,
      slope: 24,
      q: 4,
    });
    expect(bandMagnitudeDb(resonant, 1000, SR)).toBeGreaterThan(
      bandMagnitudeDb(flat, 1000, SR) + 6
    );
  });

  it('reports Q as inert only for the single-pole slope', () => {
    expect(isQActive(bandOf(1, { slope: 6 }))).toBe(false);
    expect(isQActive(bandOf(1, { slope: 12 }))).toBe(true);
    expect(isQActive(bandOf(4))).toBe(true);
  });
});

describe('factory settings', () => {
  it('hands back the untouched defaults for any band', () => {
    for (let id = 1; id <= 8; id += 1) {
      expect(defaultBand(id)).toEqual(createDefaultBands()[id - 1]);
    }
  });

  it('is not shared between callers', () => {
    const first = defaultBand(3);
    first.gain = 12;
    expect(defaultBand(3).gain).toBe(0);
  });
});

describe('composite response', () => {
  const axis = buildFrequencyAxis(64);

  it('is flat for a freshly inserted EQ', () => {
    const response = compositeResponseDb(createDefaultBands(), axis, SR);
    for (const value of response) {
      expect(Math.abs(value)).toBeLessThan(1e-6);
    }
  });

  it('ignores disabled bands', () => {
    const bands = createDefaultBands().map((band) =>
      band.id === 4 ? { ...band, enabled: false, gain: 18 } : band
    );
    const response = compositeResponseDb(bands, axis, SR);
    for (const value of response) {
      expect(Math.abs(value)).toBeLessThan(1e-6);
    }
  });

  it('sums overlapping bands', () => {
    const bands = createDefaultBands().map((band) => {
      if (band.id === 4 || band.id === 5) {
        return { ...band, frequency: 1000, gain: 6, q: 1 };
      }
      return band;
    });
    expect(compositeResponseDb(bands, [1000], SR)[0]).toBeCloseTo(12, 3);
  });

  it('offsets the whole curve by the master gain', () => {
    const response = compositeResponseDb(createDefaultBands(), axis, SR, -4.5);
    for (const value of response) {
      expect(value).toBeCloseTo(-4.5, 6);
    }
  });

  it('keeps the default state consistent with the default bands', () => {
    const state = createDefaultEqState();
    expect(state.masterGain).toBe(0);
    expect(state.bypassed).toBe(false);
    expect(state.bands).toHaveLength(8);
  });
});

import {
  biquadCoefficients,
  biquadMagnitude,
  linearToDb,
  onePoleCoefficients,
  onePoleMagnitude,
} from '../biquad';

const SR = 48000;

const responseDb = (
  spec: Parameters<typeof biquadCoefficients>[0],
  frequency: number
): number =>
  linearToDb(biquadMagnitude(biquadCoefficients(spec, SR), frequency, SR));

describe('biquad sections', () => {
  it('gives a peaking band exactly its gain at the centre frequency', () => {
    for (const gain of [-24, -6, 0, 6, 18]) {
      const db = responseDb(
        { type: 'peaking', frequency: 1000, q: 1.4, gain },
        1000
      );
      expect(db).toBeCloseTo(gain, 4);
    }
  });

  it('leaves a peaking band flat far from its centre frequency', () => {
    const db = responseDb(
      { type: 'peaking', frequency: 1000, q: 4, gain: 12 },
      40
    );
    expect(Math.abs(db)).toBeLessThan(0.2);
  });

  it('passes a shelf through half its gain at the corner frequency', () => {
    // This is what puts the shelf control point on its own curve.
    for (const type of ['lowshelf', 'highshelf'] as const) {
      const db = responseDb({ type, frequency: 500, q: 0.7, gain: 12 }, 500);
      expect(db).toBeCloseTo(6, 3);
    }
  });

  it('reaches full gain in a shelf pass band', () => {
    expect(
      responseDb({ type: 'lowshelf', frequency: 500, q: 0.7, gain: 9 }, 20)
    ).toBeCloseTo(9, 1);
    expect(
      responseDb({ type: 'highshelf', frequency: 500, q: 0.7, gain: 9 }, 18000)
    ).toBeCloseTo(9, 1);
  });

  it('is 3 dB down at the corner of a Butterworth cut filter', () => {
    // Q is expressed in dB for lowpass/highpass, so Butterworth's linear
    // 0.7071 arrives here as -3.01 dB.
    const butterworth = 20 * Math.log10(Math.SQRT1_2);
    expect(
      responseDb({ type: 'lowpass', frequency: 1000, q: butterworth, gain: 0 }, 1000)
    ).toBeCloseTo(-3.01, 2);
    expect(
      responseDb({ type: 'highpass', frequency: 1000, q: butterworth, gain: 0 }, 1000)
    ).toBeCloseTo(-3.01, 2);
  });

  it('reads the cut filter Q in decibels, per the Web Audio spec', () => {
    // A cut filter sits at exactly its linear Q at the corner frequency, so
    // 0 dB here means Q = 1 and a flat 0 dB corner.
    expect(
      responseDb({ type: 'lowpass', frequency: 1000, q: 0, gain: 0 }, 1000)
    ).toBeCloseTo(0, 2);
    expect(
      responseDb({ type: 'lowpass', frequency: 1000, q: 12, gain: 0 }, 1000)
    ).toBeCloseTo(12, 2);
  });

  it('rolls a single biquad off at 12 dB per octave', () => {
    const atCorner = responseDb(
      { type: 'highpass', frequency: 1000, q: 0, gain: 0 },
      250
    );
    const oneOctaveLower = responseDb(
      { type: 'highpass', frequency: 1000, q: 0, gain: 0 },
      125
    );
    expect(atCorner - oneOctaveLower).toBeCloseTo(12, 0);
  });

  it('clamps to pass-through or silence outside the representable range', () => {
    expect(
      biquadMagnitude(
        biquadCoefficients(
          { type: 'lowpass', frequency: SR, q: 0, gain: 0 },
          SR
        ),
        1000,
        SR
      )
    ).toBe(1);
    expect(
      biquadMagnitude(
        biquadCoefficients(
          { type: 'highpass', frequency: SR, q: 0, gain: 0 },
          SR
        ),
        1000,
        SR
      )
    ).toBe(0);
  });
});

describe('first-order sections', () => {
  it('is 3 dB down at its corner frequency', () => {
    for (const type of ['lowpass', 'highpass'] as const) {
      const db = linearToDb(
        onePoleMagnitude(onePoleCoefficients(type, 1000, SR), 1000, SR)
      );
      expect(db).toBeCloseTo(-3.01, 1);
    }
  });

  it('rolls off at 6 dB per octave', () => {
    const coefficients = onePoleCoefficients('highpass', 1000, SR);
    const lower = linearToDb(onePoleMagnitude(coefficients, 125, SR));
    const upper = linearToDb(onePoleMagnitude(coefficients, 250, SR));
    expect(upper - lower).toBeCloseTo(6, 0);
  });

  it('passes the pass band at unity', () => {
    const coefficients = onePoleCoefficients('lowpass', 1000, SR);
    expect(onePoleMagnitude(coefficients, 20, SR)).toBeCloseTo(1, 3);
  });
});

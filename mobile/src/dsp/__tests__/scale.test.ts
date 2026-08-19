import {
  DB_VIEW_RANGE,
  buildFrequencyAxis,
  dbToY,
  formatFrequency,
  formatGain,
  formatQ,
  formatSlope,
  frequencyToRatio,
  frequencyToX,
  ratioToFrequency,
  xToFrequency,
  yToDb,
} from '../scale';

describe('axis mapping', () => {
  it('pins the ends of the frequency axis', () => {
    expect(frequencyToRatio(20)).toBeCloseTo(0, 6);
    expect(frequencyToRatio(20000)).toBeCloseTo(1, 6);
  });

  it('places a decade evenly on a log axis', () => {
    const twoHundred = frequencyToRatio(200) - frequencyToRatio(20);
    const twoThousand = frequencyToRatio(2000) - frequencyToRatio(200);
    expect(twoHundred).toBeCloseTo(twoThousand, 6);
  });

  it('round-trips frequency through screen space', () => {
    for (const hz of [20, 63, 440, 1000, 6300, 20000]) {
      expect(xToFrequency(frequencyToX(hz, 360), 360)).toBeCloseTo(hz, 4);
    }
  });

  it('round-trips gain through screen space', () => {
    for (const db of [-30, -12, 0, 6, 30]) {
      expect(yToDb(dbToY(db, 240), 240)).toBeCloseTo(db, 6);
    }
  });

  it('puts 0 dB in the middle of the graph', () => {
    expect(dbToY(0, 240)).toBeCloseTo(120, 6);
    expect(dbToY(DB_VIEW_RANGE, 240)).toBeCloseTo(0, 6);
    expect(dbToY(-DB_VIEW_RANGE, 240)).toBeCloseTo(240, 6);
  });

  it('clamps out-of-range frequencies rather than running off the axis', () => {
    expect(frequencyToRatio(5)).toBe(0);
    expect(frequencyToRatio(96000)).toBe(1);
    expect(ratioToFrequency(-1)).toBeCloseTo(20, 6);
    expect(ratioToFrequency(2)).toBeCloseTo(20000, 6);
  });

  it('builds a rising, log-spaced sampling axis', () => {
    const axis = buildFrequencyAxis(128);
    expect(axis).toHaveLength(128);
    expect(axis[0]).toBeCloseTo(20, 6);
    expect(axis[127]).toBeCloseTo(20000, 6);
    for (let i = 1; i < axis.length; i += 1) {
      expect(axis[i]).toBeGreaterThan(axis[i - 1]);
    }
  });
});

describe('value formatting', () => {
  it('switches to kilohertz above 1000 Hz', () => {
    expect(formatFrequency(20)).toBe('20 Hz');
    expect(formatFrequency(998.6)).toBe('999 Hz');
    expect(formatFrequency(1200)).toBe('1.2 kHz');
    expect(formatFrequency(12000)).toBe('12 kHz');
    expect(formatFrequency(20000)).toBe('20 kHz');
  });

  it('signs gain and normalises negative zero', () => {
    expect(formatGain(6)).toBe('+6.0 dB');
    expect(formatGain(-3.25)).toBe('-3.3 dB');
    expect(formatGain(-0.01)).toBe('0.0 dB');
  });

  it('drops a decimal from wide Q values', () => {
    expect(formatQ(0.98)).toBe('0.98');
    expect(formatQ(42)).toBe('42.0');
  });

  it('spells out the slope unit', () => {
    expect(formatSlope(24)).toBe('24 dB/Oct');
  });
});

/**
 * Starting points, in the spirit of the EQ presets GarageBand ships with.
 *
 * A preset only names the bands it cares about; anything it leaves out keeps
 * whatever the user had set.
 */

import { Band, createDefaultBands } from '../dsp/channelEq';

export interface EqPreset {
  id: string;
  name: string;
  masterGain?: number;
  /** Band id (1-8) to the values that band should take. */
  bands: Record<number, Partial<Band>>;
}

/** Every band restored to the values a freshly inserted Channel EQ has. */
const flatBands = (): Record<number, Partial<Band>> =>
  Object.fromEntries(
    createDefaultBands().map((band) => [
      band.id,
      {
        enabled: band.enabled,
        frequency: band.frequency,
        gain: band.gain,
        q: band.q,
        slope: band.slope,
      },
    ])
  );

export const PRESETS: EqPreset[] = [
  {
    id: 'flat',
    name: 'Flat',
    masterGain: 0,
    bands: flatBands(),
  },
  {
    id: 'vocal',
    name: 'Vocal Clarity',
    bands: {
      1: { enabled: true, frequency: 90, slope: 24, q: Math.SQRT1_2 },
      3: { enabled: true, frequency: 300, gain: -3.5, q: 1.2 },
      5: { enabled: true, frequency: 2400, gain: 3, q: 0.9 },
      7: { enabled: true, frequency: 9000, gain: 2.5, q: Math.SQRT1_2 },
    },
  },
  {
    id: 'bass',
    name: 'Bass Boost',
    masterGain: -2,
    bands: {
      1: { enabled: true, frequency: 28, slope: 18, q: Math.SQRT1_2 },
      2: { enabled: true, frequency: 90, gain: 6, q: Math.SQRT1_2 },
      4: { enabled: true, frequency: 420, gain: -2.5, q: 1.1 },
    },
  },
  {
    id: 'tanpura',
    name: 'Tanpura Drone',
    bands: {
      1: { enabled: true, frequency: 55, slope: 12, q: Math.SQRT1_2 },
      3: { enabled: true, frequency: 260, gain: 2, q: 1.4 },
      4: { enabled: true, frequency: 700, gain: -2, q: 1.6 },
      6: { enabled: true, frequency: 3400, gain: 3.5, q: 1.1 },
      8: { enabled: true, frequency: 14000, slope: 12, q: Math.SQRT1_2 },
    },
  },
  {
    id: 'air',
    name: 'Add Air',
    bands: {
      6: { enabled: true, frequency: 5200, gain: 2, q: 0.8 },
      7: { enabled: true, frequency: 12000, gain: 4.5, q: Math.SQRT1_2 },
    },
  },
  {
    id: 'telephone',
    name: 'Telephone',
    bands: {
      1: { enabled: true, frequency: 400, slope: 48, q: Math.SQRT1_2 },
      4: { enabled: true, frequency: 1400, gain: 6, q: 1.4 },
      8: { enabled: true, frequency: 3000, slope: 48, q: Math.SQRT1_2 },
    },
  },
];

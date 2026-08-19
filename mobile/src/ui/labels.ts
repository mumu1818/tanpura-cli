import { BandKind } from '../dsp/channelEq';

export const BAND_KIND_LABEL: Record<BandKind, string> = {
  highpass: 'High Pass',
  lowshelf: 'Low Shelf',
  peaking: 'Parametric',
  highshelf: 'High Shelf',
  lowpass: 'Low Pass',
};

/** Short form for the dense tablet grid. */
export const BAND_KIND_SHORT: Record<BandKind, string> = {
  highpass: 'HP',
  lowshelf: 'L Shelf',
  peaking: 'Peak',
  highshelf: 'H Shelf',
  lowpass: 'LP',
};

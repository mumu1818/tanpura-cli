/**
 * The Channel EQ look: a near-black graph plate, hairline grid, and eight
 * colour-coded bands running cool to warm across the spectrum.
 */

export const colors = {
  appBackground: '#0E0E10',
  panel: '#161619',
  panelRaised: '#1E1E23',
  panelBorder: '#2C2C33',

  graphBackground: '#08080A',
  graphBackgroundTop: '#131318',
  gridMinor: 'rgba(255, 255, 255, 0.05)',
  gridMajor: 'rgba(255, 255, 255, 0.12)',
  gridZero: 'rgba(255, 255, 255, 0.3)',

  curve: '#F4F4F7',
  curveBypassed: 'rgba(244, 244, 247, 0.25)',
  analyzer: 'rgba(126, 140, 160, 0.45)',
  analyzerEdge: 'rgba(168, 184, 206, 0.75)',

  textPrimary: '#ECECF1',
  textSecondary: '#8B8B95',
  textMuted: '#5D5D66',

  accent: '#3D8BFD',
  accentDim: 'rgba(61, 139, 253, 0.22)',
  danger: '#E5544B',
} as const;

/**
 * Per-band colours, band 1 through band 8.
 *
 * Kept in one place so the graph, the on/off strip and the parameter readouts
 * can never disagree about which colour belongs to which band.
 */
export const BAND_COLORS = [
  '#5AC8FA', // 1 - high-pass
  '#34D18A', // 2 - low shelf
  '#B8E04A', // 3 - parametric
  '#F0C24B', // 4 - parametric
  '#F2913D', // 5 - parametric
  '#EE5F5B', // 6 - parametric
  '#E5589E', // 7 - high shelf
  '#A87CF0', // 8 - low-pass
] as const;

export const bandColor = (bandId: number): string =>
  BAND_COLORS[(bandId - 1) % BAND_COLORS.length];

/** Adds an alpha channel to one of the `#rrggbb` colours above. */
export function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

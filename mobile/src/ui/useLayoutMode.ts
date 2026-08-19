import { useWindowDimensions } from 'react-native';

export type LayoutMode = 'phone' | 'tablet';

/** Width, in points, at which the full eight-column readout starts to fit. */
const TABLET_BREAKPOINT = 700;

export interface LayoutInfo {
  mode: LayoutMode;
  isTablet: boolean;
  isLandscape: boolean;
  width: number;
  height: number;
}

/**
 * Chooses between the compact phone layout and the wide tablet layout.
 *
 * A large phone held in landscape gets the wide layout too — what matters is
 * how much horizontal room the parameter grid has, not the class of device.
 */
export function useLayoutMode(): LayoutInfo {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  return {
    mode: isTablet ? 'tablet' : 'phone',
    isTablet,
    isLandscape: width > height,
    width,
    height,
  };
}

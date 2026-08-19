/**
 * The little response-shape glyphs on the band on/off buttons — the same
 * vocabulary Channel EQ uses to say what each band does.
 */

import { useMemo } from 'react';
import { Canvas, Path, Skia, type SkPath } from '@shopify/react-native-skia';

import { BandKind } from '../dsp/channelEq';

interface FilterIconProps {
  kind: BandKind;
  color: string;
  width?: number;
  height?: number;
}

function buildIconPath(kind: BandKind, w: number, h: number): SkPath {
  const path = Skia.Path.Make();
  const mid = h / 2;
  const top = h * 0.2;
  const bottom = h * 0.85;

  switch (kind) {
    case 'highpass':
      path.moveTo(0, bottom);
      path.quadTo(w * 0.4, bottom, w * 0.55, mid);
      path.quadTo(w * 0.68, top, w, top);
      break;
    case 'lowpass':
      path.moveTo(0, top);
      path.quadTo(w * 0.32, top, w * 0.45, mid);
      path.quadTo(w * 0.6, bottom, w, bottom);
      break;
    case 'lowshelf':
      path.moveTo(0, top);
      path.lineTo(w * 0.28, top);
      path.quadTo(w * 0.45, top, w * 0.55, mid);
      path.lineTo(w, mid);
      break;
    case 'highshelf':
      path.moveTo(0, mid);
      path.lineTo(w * 0.45, mid);
      path.quadTo(w * 0.55, top, w * 0.72, top);
      path.lineTo(w, top);
      break;
    case 'peaking':
      path.moveTo(0, mid);
      path.lineTo(w * 0.25, mid);
      path.quadTo(w * 0.5, top - h * 0.15, w * 0.75, mid);
      path.lineTo(w, mid);
      break;
  }

  return path;
}

export default function FilterIcon({
  kind,
  color,
  width = 26,
  height = 16,
}: FilterIconProps) {
  const path = useMemo(
    () => buildIconPath(kind, width, height),
    [kind, width, height]
  );

  return (
    <Canvas style={{ width, height }}>
      <Path
        path={path}
        style="stroke"
        strokeWidth={1.8}
        strokeCap="round"
        strokeJoin="round"
        color={color}
      />
    </Canvas>
  );
}

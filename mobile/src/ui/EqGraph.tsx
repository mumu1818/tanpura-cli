/**
 * The EQ display: grid, spectrum analyser, per-band curves, the summed
 * response, and eight draggable control points.
 *
 * Every curve is drawn from the same coefficient maths that configures the
 * audio graph, so what you see is literally what the filters are doing.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import {
  Canvas,
  Group,
  LinearGradient,
  Path,
  Skia,
  vec,
  type SkPath,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import {
  Band,
  bandMagnitudeDb,
  bandResponseDb,
  clampFrequency,
  clampGain,
  clampQ,
  compositeResponseDb,
  hasGain,
} from '../dsp/channelEq';
import {
  DB_TICKS,
  DB_VIEW_RANGE,
  FREQUENCY_MINOR_TICKS,
  FREQUENCY_TICKS,
  buildFrequencyAxis,
  dbToY,
  formatFrequency,
  frequencyToX,
  xToFrequency,
  yToDb,
} from '../dsp/scale';
import { colors, withAlpha, bandColor } from './theme';

/** Response samples across the graph; plenty for a smooth curve at any width. */
const CURVE_SAMPLES = 220;
/** Touch radius, in points, for grabbing a control point. */
const HIT_RADIUS = 40;
const HANDLE_RADIUS = 11;
const HANDLE_RADIUS_SELECTED = 14;

/** Frequency label box, and the closest two labels may sit without crowding. */
const AXIS_LABEL_WIDTH = 52;
const AXIS_LABEL_MIN_GAP = 56;

const FREQUENCY_AXIS = buildFrequencyAxis(CURVE_SAMPLES);

export interface EqGraphProps {
  bands: Band[];
  masterGain: number;
  selectedBandId: number;
  sampleRate: number;
  /** Latest analyser bins, or `null` when nothing is playing. */
  spectrum: Uint8Array | null;
  analyzerEnabled: boolean;
  bypassed: boolean;
  onSelectBand: (bandId: number) => void;
  onChangeBand: (bandId: number, patch: Partial<Band>) => void;
  onToggleBand: (bandId: number) => void;
}

/**
 * Where a band's control point sits vertically, as a fraction of its gain.
 *
 * Shelves reach only half their gain at the corner frequency, so their handle
 * rides the curve at `gain / 2` — the same place the drawn shelf passes through.
 */
const handleGainFactor = (band: Band): number =>
  band.kind === 'lowshelf' || band.kind === 'highshelf' ? 0.5 : 1;

function buildCurvePath(
  values: Float64Array,
  width: number,
  height: number
): SkPath {
  const path = Skia.Path.Make();
  const last = values.length - 1;
  const limit = DB_VIEW_RANGE * 1.6;

  for (let i = 0; i <= last; i += 1) {
    const x = (i / last) * width;
    const clamped = Math.min(Math.max(values[i], -limit), limit);
    const y = dbToY(clamped, height);
    if (i === 0) {
      path.moveTo(x, y);
    } else {
      path.lineTo(x, y);
    }
  }

  return path;
}

/** Same curve, closed back along the 0 dB line so it can be filled. */
function buildFilledCurvePath(
  values: Float64Array,
  width: number,
  height: number
): SkPath {
  const path = buildCurvePath(values, width, height);
  const zeroY = dbToY(0, height);
  path.lineTo(width, zeroY);
  path.lineTo(0, zeroY);
  path.close();
  return path;
}

/**
 * Turns analyser bins into a filled spectrum silhouette.
 *
 * Bins are linearly spaced but the axis is logarithmic, so each screen column
 * takes the loudest bin that falls inside it — the same peak-preserving
 * resampling a hardware analyser display uses.
 */
function buildSpectrumPath(
  spectrum: Uint8Array,
  sampleRate: number,
  width: number,
  height: number
): SkPath {
  const path = Skia.Path.Make();
  const nyquist = sampleRate / 2;
  const binCount = spectrum.length;
  const last = CURVE_SAMPLES - 1;

  path.moveTo(0, height);

  for (let i = 0; i <= last; i += 1) {
    const x = (i / last) * width;
    const lowHz = i === 0 ? 0 : (FREQUENCY_AXIS[i] + FREQUENCY_AXIS[i - 1]) / 2;
    const highHz =
      i === last
        ? nyquist
        : (FREQUENCY_AXIS[i] + FREQUENCY_AXIS[i + 1]) / 2;

    const startBin = Math.max(0, Math.floor((lowHz / nyquist) * binCount));
    const endBin = Math.min(
      binCount - 1,
      Math.max(startBin, Math.ceil((highHz / nyquist) * binCount) - 1)
    );

    let peak = 0;
    for (let bin = startBin; bin <= endBin; bin += 1) {
      if (spectrum[bin] > peak) {
        peak = spectrum[bin];
      }
    }

    path.lineTo(x, height * (1 - peak / 255));
  }

  path.lineTo(width, height);
  path.close();
  return path;
}

function buildGridPath(width: number, height: number): SkPath {
  const path = Skia.Path.Make();

  for (const hz of FREQUENCY_MINOR_TICKS) {
    const x = Math.round(frequencyToX(hz, width)) + 0.5;
    path.moveTo(x, 0);
    path.lineTo(x, height);
  }

  return path;
}

function buildMajorGridPath(width: number, height: number): SkPath {
  const path = Skia.Path.Make();

  for (const hz of FREQUENCY_TICKS) {
    const x = Math.round(frequencyToX(hz, width)) + 0.5;
    path.moveTo(x, 0);
    path.lineTo(x, height);
  }

  for (const db of DB_TICKS) {
    if (db === 0) {
      continue;
    }
    const y = Math.round(dbToY(db, height)) + 0.5;
    path.moveTo(0, y);
    path.lineTo(width, y);
  }

  return path;
}

interface DragState {
  bandId: number;
  startFrequency: number;
  startGain: number;
  startQ: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export default function EqGraph({
  bands,
  masterGain,
  selectedBandId,
  sampleRate,
  spectrum,
  analyzerEnabled,
  bypassed,
  onSelectBand,
  onChangeBand,
  onToggleBand,
}: EqGraphProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drag = useRef<DragState | null>(null);
  const pinchStartQ = useRef(1);

  const { width, height } = size;
  const ready = width > 0 && height > 0;

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    setSize((current) =>
      current.width === w && current.height === h ? current : { width: w, height: h }
    );
  }, []);

  const gridPath = useMemo(
    () => (ready ? buildGridPath(width, height) : null),
    [ready, width, height]
  );
  const majorGridPath = useMemo(
    () => (ready ? buildMajorGridPath(width, height) : null),
    [ready, width, height]
  );

  const bandPaths = useMemo(() => {
    if (!ready) {
      return [];
    }
    return bands.map((band) => {
      if (!band.enabled) {
        return null;
      }
      const response = bandResponseDb(band, FREQUENCY_AXIS, sampleRate);
      return {
        band,
        fill: buildFilledCurvePath(response, width, height),
        stroke: buildCurvePath(response, width, height),
      };
    });
  }, [bands, ready, width, height, sampleRate]);

  const compositePath = useMemo(() => {
    if (!ready) {
      return null;
    }
    const response = compositeResponseDb(
      bands,
      FREQUENCY_AXIS,
      sampleRate,
      masterGain
    );
    return buildCurvePath(response, width, height);
  }, [bands, masterGain, ready, width, height, sampleRate]);

  const spectrumPath = useMemo(() => {
    if (!ready || !analyzerEnabled || !spectrum) {
      return null;
    }
    return buildSpectrumPath(spectrum, sampleRate, width, height);
  }, [ready, analyzerEnabled, spectrum, sampleRate, width, height]);

  const handles = useMemo(() => {
    if (!ready) {
      return [];
    }
    // Bands parked at 20 Hz or 20 kHz sit exactly on the edge of the plot, so
    // hold their handles just inside it — otherwise half the target, and the
    // band number printed on it, would be clipped away.
    const inset = HANDLE_RADIUS_SELECTED + 2;
    return bands.map((band) => {
      const magnitude = band.enabled
        ? bandMagnitudeDb(band, band.frequency, sampleRate)
        : 0;
      return {
        band,
        x: Math.min(
          Math.max(frequencyToX(band.frequency, width), inset),
          Math.max(width - inset, inset)
        ),
        y: dbToY(band.enabled ? magnitude : 0, height),
      };
    });
  }, [bands, ready, width, height, sampleRate]);

  /**
   * Frequency labels that actually fit.
   *
   * The full Channel EQ ruler needs a desktop's width; on a phone the ticks
   * would run into each other, so drop any label that would crowd the last one
   * we kept.
   */
  const frequencyLabels = useMemo(() => {
    if (!ready) {
      return [];
    }
    const maxLeft = Math.max(width - AXIS_LABEL_WIDTH - 2, 2);
    const kept: { hz: number; left: number }[] = [];

    for (const hz of FREQUENCY_TICKS) {
      const left = Math.min(
        Math.max(frequencyToX(hz, width) - AXIS_LABEL_WIDTH / 2, 2),
        maxLeft
      );
      const previous = kept[kept.length - 1];
      if (previous && left - previous.left < AXIS_LABEL_MIN_GAP) {
        continue;
      }
      kept.push({ hz, left });
    }

    return kept;
  }, [ready, width]);

  const findNearestBand = useCallback(
    (x: number, y: number): number | null => {
      let bestId: number | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const handle of handles) {
        const distance = Math.hypot(handle.x - x, handle.y - y);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestId = handle.band.id;
        }
      }

      return bestDistance <= HIT_RADIUS ? bestId : null;
    },
    [handles]
  );

  const bandById = useCallback(
    (bandId: number) => bands.find((band) => band.id === bandId),
    [bands]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(0)
        .onBegin((event) => {
          const bandId = findNearestBand(event.x, event.y) ?? selectedBandId;
          const band = bandById(bandId);
          if (!band) {
            return;
          }
          onSelectBand(bandId);
          drag.current = {
            bandId,
            startFrequency: band.frequency,
            startGain: band.gain,
            startQ: band.q,
            startX: event.x,
            startY: event.y,
            moved: false,
          };
        })
        .onUpdate((event) => {
          const state = drag.current;
          if (!state || !ready) {
            return;
          }
          const band = bandById(state.bandId);
          if (!band) {
            return;
          }

          const dx = event.x - state.startX;
          const dy = event.y - state.startY;
          if (!state.moved && Math.hypot(dx, dy) > 3) {
            state.moved = true;
          }

          const patch: Partial<Band> = {
            frequency: clampFrequency(xToFrequency(event.x, width)),
          };

          if (hasGain(band.kind)) {
            patch.gain = clampGain(
              yToDb(event.y, height) / handleGainFactor(band)
            );
          } else {
            // Cut filters have no gain, so vertical travel shapes the corner
            // resonance instead — drag up for a sharper knee.
            patch.q = clampQ(state.startQ * Math.exp(-dy / 90));
          }

          onChangeBand(state.bandId, patch);
        })
        .onFinalize(() => {
          drag.current = null;
        }),
    [
      bandById,
      findNearestBand,
      height,
      onChangeBand,
      onSelectBand,
      ready,
      selectedBandId,
      width,
    ]
  );

  const doubleTapGesture = useMemo(
    () =>
      Gesture.Tap()
        .runOnJS(true)
        .numberOfTaps(2)
        .maxDistance(HIT_RADIUS)
        .onEnd((event) => {
          const bandId = findNearestBand(event.x, event.y);
          if (bandId === null) {
            return;
          }
          const band = bandById(bandId);
          if (!band) {
            return;
          }
          onSelectBand(bandId);
          onChangeBand(
            bandId,
            hasGain(band.kind) ? { gain: 0 } : { q: Math.SQRT1_2 }
          );
        }),
    [bandById, findNearestBand, onChangeBand, onSelectBand]
  );

  const longPressGesture = useMemo(
    () =>
      Gesture.LongPress()
        .runOnJS(true)
        .minDuration(500)
        .maxDistance(HIT_RADIUS)
        .onStart((event) => {
          const bandId = findNearestBand(event.x, event.y);
          if (bandId === null) {
            return;
          }
          onSelectBand(bandId);
          onToggleBand(bandId);
        }),
    [findNearestBand, onSelectBand, onToggleBand]
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .onBegin(() => {
          pinchStartQ.current = bandById(selectedBandId)?.q ?? 1;
        })
        .onUpdate((event) => {
          if (event.scale <= 0) {
            return;
          }
          // Spreading the fingers widens the band, which means a lower Q.
          onChangeBand(selectedBandId, {
            q: clampQ(pinchStartQ.current / event.scale),
          });
        }),
    [bandById, onChangeBand, selectedBandId]
  );

  const gesture = useMemo(
    () =>
      Gesture.Simultaneous(
        pinchGesture,
        Gesture.Exclusive(doubleTapGesture, longPressGesture, panGesture)
      ),
    [doubleTapGesture, longPressGesture, panGesture, pinchGesture]
  );

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.container} onLayout={onLayout}>
        {ready ? (
          <Canvas style={{ width, height }}>
            <Group>
              <Path path={backgroundRect(width, height)}>
                <LinearGradient
                  start={vec(0, 0)}
                  end={vec(0, height)}
                  colors={[colors.graphBackgroundTop, colors.graphBackground]}
                />
              </Path>
            </Group>

            {gridPath ? (
              <Path
                path={gridPath}
                style="stroke"
                strokeWidth={1}
                color={colors.gridMinor}
              />
            ) : null}
            {majorGridPath ? (
              <Path
                path={majorGridPath}
                style="stroke"
                strokeWidth={1}
                color={colors.gridMajor}
              />
            ) : null}
            <Path
              path={zeroLinePath(width, height)}
              style="stroke"
              strokeWidth={1}
              color={colors.gridZero}
            />

            {spectrumPath ? (
              <>
                <Path path={spectrumPath} color={colors.analyzer} />
                <Path
                  path={spectrumPath}
                  style="stroke"
                  strokeWidth={1}
                  color={colors.analyzerEdge}
                />
              </>
            ) : null}

            {bandPaths.map((entry) =>
              entry ? (
                <Group key={`band-${entry.band.id}`}>
                  <Path
                    path={entry.fill}
                    color={withAlpha(
                      bandColor(entry.band.id),
                      bypassed ? 0.06 : 0.18
                    )}
                  />
                  <Path
                    path={entry.stroke}
                    style="stroke"
                    strokeWidth={entry.band.id === selectedBandId ? 2 : 1.25}
                    color={withAlpha(
                      bandColor(entry.band.id),
                      bypassed ? 0.25 : entry.band.id === selectedBandId ? 0.95 : 0.6
                    )}
                  />
                </Group>
              ) : null
            )}

            {compositePath ? (
              <Path
                path={compositePath}
                style="stroke"
                strokeWidth={2.5}
                strokeCap="round"
                strokeJoin="round"
                color={bypassed ? colors.curveBypassed : colors.curve}
              />
            ) : null}

            {handles.map(({ band, x, y }) => {
              const selected = band.id === selectedBandId;
              const r = selected ? HANDLE_RADIUS_SELECTED : HANDLE_RADIUS;
              const tint = bandColor(band.id);

              return (
                <Group key={`handle-${band.id}`}>
                  {selected ? (
                    <Path
                      path={circlePath(x, y, r + 7)}
                      color={withAlpha(tint, 0.22)}
                    />
                  ) : null}
                  <Path
                    path={circlePath(x, y, r)}
                    color={band.enabled ? tint : withAlpha(tint, 0.2)}
                  />
                  <Path
                    path={circlePath(x, y, r)}
                    style="stroke"
                    strokeWidth={selected ? 2 : 1.25}
                    color={
                      band.enabled
                        ? 'rgba(255, 255, 255, 0.9)'
                        : withAlpha(tint, 0.6)
                    }
                  />
                </Group>
              );
            })}
          </Canvas>
        ) : null}

        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {handles.map(({ band, x, y }) => (
            <Text
              key={`label-${band.id}`}
              style={[
                styles.handleLabel,
                {
                  left: x - HANDLE_RADIUS_SELECTED,
                  top: y - 8,
                  width: HANDLE_RADIUS_SELECTED * 2,
                  color: band.enabled ? '#101014' : withAlpha('#FFFFFF', 0.45),
                },
              ]}
            >
              {band.id}
            </Text>
          ))}

          {frequencyLabels.map(({ hz, left }) => (
            <Text key={`freq-${hz}`} style={[styles.axisLabel, { left, bottom: 4 }]}>
              {formatFrequency(hz).replace(' ', '')}
            </Text>
          ))}

          {ready
            ? DB_TICKS.filter((db) => db !== 0).map((db) => (
                <Text
                  key={`db-${db}`}
                  style={[
                    styles.dbLabel,
                    {
                      // The outermost gridlines sit on the frame, so hold their
                      // labels just inside it rather than letting them clip.
                      top: Math.min(
                        Math.max(dbToY(db, height) - 7, 0),
                        Math.max(height - 14, 0)
                      ),
                      right: 4,
                    },
                  ]}
                >
                  {db > 0 ? `+${db}` : db}
                </Text>
              ))
            : null}
        </View>
      </View>
    </GestureDetector>
  );
}

function backgroundRect(width: number, height: number): SkPath {
  const path = Skia.Path.Make();
  path.addRect({ x: 0, y: 0, width, height });
  return path;
}

function zeroLinePath(width: number, height: number): SkPath {
  const path = Skia.Path.Make();
  const y = Math.round(dbToY(0, height)) + 0.5;
  path.moveTo(0, y);
  path.lineTo(width, y);
  return path;
}

function circlePath(cx: number, cy: number, r: number): SkPath {
  const path = Skia.Path.Make();
  path.addCircle(cx, cy, r);
  return path;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.graphBackground,
  },
  handleLabel: {
    position: 'absolute',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  axisLabel: {
    position: 'absolute',
    width: AXIS_LABEL_WIDTH,
    textAlign: 'center',
    fontSize: 10,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  dbLabel: {
    position: 'absolute',
    fontSize: 10,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});

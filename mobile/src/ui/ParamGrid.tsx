/**
 * The wide readout: all eight bands side by side, the way Channel EQ shows
 * them on a desktop. Used on tablets and on phones held in landscape.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Band,
  FREQ_MAX,
  FREQ_MIN,
  GAIN_MAX,
  GAIN_MIN,
  Q_MAX,
  Q_MIN,
  Slope,
  defaultBand,
  hasGain,
  hasSlope,
  isQActive,
} from '../dsp/channelEq';
import { formatFrequency, formatGain, formatQ } from '../dsp/scale';
import ParamField from './ParamField';
import SlopeField from './SlopeField';
import { BAND_KIND_SHORT } from './labels';
import { bandColor, colors, radius, spacing, withAlpha } from './theme';

interface ParamGridProps {
  bands: Band[];
  selectedBandId: number;
  onSelect: (bandId: number) => void;
  onToggle: (bandId: number) => void;
  onChange: (bandId: number, patch: Partial<Band>) => void;
}

const roundHz = (hz: number): number => Math.round(hz);
const roundGain = (db: number): number => Math.round(db * 10) / 10;
const roundQ = (q: number): number => Math.round(q * 100) / 100;

export default function ParamGrid({
  bands,
  selectedBandId,
  onSelect,
  onToggle,
  onChange,
}: ParamGridProps) {
  return (
    <View style={styles.row}>
      {bands.map((band) => {
        const tint = bandColor(band.id);
        const selected = band.id === selectedBandId;
        const factory = defaultBand(band.id);

        return (
          <View
            key={band.id}
            style={[
              styles.column,
              {
                borderColor: selected ? withAlpha(tint, 0.7) : colors.panelBorder,
                backgroundColor: selected ? withAlpha(tint, 0.07) : colors.panel,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: !band.enabled }}
              accessibilityLabel={`Band ${band.id}, ${band.kind}, ${
                band.enabled ? 'on' : 'off'
              }`}
              accessibilityHint="Double tap and hold to switch the band on or off"
              onPress={() => onSelect(band.id)}
              onLongPress={() => onToggle(band.id)}
              delayLongPress={400}
              style={styles.heading}
            >
              <View
                style={[
                  styles.chip,
                  {
                    backgroundColor: band.enabled
                      ? tint
                      : withAlpha(tint, 0.25),
                  },
                ]}
              >
                <Text style={styles.chipText}>{band.id}</Text>
              </View>
              <Text
                style={[
                  styles.kind,
                  { color: band.enabled ? colors.textSecondary : colors.textMuted },
                ]}
                numberOfLines={1}
              >
                {BAND_KIND_SHORT[band.kind]}
              </Text>
            </Pressable>

            <ParamField
              compact
              label="Freq"
              value={band.frequency}
              min={FREQ_MIN}
              max={FREQ_MAX}
              scale="log"
              tint={tint}
              format={formatFrequency}
              quantize={roundHz}
              onChange={(frequency) => onChange(band.id, { frequency })}
              onReset={() => onChange(band.id, { frequency: factory.frequency })}
            />

            {hasGain(band.kind) ? (
              <ParamField
                compact
                label="Gain"
                value={band.gain}
                min={GAIN_MIN}
                max={GAIN_MAX}
                scale="linear"
                tint={tint}
                format={formatGain}
                quantize={roundGain}
                onChange={(gain) => onChange(band.id, { gain })}
                onReset={() => onChange(band.id, { gain: 0 })}
              />
            ) : null}

            {hasSlope(band.kind) ? (
              <SlopeField
                compact
                value={band.slope}
                tint={tint}
                onChange={(slope: Slope) => onChange(band.id, { slope })}
              />
            ) : null}

            <ParamField
              compact
              label="Q"
              value={band.q}
              min={Q_MIN}
              max={Q_MAX}
              scale="log"
              tint={tint}
              format={formatQ}
              quantize={roundQ}
              disabled={!isQActive(band)}
              onChange={(q) => onChange(band.id, { q })}
              onReset={() => onChange(band.id, { q: factory.q })}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  column: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    color: '#101014',
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  kind: {
    flex: 1,
    fontSize: 10,
    fontWeight: '600',
  },
});

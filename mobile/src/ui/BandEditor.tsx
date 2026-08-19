/**
 * The compact editor: everything about the selected band, sized for a phone.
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
import { BAND_KIND_LABEL } from './labels';
import { bandColor, colors, radius, spacing, withAlpha } from './theme';

interface BandEditorProps {
  band: Band;
  onChange: (patch: Partial<Band>) => void;
  onToggle: () => void;
}

const roundHz = (hz: number): number => Math.round(hz);
const roundGain = (db: number): number => Math.round(db * 10) / 10;
const roundQ = (q: number): number => Math.round(q * 100) / 100;

export default function BandEditor({
  band,
  onChange,
  onToggle,
}: BandEditorProps) {
  const tint = bandColor(band.id);
  const factory = defaultBand(band.id);
  const qEnabled = isQActive(band);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: tint }]} />
        <Text style={styles.title}>
          Band {band.id}
          <Text style={styles.subtitle}>  {BAND_KIND_LABEL[band.kind]}</Text>
        </Text>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: band.enabled }}
          accessibilityLabel={`Band ${band.id} power`}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.power,
            {
              borderColor: band.enabled ? tint : colors.panelBorder,
              backgroundColor: band.enabled
                ? withAlpha(tint, 0.22)
                : colors.panel,
            },
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.powerText,
              { color: band.enabled ? tint : colors.textMuted },
            ]}
          >
            {band.enabled ? 'ON' : 'OFF'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.fields}>
        <ParamField
          label="Frequency"
          value={band.frequency}
          min={FREQ_MIN}
          max={FREQ_MAX}
          scale="log"
          tint={tint}
          format={formatFrequency}
          quantize={roundHz}
          onChange={(frequency) => onChange({ frequency })}
          onReset={() => onChange({ frequency: factory.frequency })}
        />

        {hasGain(band.kind) ? (
          <ParamField
            label="Gain"
            value={band.gain}
            min={GAIN_MIN}
            max={GAIN_MAX}
            scale="linear"
            tint={tint}
            format={formatGain}
            quantize={roundGain}
            onChange={(gain) => onChange({ gain })}
            onReset={() => onChange({ gain: 0 })}
          />
        ) : null}

        <ParamField
          label="Q"
          value={band.q}
          min={Q_MIN}
          max={Q_MAX}
          scale="log"
          tint={tint}
          format={formatQ}
          quantize={roundQ}
          disabled={!qEnabled}
          onChange={(q) => onChange({ q })}
          onReset={() => onChange({ q: factory.q })}
        />
      </View>

      {hasSlope(band.kind) ? (
        <SlopeField
          value={band.slope}
          tint={tint}
          onChange={(slope: Slope) => onChange({ slope })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  title: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  power: {
    minWidth: 58,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  powerText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  pressed: {
    opacity: 0.7,
  },
  fields: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});

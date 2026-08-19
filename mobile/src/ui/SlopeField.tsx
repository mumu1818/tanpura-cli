/**
 * Slope selector for the high-pass and low-pass bands.
 *
 * Wide layouts get every choice laid out at once; the compact form cycles
 * through them on tap, which is all the room a grid column allows.
 */

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SLOPES, Slope } from '../dsp/channelEq';
import { formatSlope } from '../dsp/scale';
import SegmentedControl from './SegmentedControl';
import { colors, radius, spacing, withAlpha } from './theme';

interface SlopeFieldProps {
  value: Slope;
  onChange: (slope: Slope) => void;
  tint?: string;
  compact?: boolean;
}

const nextSlope = (current: Slope): Slope =>
  SLOPES[(SLOPES.indexOf(current) + 1) % SLOPES.length];

export default function SlopeField({
  value,
  onChange,
  tint = colors.accent,
  compact = false,
}: SlopeFieldProps) {
  if (compact) {
    return (
      <View>
        <Text style={styles.labelCompact}>Slope</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Slope"
          accessibilityValue={{ text: formatSlope(value) }}
          accessibilityHint="Steps to the next slope"
          onPress={() => onChange(nextSlope(value))}
          style={({ pressed }) => [
            styles.compactButton,
            { borderColor: withAlpha(tint, 0.55) },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.compactText}>{value} dB/Oct</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Slope</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroller}
      >
        <SegmentedControl
          compact
          accessibilityLabel="Slope"
          value={String(value)}
          onChange={(next) => onChange(Number(next) as Slope)}
          options={SLOPES.map((slope) => ({
            value: String(slope),
            label: `${slope}`,
          }))}
          style={styles.segments}
        />
        <Text style={styles.unit}>dB/Oct</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  labelCompact: {
    color: colors.textSecondary,
    fontSize: 9,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  scroller: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  segments: {
    minWidth: 260,
  },
  unit: {
    color: colors.textMuted,
    fontSize: 11,
  },
  compactButton: {
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.panelRaised,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  compactText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.7,
  },
});

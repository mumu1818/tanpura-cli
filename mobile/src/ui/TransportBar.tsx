/**
 * Input selection and presets — what the EQ is listening to, and a few places
 * to start from.
 */

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SourceKind } from '../audio/EqEngine';
import { EqPreset } from '../state/presets';
import SegmentedControl from './SegmentedControl';
import { colors, radius, spacing, withAlpha } from './theme';

interface TransportBarProps {
  source: SourceKind;
  onSelectSource: (kind: SourceKind) => void;
  presets: EqPreset[];
  onApplyPreset: (preset: EqPreset) => void;
  error: string | null;
  compact: boolean;
}

const SOURCE_OPTIONS: { value: SourceKind; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'pink', label: 'Pink' },
  { value: 'white', label: 'White' },
  { value: 'sweep', label: 'Sweep' },
  { value: 'microphone', label: 'Mic' },
];

export default function TransportBar({
  source,
  onSelectSource,
  presets,
  onApplyPreset,
  error,
  compact,
}: TransportBarProps) {
  return (
    <View style={styles.container}>
      <View style={[styles.row, compact && styles.rowCompact]}>
        <View style={styles.sourceGroup}>
          <Text style={styles.label}>Input</Text>
          <SegmentedControl
            compact
            accessibilityLabel="Input source"
            value={source}
            onChange={onSelectSource}
            options={SOURCE_OPTIONS}
          />
        </View>

        <View style={styles.presetGroup}>
          <Text style={styles.label}>Presets</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presets}
          >
            {presets.map((preset) => (
              <Pressable
                key={preset.id}
                accessibilityRole="button"
                accessibilityLabel={`Apply ${preset.name} preset`}
                onPress={() => onApplyPreset(preset)}
                style={({ pressed }) => [
                  styles.preset,
                  pressed && styles.presetPressed,
                ]}
              >
                <Text style={styles.presetText}>{preset.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>

      {source === 'microphone' ? (
        <Text style={styles.hint}>
          Live input is monitored through the speakers — use headphones to avoid
          feedback.
        </Text>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.lg,
  },
  rowCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  sourceGroup: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 280,
  },
  presetGroup: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  presets: {
    gap: spacing.xs,
    paddingRight: spacing.sm,
  },
  preset: {
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetPressed: {
    backgroundColor: withAlpha(colors.accent, 0.2),
  },
  presetText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  hint: {
    color: colors.textMuted,
    fontSize: 11,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
  },
});

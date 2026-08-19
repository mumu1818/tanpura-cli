/**
 * The strip above the graph: plug-in name, bypass, analyser controls and the
 * master output trim.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  EqState,
  MASTER_GAIN_MAX,
  MASTER_GAIN_MIN,
} from '../dsp/channelEq';
import { formatGain } from '../dsp/scale';
import ParamField from './ParamField';
import SegmentedControl from './SegmentedControl';
import { colors, radius, spacing, withAlpha } from './theme';

interface HeaderBarProps {
  eq: EqState;
  compact: boolean;
  onToggleBypass: () => void;
  onSetAnalyzerEnabled: (enabled: boolean) => void;
  onSetAnalyzerMode: (mode: 'pre' | 'post') => void;
  onSetMasterGain: (db: number) => void;
}

const roundGain = (db: number): number => Math.round(db * 10) / 10;

export default function HeaderBar({
  eq,
  compact,
  onToggleBypass,
  onSetAnalyzerEnabled,
  onSetAnalyzerMode,
  onSetMasterGain,
}: HeaderBarProps) {
  const analyzer = (
    <View style={styles.analyzerGroup}>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: eq.analyzerEnabled }}
        accessibilityLabel="Analyzer"
        onPress={() => onSetAnalyzerEnabled(!eq.analyzerEnabled)}
        style={({ pressed }) => [
          styles.toggle,
          eq.analyzerEnabled && styles.toggleOn,
          pressed && styles.pressed,
        ]}
      >
        <Text
          style={[styles.toggleText, eq.analyzerEnabled && styles.toggleTextOn]}
        >
          Analyzer
        </Text>
      </Pressable>

      <SegmentedControl
        compact
        accessibilityLabel="Analyzer position"
        style={styles.prePost}
        value={eq.analyzerMode}
        onChange={onSetAnalyzerMode}
        options={[
          { value: 'pre', label: 'Pre' },
          { value: 'post', label: 'Post' },
        ]}
      />
    </View>
  );

  const master = (
    <View style={compact ? styles.masterCompact : styles.master}>
      <ParamField
        compact={compact}
        label="Master Gain"
        value={eq.masterGain}
        min={MASTER_GAIN_MIN}
        max={MASTER_GAIN_MAX}
        scale="linear"
        format={formatGain}
        quantize={roundGain}
        onChange={onSetMasterGain}
        onReset={() => onSetMasterGain(0)}
      />
    </View>
  );

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Channel EQ</Text>
        <Text style={styles.subtitle}>8 Band</Text>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: !eq.bypassed }}
          accessibilityLabel="EQ enabled"
          onPress={onToggleBypass}
          style={({ pressed }) => [
            styles.power,
            !eq.bypassed && styles.powerOn,
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={[styles.powerText, !eq.bypassed && styles.powerTextOn]}
          >
            {eq.bypassed ? 'BYPASSED' : 'ON'}
          </Text>
        </Pressable>
      </View>

      {compact ? (
        <View style={styles.compactRow}>
          {analyzer}
          {master}
        </View>
      ) : (
        <>
          {analyzer}
          {master}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.lg,
  },
  containerCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexGrow: 1,
    flexShrink: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  subtitle: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  analyzerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  prePost: {
    width: 116,
  },
  master: {
    width: 190,
  },
  masterCompact: {
    flex: 1,
    minWidth: 120,
  },
  toggle: {
    height: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOn: {
    borderColor: withAlpha(colors.accent, 0.8),
    backgroundColor: colors.accentDim,
  },
  toggleText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  toggleTextOn: {
    color: colors.textPrimary,
  },
  power: {
    minWidth: 78,
    height: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  powerOn: {
    borderColor: withAlpha(colors.accent, 0.8),
    backgroundColor: colors.accentDim,
  },
  powerText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  powerTextOn: {
    color: colors.accent,
  },
  pressed: {
    opacity: 0.7,
  },
});

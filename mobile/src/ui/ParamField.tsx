/**
 * A numeric parameter readout you drag sideways to change, the touch
 * equivalent of dragging a value field in Channel EQ.
 *
 * Nudge buttons sit either side for the last decibel of precision, and a
 * double tap returns the parameter to its default.
 */

import { useCallback, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { colors, radius, spacing, withAlpha } from './theme';

export type ParamScale = 'log' | 'linear';

export interface ParamFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  scale: ParamScale;
  format: (value: number) => string;
  onChange: (value: number) => void;
  /** Applied to every produced value; use it to round to a sensible step. */
  quantize?: (value: number) => number;
  onReset?: () => void;
  tint?: string;
  disabled?: boolean;
  /** Hides the nudge buttons, for the dense tablet grid. */
  compact?: boolean;
}

/** Points of horizontal travel that sweep the parameter's whole range. */
const FULL_SWEEP_PX = 340;
const NUDGE_RATIO = 0.01;

const toRatio = (
  value: number,
  min: number,
  max: number,
  scale: ParamScale
): number => {
  if (scale === 'log') {
    const lo = Math.log(min);
    return (Math.log(Math.max(value, min)) - lo) / (Math.log(max) - lo);
  }
  return (value - min) / (max - min);
};

const fromRatio = (
  ratio: number,
  min: number,
  max: number,
  scale: ParamScale
): number => {
  const clamped = Math.min(Math.max(ratio, 0), 1);
  if (scale === 'log') {
    const lo = Math.log(min);
    return Math.exp(lo + clamped * (Math.log(max) - lo));
  }
  return min + clamped * (max - min);
};

export default function ParamField({
  label,
  value,
  min,
  max,
  scale,
  format,
  onChange,
  quantize,
  onReset,
  tint = colors.accent,
  disabled = false,
  compact = false,
}: ParamFieldProps) {
  const startRatio = useRef(0);

  const emit = useCallback(
    (ratio: number) => {
      const next = fromRatio(ratio, min, max, scale);
      onChange(quantize ? quantize(next) : next);
    },
    [max, min, onChange, quantize, scale]
  );

  const nudge = useCallback(
    (direction: 1 | -1) => {
      if (disabled) {
        return;
      }
      emit(toRatio(value, min, max, scale) + direction * NUDGE_RATIO);
    },
    [disabled, emit, max, min, scale, value]
  );

  const gesture = useMemo(
    () =>
      Gesture.Race(
        Gesture.Pan()
          .runOnJS(true)
          .enabled(!disabled)
          .minDistance(2)
          .onBegin(() => {
            startRatio.current = toRatio(value, min, max, scale);
          })
          .onUpdate((event) => {
            emit(startRatio.current + event.translationX / FULL_SWEEP_PX);
          }),
        Gesture.Tap()
          .runOnJS(true)
          .enabled(!disabled && onReset !== undefined)
          .numberOfTaps(2)
          .onEnd(() => onReset?.())
      ),
    [disabled, emit, max, min, onReset, scale, value]
  );

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>

      <View style={styles.row}>
        {!compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Decrease ${label}`}
            disabled={disabled}
            onPress={() => nudge(-1)}
            style={({ pressed }) => [
              styles.nudge,
              pressed && styles.nudgePressed,
              disabled && styles.disabled,
            ]}
          >
            <Text style={styles.nudgeText}>−</Text>
          </Pressable>
        ) : null}

        <GestureDetector gesture={gesture}>
          <View
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityValue={{ text: format(value) }}
            style={[
              styles.value,
              compact && styles.valueCompact,
              disabled && styles.disabled,
              { borderColor: disabled ? colors.panelBorder : withAlpha(tint, 0.55) },
            ]}
          >
            <Text
              style={[
                styles.valueText,
                compact && styles.valueTextCompact,
                disabled && styles.valueTextDisabled,
              ]}
              numberOfLines={1}
            >
              {format(value)}
            </Text>
          </View>
        </GestureDetector>

        {!compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Increase ${label}`}
            disabled={disabled}
            onPress={() => nudge(1)}
            style={({ pressed }) => [
              styles.nudge,
              pressed && styles.nudgePressed,
              disabled && styles.disabled,
            ]}
          >
            <Text style={styles.nudgeText}>+</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  containerCompact: {
    flex: 0,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  labelCompact: {
    fontSize: 9,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  value: {
    flex: 1,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.panelRaised,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  valueCompact: {
    height: 30,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs,
  },
  valueText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  valueTextCompact: {
    fontSize: 11,
  },
  valueTextDisabled: {
    color: colors.textMuted,
  },
  nudge: {
    width: 36,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.panelRaised,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgePressed: {
    backgroundColor: colors.accentDim,
  },
  nudgeText: {
    color: colors.textPrimary,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.4,
  },
});

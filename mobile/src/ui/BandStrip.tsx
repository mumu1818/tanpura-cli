/**
 * The row of eight band buttons above the graph.
 *
 * Each button carries the band's number and the glyph for its filter shape,
 * lit in the band's colour when it is switched on.
 */

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Band } from '../dsp/channelEq';
import FilterIcon from './FilterIcon';
import { bandColor, colors, radius, spacing, withAlpha } from './theme';

interface BandStripProps {
  bands: Band[];
  selectedBandId: number;
  onSelect: (bandId: number) => void;
  onToggle: (bandId: number) => void;
  /** Lets the strip scroll sideways when the screen is too narrow for eight. */
  scrollable?: boolean;
}

export default function BandStrip({
  bands,
  selectedBandId,
  onSelect,
  onToggle,
  scrollable = false,
}: BandStripProps) {
  const buttons = bands.map((band) => {
    const selected = band.id === selectedBandId;
    const tint = bandColor(band.id);

    return (
      <Pressable
        key={band.id}
        accessibilityRole="button"
        accessibilityState={{ selected, disabled: !band.enabled }}
        accessibilityLabel={`Band ${band.id}, ${band.kind}, ${
          band.enabled ? 'on' : 'off'
        }`}
        accessibilityHint="Double tap and hold to switch the band on or off"
        onPress={() => onSelect(band.id)}
        onLongPress={() => onToggle(band.id)}
        delayLongPress={400}
        style={({ pressed }) => [
          styles.button,
          scrollable ? styles.buttonFixed : styles.buttonFlex,
          {
            borderColor: selected ? tint : colors.panelBorder,
            backgroundColor: band.enabled
              ? withAlpha(tint, selected ? 0.24 : 0.12)
              : colors.panel,
          },
          pressed && styles.buttonPressed,
        ]}
      >
        <FilterIcon
          kind={band.kind}
          color={band.enabled ? tint : colors.textMuted}
        />
        <Text
          style={[
            styles.number,
            { color: band.enabled ? tint : colors.textMuted },
          ]}
        >
          {band.id}
        </Text>
      </Pressable>
    );
  });

  if (!scrollable) {
    return <View style={styles.row}>{buttons}</View>;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      {buttons}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  scrollContent: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  button: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  buttonFlex: {
    flex: 1,
  },
  buttonFixed: {
    width: 56,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  number: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
});

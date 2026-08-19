/**
 * Tanpura EQ — an eight-band Channel EQ for phones and tablets, built on
 * `react-native-audio-api`.
 */

import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import BandEditor from './src/ui/BandEditor';
import BandStrip from './src/ui/BandStrip';
import EqGraph from './src/ui/EqGraph';
import HeaderBar from './src/ui/HeaderBar';
import ParamGrid from './src/ui/ParamGrid';
import TransportBar from './src/ui/TransportBar';
import { useLayoutMode } from './src/ui/useLayoutMode';
import { colors, radius, spacing } from './src/ui/theme';
import { useEqController } from './src/state/useEqController';

function ChannelEqScreen() {
  const insets = useSafeAreaInsets();
  const layout = useLayoutMode();
  const controller = useEqController();

  const {
    eq,
    selectedBand,
    selectedBandId,
    source,
    spectrum,
    sampleRate,
    ready,
    error,
    selectBand,
    updateBand,
    toggleBand,
    setMasterGain,
    setAnalyzerEnabled,
    setAnalyzerMode,
    setBypassed,
    selectSource,
    applyPreset,
    presets,
  } = controller;

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + spacing.sm,
          paddingBottom: insets.bottom + spacing.sm,
          paddingLeft: Math.max(insets.left, spacing.md),
          paddingRight: Math.max(insets.right, spacing.md),
        },
      ]}
    >
      <HeaderBar
        eq={eq}
        compact={!layout.isTablet}
        onToggleBypass={() => setBypassed(!eq.bypassed)}
        onSetAnalyzerEnabled={setAnalyzerEnabled}
        onSetAnalyzerMode={setAnalyzerMode}
        onSetMasterGain={setMasterGain}
      />

      <BandStrip
        bands={eq.bands}
        selectedBandId={selectedBandId}
        onSelect={selectBand}
        onToggle={toggleBand}
        scrollable={layout.width < 380}
      />

      <View style={styles.graph}>
        <EqGraph
          bands={eq.bands}
          masterGain={eq.masterGain}
          selectedBandId={selectedBandId}
          sampleRate={sampleRate}
          spectrum={spectrum}
          analyzerEnabled={eq.analyzerEnabled}
          bypassed={eq.bypassed}
          onSelectBand={selectBand}
          onChangeBand={updateBand}
          onToggleBand={toggleBand}
        />

        {!ready ? (
          <View style={styles.loading} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Starting audio engine…</Text>
          </View>
        ) : null}
      </View>

      {layout.isTablet ? (
        <ParamGrid
          bands={eq.bands}
          selectedBandId={selectedBandId}
          onSelect={selectBand}
          onToggle={toggleBand}
          onChange={updateBand}
        />
      ) : (
        <BandEditor
          band={selectedBand}
          onChange={(patch) => updateBand(selectedBandId, patch)}
          onToggle={() => toggleBand(selectedBandId)}
        />
      )}

      <TransportBar
        source={source}
        onSelectSource={selectSource}
        presets={presets}
        onApplyPreset={applyPreset}
        error={error}
        compact={!layout.isTablet}
      />
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <ChannelEqScreen />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.appBackground,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.appBackground,
    gap: spacing.md,
  },
  graph: {
    flex: 1,
    minHeight: 180,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    overflow: 'hidden',
  },
  loading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(8, 8, 10, 0.7)',
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
});

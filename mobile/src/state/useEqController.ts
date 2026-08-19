/**
 * Owns the EQ state and keeps the audio graph in step with it.
 *
 * The React state is the single source of truth; every mutation flows through
 * here so the graph, the readouts and the filters can never disagree.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { EqEngine, SourceKind } from '../audio/EqEngine';
import {
  Band,
  EqState,
  clampFrequency,
  clampGain,
  clampQ,
  createDefaultEqState,
  MASTER_GAIN_MAX,
  MASTER_GAIN_MIN,
  clamp,
} from '../dsp/channelEq';
import { EqPreset, PRESETS } from './presets';

/** Analyser refresh rate; fast enough to look live, cheap enough to ignore. */
const ANALYSER_INTERVAL_MS = 33;

export interface EqController {
  eq: EqState;
  selectedBandId: number;
  selectedBand: Band;
  source: SourceKind;
  spectrum: Uint8Array | null;
  sampleRate: number;
  ready: boolean;
  error: string | null;
  selectBand: (bandId: number) => void;
  updateBand: (bandId: number, patch: Partial<Band>) => void;
  toggleBand: (bandId: number) => void;
  setMasterGain: (db: number) => void;
  setAnalyzerEnabled: (enabled: boolean) => void;
  setAnalyzerMode: (mode: 'pre' | 'post') => void;
  setBypassed: (bypassed: boolean) => void;
  selectSource: (kind: SourceKind) => void;
  applyPreset: (preset: EqPreset) => void;
  presets: EqPreset[];
}

/** Clamps an incoming patch so no control can leave its documented range. */
function sanitizePatch(patch: Partial<Band>): Partial<Band> {
  const next: Partial<Band> = { ...patch };
  if (next.frequency !== undefined) {
    next.frequency = clampFrequency(next.frequency);
  }
  if (next.gain !== undefined) {
    next.gain = clampGain(next.gain);
  }
  if (next.q !== undefined) {
    next.q = clampQ(next.q);
  }
  return next;
}

export function useEqController(): EqController {
  const [eq, setEq] = useState<EqState>(createDefaultEqState);
  const [selectedBandId, setSelectedBandId] = useState(3);
  const [source, setSource] = useState<SourceKind>('off');
  const [spectrum, setSpectrum] = useState<Uint8Array | null>(null);
  const [sampleRate, setSampleRate] = useState(48000);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const engineRef = useRef<EqEngine | null>(null);
  if (engineRef.current === null) {
    engineRef.current = new EqEngine();
  }
  const engine = engineRef.current;

  // Bring the audio graph up once, and tear it down with the screen.
  useEffect(() => {
    let cancelled = false;

    engine
      .init(eq.bands, eq.masterGain)
      .then(() => {
        if (cancelled) {
          return;
        }
        setSampleRate(engine.sampleRate);
        setReady(true);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      });

    return () => {
      cancelled = true;
      void engine.dispose();
    };
    // The engine is created once and owns its own lifecycle from here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready) {
      engine.setBands(eq.bands);
    }
  }, [engine, eq.bands, ready]);

  useEffect(() => {
    if (ready) {
      engine.setMasterGain(eq.masterGain);
    }
  }, [engine, eq.masterGain, ready]);

  useEffect(() => {
    if (ready) {
      engine.setBypassed(eq.bypassed);
    }
  }, [engine, eq.bypassed, ready]);

  // Poll the analyser only while there is something to look at.
  useEffect(() => {
    if (!ready || !eq.analyzerEnabled || source === 'off') {
      setSpectrum(null);
      return;
    }

    const timer = setInterval(() => {
      const bins = engine.readSpectrum(eq.analyzerMode);
      // The engine hands back a reused buffer, so copy before handing it to
      // React — otherwise every render would see the same mutating array.
      setSpectrum(bins ? Uint8Array.from(bins) : null);
    }, ANALYSER_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [engine, eq.analyzerEnabled, eq.analyzerMode, ready, source]);

  const updateBand = useCallback((bandId: number, patch: Partial<Band>) => {
    const sanitized = sanitizePatch(patch);
    setEq((current) => ({
      ...current,
      bands: current.bands.map((band) =>
        band.id === bandId ? { ...band, ...sanitized } : band
      ),
    }));
  }, []);

  const toggleBand = useCallback((bandId: number) => {
    setEq((current) => ({
      ...current,
      bands: current.bands.map((band) =>
        band.id === bandId ? { ...band, enabled: !band.enabled } : band
      ),
    }));
  }, []);

  const setMasterGain = useCallback((db: number) => {
    setEq((current) => ({
      ...current,
      masterGain: clamp(db, MASTER_GAIN_MIN, MASTER_GAIN_MAX),
    }));
  }, []);

  const setAnalyzerEnabled = useCallback((enabled: boolean) => {
    setEq((current) => ({ ...current, analyzerEnabled: enabled }));
  }, []);

  const setAnalyzerMode = useCallback((mode: 'pre' | 'post') => {
    setEq((current) => ({ ...current, analyzerMode: mode }));
  }, []);

  const setBypassed = useCallback((bypassed: boolean) => {
    setEq((current) => ({ ...current, bypassed }));
  }, []);

  const selectSource = useCallback(
    (kind: SourceKind) => {
      setError(null);
      setSource(kind);
      engine.setSource(kind).catch((cause: unknown) => {
        setSource('off');
        setError(cause instanceof Error ? cause.message : String(cause));
      });
    },
    [engine]
  );

  const applyPreset = useCallback((preset: EqPreset) => {
    setEq((current) => ({
      ...current,
      masterGain: preset.masterGain ?? 0,
      bands: current.bands.map((band) => {
        const override = preset.bands[band.id];
        return override ? { ...band, ...override } : { ...band };
      }),
    }));
  }, []);

  const selectedBand = useMemo(
    () => eq.bands.find((band) => band.id === selectedBandId) ?? eq.bands[0],
    [eq.bands, selectedBandId]
  );

  return {
    eq,
    selectedBandId,
    selectedBand,
    source,
    spectrum,
    sampleRate,
    ready,
    error,
    selectBand: setSelectedBandId,
    updateBand,
    toggleBand,
    setMasterGain,
    setAnalyzerEnabled,
    setAnalyzerMode,
    setBypassed,
    selectSource,
    applyPreset,
    presets: PRESETS,
  };
}

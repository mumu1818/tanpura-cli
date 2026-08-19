/**
 * The audio side of the Channel EQ: an eight-band filter chain built on
 * `react-native-audio-api`, with a spectrum analyser tapped either side of it.
 *
 * Signal flow:
 *
 *     source -> input -> preAnalyser -> [band sections] -> master -> postAnalyser -> out
 *
 * Both analysers sit in the signal path so they are always being pulled; the
 * pre/post switch only decides which one the display reads.
 */

import {
  AnalyserNode,
  AudioBufferSourceNode,
  AudioContext,
  AudioManager,
  AudioNode,
  AudioRecorder,
  BiquadFilterNode,
  GainNode,
  RecorderAdapterNode,
} from 'react-native-audio-api';

import { onePoleCoefficients } from '../dsp/biquad';
import { Band, FilterSection, bandSections } from '../dsp/channelEq';
import { GeneratedSource, createSourceBuffer } from './sources';

export type SourceKind = GeneratedSource | 'microphone' | 'off';

/** Analyser resolution; 2048 bins give a smooth curve without much cost. */
const FFT_SIZE = 2048;
const ANALYSER_MIN_DB = -90;
const ANALYSER_MAX_DB = -10;
const ANALYSER_SMOOTHING = 0.8;

/** Time constant for parameter ramps, short enough to feel instant. */
const PARAM_GLIDE = 0.012;

/**
 * How long structural rebuilds are held back while a control is moving.
 *
 * Frequency, gain and Q are automated on live nodes, but first-order sections
 * are `IIRFilterNode`s whose coefficients are fixed at construction, so the odd
 * slopes (6, 18 and 30 dB/Oct) have to swap a node out to retune. Coalescing
 * those swaps keeps a drag from re-patching the graph on every frame.
 */
const REBUILD_DEBOUNCE_MS = 60;

type FilterNode = BiquadFilterNode | AudioNode;

interface BandNodes {
  sections: FilterSection[];
  nodes: FilterNode[];
}

export interface EngineStatus {
  running: boolean;
  source: SourceKind;
  sampleRate: number;
  microphoneDenied: boolean;
  error: string | null;
}

/**
 * Structural fingerprint of a band — everything that changes the *shape* of the
 * cascade rather than a value inside it. One-pole sections are retuned by
 * replacement, so their frequency counts as structure.
 */
function bandSignature(band: Band): string {
  const sections = bandSections(band);
  return sections
    .map((section) =>
      section.form === 'onepole'
        ? `1p:${section.type}:${section.frequency.toFixed(2)}`
        : `bq:${section.type}`
    )
    .join(',');
}

export class EqEngine {
  private context: AudioContext | null = null;
  private input: GainNode | null = null;
  private preAnalyser: AnalyserNode | null = null;
  private postAnalyser: AnalyserNode | null = null;
  private master: GainNode | null = null;

  private bandNodes: BandNodes[] = [];
  private signature = '';

  private bufferSource: AudioBufferSourceNode | null = null;
  private recorder: AudioRecorder | null = null;
  private recorderAdapter: RecorderAdapterNode | null = null;

  private bands: Band[] = [];
  private masterGainDb = 0;
  private bypassed = false;
  private source: SourceKind = 'off';
  private microphoneDenied = false;
  private lastError: string | null = null;
  private rebuildTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly analyserBins = new Uint8Array(FFT_SIZE / 2);

  get sampleRate(): number {
    return this.context?.sampleRate ?? 48000;
  }

  get status(): EngineStatus {
    return {
      running: this.source !== 'off',
      source: this.source,
      sampleRate: this.sampleRate,
      microphoneDenied: this.microphoneDenied,
      error: this.lastError,
    };
  }

  /**
   * Creates the audio context and the fixed parts of the graph.
   *
   * Safe to call repeatedly; only the first call does any work.
   */
  async init(bands: Band[], masterGainDb: number): Promise<void> {
    if (this.context) {
      return;
    }

    AudioManager.setAudioSessionOptions({
      iosCategory: 'playback',
      iosMode: 'default',
      iosOptions: ['allowBluetoothA2DP', 'allowAirPlay', 'defaultToSpeaker'],
    });
    await AudioManager.setAudioSessionActivity(true);

    const context = new AudioContext();
    this.context = context;

    this.input = context.createGain();
    this.master = context.createGain();
    this.preAnalyser = this.createAnalyser(context);
    this.postAnalyser = this.createAnalyser(context);

    this.input.connect(this.preAnalyser);
    this.master.connect(this.postAnalyser);
    this.postAnalyser.connect(context.destination);

    this.bands = bands.map((band) => ({ ...band }));
    this.masterGainDb = masterGainDb;
    this.master.gain.value = this.bypassed ? 1 : dbToGain(masterGainDb);

    this.rebuildChain();
  }

  private createAnalyser(context: AudioContext): AnalyserNode {
    const analyser = context.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.minDecibels = ANALYSER_MIN_DB;
    analyser.maxDecibels = ANALYSER_MAX_DB;
    analyser.smoothingTimeConstant = ANALYSER_SMOOTHING;
    return analyser;
  }

  /**
   * Pushes the current band values into the graph.
   *
   * Values that live nodes can absorb are ramped in place; anything that
   * changes the cascade's shape triggers a (debounced) rebuild.
   */
  setBands(bands: Band[]): void {
    this.bands = bands.map((band) => ({ ...band }));

    if (!this.context) {
      return;
    }

    if (this.currentSignature() !== this.signature) {
      this.scheduleRebuild();
      // Fall through: the surviving nodes still take their new values now, so
      // the audible change is not held back by the debounce.
    }

    this.applyBandParameters();
  }

  setMasterGain(db: number): void {
    this.masterGainDb = db;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(
        this.bypassed ? 1 : dbToGain(db),
        this.context.currentTime,
        PARAM_GLIDE
      );
    }
  }

  setBypassed(bypassed: boolean): void {
    if (this.bypassed === bypassed) {
      return;
    }
    this.bypassed = bypassed;
    this.rebuildChain();
    this.setMasterGain(this.masterGainDb);
  }

  private currentSignature(): string {
    return `${this.bypassed ? 'bypass' : 'active'}|${this.bands
      .map(bandSignature)
      .join('|')}`;
  }

  private scheduleRebuild(): void {
    if (this.rebuildTimer !== null) {
      return;
    }
    this.rebuildTimer = setTimeout(() => {
      this.rebuildTimer = null;
      if (this.currentSignature() !== this.signature) {
        this.rebuildChain();
      }
    }, REBUILD_DEBOUNCE_MS);
  }

  /** Tears the filter cascade down and re-patches it from the current bands. */
  private rebuildChain(): void {
    const context = this.context;
    const preAnalyser = this.preAnalyser;
    const master = this.master;
    if (!context || !preAnalyser || !master) {
      return;
    }

    preAnalyser.disconnect();
    for (const band of this.bandNodes) {
      for (const node of band.nodes) {
        node.disconnect();
      }
    }
    this.bandNodes = [];

    let tail: AudioNode = preAnalyser;

    if (!this.bypassed) {
      for (const band of this.bands) {
        const sections = bandSections(band);
        const nodes = sections.map((section) =>
          this.createSectionNode(context, section)
        );

        for (const node of nodes) {
          tail.connect(node);
          tail = node;
        }

        this.bandNodes.push({ sections, nodes });
      }
    }

    tail.connect(master);
    this.signature = this.currentSignature();
  }

  private createSectionNode(
    context: AudioContext,
    section: FilterSection
  ): FilterNode {
    if (section.form === 'biquad') {
      const node = context.createBiquadFilter();
      node.type = section.type;
      node.frequency.value = section.frequency;
      node.Q.value = section.q;
      node.gain.value = section.gain;
      return node;
    }

    // Shares the coefficient maths with the curve renderer, so the node and
    // the drawn response can never drift apart.
    const { feedforward, feedback } = onePoleCoefficients(
      section.type,
      section.frequency,
      context.sampleRate
    );
    return context.createIIRFilter([...feedforward], [...feedback]);
  }

  /** Ramps live filter parameters to the values held in `this.bands`. */
  private applyBandParameters(): void {
    const context = this.context;
    if (!context || this.bypassed) {
      return;
    }

    const now = context.currentTime;

    this.bands.forEach((band, bandIndex) => {
      const entry = this.bandNodes[bandIndex];
      if (!entry) {
        return;
      }

      const sections = bandSections(band);
      sections.forEach((section, sectionIndex) => {
        const node = entry.nodes[sectionIndex];
        const previous = entry.sections[sectionIndex];

        // Skip anything the rebuild has not caught up with yet.
        if (
          !node ||
          !previous ||
          previous.form !== section.form ||
          section.form !== 'biquad' ||
          !(node instanceof BiquadFilterNode)
        ) {
          return;
        }

        node.frequency.setTargetAtTime(section.frequency, now, PARAM_GLIDE);
        node.Q.setTargetAtTime(section.q, now, PARAM_GLIDE);
        node.gain.setTargetAtTime(section.gain, now, PARAM_GLIDE);
        entry.sections[sectionIndex] = section;
      });
    });
  }

  /** Switches the input signal, tearing down whatever was playing before. */
  async setSource(kind: SourceKind): Promise<void> {
    if (!this.context || !this.input) {
      return;
    }

    await this.stopSource();
    this.lastError = null;

    if (kind === 'off') {
      this.source = 'off';
      return;
    }

    try {
      if (kind === 'microphone') {
        await this.startMicrophone();
      } else {
        this.startGeneratedSource(kind);
      }
      this.source = kind;
      await this.context.resume();
    } catch (error) {
      this.source = 'off';
      this.lastError = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  private startGeneratedSource(kind: GeneratedSource): void {
    const context = this.context;
    const input = this.input;
    if (!context || !input) {
      return;
    }

    const node = context.createBufferSource();
    node.buffer = createSourceBuffer(context, kind);
    node.loop = true;
    node.connect(input);
    node.start(context.currentTime);
    this.bufferSource = node;
  }

  private async startMicrophone(): Promise<void> {
    const context = this.context;
    const input = this.input;
    if (!context || !input) {
      return;
    }

    const permission = await AudioManager.requestRecordingPermissions();
    if (permission !== 'Granted') {
      this.microphoneDenied = true;
      throw new Error('Microphone permission was not granted.');
    }
    this.microphoneDenied = false;

    // Recording and monitoring at once needs the combined session category.
    AudioManager.setAudioSessionOptions({
      iosCategory: 'playAndRecord',
      iosMode: 'measurement',
      iosOptions: ['defaultToSpeaker', 'allowBluetoothA2DP'],
    });
    await AudioManager.setAudioSessionActivity(true);

    const adapter = context.createRecorderAdapter();
    const recorder = new AudioRecorder();
    recorder.connect(adapter);
    adapter.connect(input);

    const result = await recorder.start();
    if (result.status === 'error') {
      adapter.disconnect();
      throw new Error(result.message);
    }

    this.recorder = recorder;
    this.recorderAdapter = adapter;
  }

  private async stopSource(): Promise<void> {
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
      } catch {
        // Already stopped; nothing to unwind.
      }
      this.bufferSource.disconnect();
      this.bufferSource = null;
    }

    if (this.recorder) {
      try {
        await this.recorder.stop();
      } catch {
        // The recorder may already have been torn down by the system.
      }
      this.recorder.disconnect();
      this.recorder = null;
    }

    if (this.recorderAdapter) {
      this.recorderAdapter.disconnect();
      this.recorderAdapter = null;
    }

    if (this.source === 'microphone') {
      AudioManager.setAudioSessionOptions({
        iosCategory: 'playback',
        iosMode: 'default',
        iosOptions: ['allowBluetoothA2DP', 'allowAirPlay', 'defaultToSpeaker'],
      });
    }
  }

  /**
   * Reads the current spectrum from the selected analyser.
   *
   * @returns Bin magnitudes as bytes (0 == `minDecibels`, 255 == `maxDecibels`),
   *   or `null` when the graph is not running.
   */
  readSpectrum(mode: 'pre' | 'post'): Uint8Array | null {
    const analyser = mode === 'pre' ? this.preAnalyser : this.postAnalyser;
    if (!analyser || this.source === 'off') {
      return null;
    }
    analyser.getByteFrequencyData(this.analyserBins);
    return this.analyserBins;
  }

  get analyserMinDb(): number {
    return ANALYSER_MIN_DB;
  }

  get analyserMaxDb(): number {
    return ANALYSER_MAX_DB;
  }

  async dispose(): Promise<void> {
    if (this.rebuildTimer !== null) {
      clearTimeout(this.rebuildTimer);
      this.rebuildTimer = null;
    }

    await this.stopSource();
    this.source = 'off';

    if (this.context) {
      try {
        await this.context.close();
      } catch {
        // Closing an already-closed context is not an error worth surfacing.
      }
      this.context = null;
    }

    this.input = null;
    this.preAnalyser = null;
    this.postAnalyser = null;
    this.master = null;
    this.bandNodes = [];
    this.signature = '';

    await AudioManager.setAudioSessionActivity(false).catch(() => undefined);
  }
}

const dbToGain = (db: number): number => Math.pow(10, db / 20);

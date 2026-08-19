/**
 * Test signals the EQ can chew on, synthesised at runtime so the app ships
 * without any audio assets.
 */

import type { AudioBuffer, BaseAudioContext } from 'react-native-audio-api';

export type GeneratedSource = 'pink' | 'white' | 'sweep';

const NOISE_SECONDS = 4;
const SWEEP_SECONDS = 8;
const EDGE_FADE_SECONDS = 0.02;

/**
 * Pink noise via Paul Kellet's refined filter bank — an even -3 dB/Oct tilt,
 * which is what you want under an EQ curve because every octave carries the
 * same energy.
 */
function fillPinkNoise(data: Float32Array): void {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < data.length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
}

function fillWhiteNoise(data: Float32Array): void {
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * 0.25;
  }
}

/** Exponential sweep from 20 Hz to 20 kHz, the classic EQ audition signal. */
function fillSweep(data: Float32Array, sampleRate: number): void {
  const duration = data.length / sampleRate;
  const startHz = 20;
  const endHz = 20000;
  const ratio = Math.log(endHz / startHz);

  for (let i = 0; i < data.length; i += 1) {
    const t = i / sampleRate;
    const phase =
      ((2 * Math.PI * startHz * duration) / ratio) *
      (Math.exp((t / duration) * ratio) - 1);
    data[i] = Math.sin(phase) * 0.3;
  }
}

/** Tapers the first and last few milliseconds so the loop point stays silent. */
function applyEdgeFades(data: Float32Array, sampleRate: number): void {
  const fadeSamples = Math.min(
    Math.floor(EDGE_FADE_SECONDS * sampleRate),
    Math.floor(data.length / 2)
  );

  for (let i = 0; i < fadeSamples; i += 1) {
    const gain = i / fadeSamples;
    data[i] *= gain;
    data[data.length - 1 - i] *= gain;
  }
}

/**
 * Renders one of the built-in test signals into a stereo, loopable buffer.
 *
 * Both channels are filled independently so the noise beds read as wide rather
 * than as a point source in the middle of the head.
 */
export function createSourceBuffer(
  context: BaseAudioContext,
  kind: GeneratedSource
): AudioBuffer {
  const { sampleRate } = context;
  const seconds = kind === 'sweep' ? SWEEP_SECONDS : NOISE_SECONDS;
  const length = Math.floor(seconds * sampleRate);
  const buffer = context.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);

    if (kind === 'pink') {
      fillPinkNoise(data);
    } else if (kind === 'white') {
      fillWhiteNoise(data);
    } else {
      fillSweep(data, sampleRate);
      applyEdgeFades(data, sampleRate);
    }

    // `getChannelData` may hand back a copy across the JSI boundary, so write
    // the samples back explicitly rather than relying on an in-place edit.
    buffer.copyToChannel(data, channel);
  }

  return buffer;
}

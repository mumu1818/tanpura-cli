# Tanpura EQ — 8-Band Channel EQ

A touch-native rebuild of Apple's 8-band Channel EQ (the full EQ plug-in behind
GarageBand's EQ controls), written for React Native + Expo and running on
Software Mansion's [`react-native-audio-api`](https://docs.swmansion.com/react-native-audio-api/).

The filters are real: every curve you see is drawn from the same coefficients
that configure the live audio graph, so the display is a picture of what the
DSP is actually doing rather than a decorative approximation.

## The eight bands

| Band | Type | Controls |
| ---- | ---- | -------- |
| 1 | High-pass (low cut) | Frequency, Slope, Q |
| 2 | Low shelf | Frequency, Gain, Q |
| 3-6 | Parametric peak | Frequency, Gain, Q |
| 7 | High shelf | Frequency, Gain, Q |
| 8 | Low-pass (high cut) | Frequency, Slope, Q |

Ranges match the plug-in: **20 Hz – 20 kHz** frequency, **±30 dB** gain,
**Q 0.10 – 100**, **±30 dB** master gain, and slopes of
**6 / 12 / 18 / 24 / 30 / 36 / 48 dB per octave** on the two cut filters.
Bands 2-7 start switched on and flat; the cut filters start parked at the ends
of the spectrum and switched off, exactly as a freshly inserted Channel EQ does.

## Using it

**On the graph**

| Gesture | Effect |
| ------- | ------ |
| Drag a control point | Frequency (horizontal) and gain (vertical) |
| Drag a cut filter's point vertically | Corner resonance — the cut bands have no gain |
| Pinch | Q of the selected band; spreading widens the band |
| Double tap a point | Reset that band's gain to 0 dB (or Q to Butterworth) |
| Long press a point | Switch the band on or off |

**Elsewhere**

- Band buttons above the graph select a band; long-press one to toggle it.
- Value fields are dragged sideways to change, nudged with `−` / `+`, and
  double-tapped to return to the factory value.
- **Analyzer** switches the spectrum overlay on, and **Pre** / **Post** picks
  which side of the filter chain it is measuring.

## Layouts

The screen picks its shape from the width available, not from the device class,
so a phone in landscape gets the wide treatment too.

- **Under 700 pt** — the band strip, the graph, and an editor for the selected
  band, stacked for one-handed use.
- **700 pt and over** — all eight bands laid out side by side underneath the
  graph, the way the plug-in shows them on a desktop.

## Input sources

There are no audio assets to ship: the test signals are synthesised at launch.

- **Pink** — Paul Kellet's refined pink-noise filter bank; even energy per
  octave, which is what you want under an EQ curve.
- **White** / **Sweep** — flat noise, and an exponential 20 Hz – 20 kHz sweep.
- **Mic** — live input through `AudioRecorder` and a `RecorderAdapterNode`.
  It is monitored through the speakers, so use headphones.

## Running it

`react-native-audio-api` and Skia are native modules, so this needs a
development build — it will not run in Expo Go.

```bash
npm install
npx expo prebuild        # generates the native projects
npx expo run:ios         # or: npx expo run:android
```

Then `npx expo start --dev-client` for subsequent JS-only iterations.

```bash
npm test          # DSP unit tests
npm run typecheck # tsc --noEmit
```

## How it is put together

```
src/
  dsp/
    biquad.ts      Web Audio-spec biquad coefficients and magnitude response
    channelEq.ts   Band model, ranges, and the cascade each band expands into
    scale.ts       Value <-> screen mapping and the numeric formatting
  audio/
    EqEngine.ts    The live audio graph
    sources.ts     Synthesised test signals
  ui/              Skia graph, band strip, parameter fields, layout
  state/           EQ state, and the wiring that keeps the graph in step
```

The signal path is:

```
source -> input -> preAnalyser -> [band sections] -> master -> postAnalyser -> out
```

Both analysers sit in the path so they are always being pulled; the Pre/Post
switch only decides which one the display reads.

### Notes on the DSP

- **Coefficients follow the Web Audio specification exactly**, including its
  quirk that `Q` is expressed in *decibels* for `lowpass` and `highpass` but
  linearly for `peaking`. Getting that conversion wrong puts a cut filter's
  corner at 0 dB instead of the correct −3 dB; there is a test pinning it.
- **Slopes are Butterworth cascades.** 12 dB/Oct is one biquad, 24 is two
  (Q = 1.3066 and 0.5412), and the odd slopes add a first-order section built
  as an `IIRFilterNode`. The band's own Q scales the corner section only, so
  the default 0.7071 stays maximally flat and higher values add the resonant
  lip you get by pushing Q up in the plug-in.
- **A shelf reaches half its gain at the corner frequency**, which is why shelf
  control points ride the curve at `gain / 2` rather than floating at the
  plateau.
- **`IIRFilterNode` coefficients are fixed at construction**, so retuning an odd
  slope means swapping the node. Those swaps are coalesced over a 60 ms window
  so a drag cannot re-patch the graph on every frame; everything else is
  automated on live nodes and follows the gesture immediately.

### One thing to check against a reference

The per-band colours in `src/ui/theme.ts` are a cool-to-warm spectral sweep
chosen to read the way the plug-in does. No reference screenshot was available
while building this, so if you want them matched exactly to a particular
GarageBand version, `BAND_COLORS` is the single constant to edit — the graph,
the band strip and the readouts all take their colour from it.

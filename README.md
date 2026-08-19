# Tanpura - Digital Indian Classical Drone Instrument

A realistic digital implementation of the Tanpura, a traditional Indian classical music drone instrument, built with Rust. This application provides authentic stereo spatial audio simulation with individual string control and dynamic pitch adjustment.

## Overview

The Tanpura is a four-stringed drone instrument fundamental to Indian classical music, providing a continuous harmonic backdrop for musicians. This digital version simulates the authentic plucking pattern of a traditional Tanpura with:

- **Dual stereo channels** (left and right) for rich spatial sound
- **Five string patterns**: Pa, Ni, Sa (x2), and Kharaj
- **Dynamic pitch control** for tuning adjustment
- **Individual string toggling** for each channel
- **Graceful fade-out** and cycle completion
- **Embedded audio assets** for standalone executable

## Features

- Real-time spatial audio processing using 3D positioning
- Interactive keyboard controls for live performance adjustments
- Authentic timing patterns matching traditional Tanpura playing
- Smooth pitch bend simulation (base: 0.89x playback speed)
- Independent left/right channel control
- Per-string enable/disable for custom drone patterns

## Prerequisites

- **Rust**: 1.70 or later
- **Windows OS**: Currently supports Windows desktop only
- **Audio output device**: Required for playback

## Installation

### From Source

1. Clone the repository:
```bash
git clone <repository-url>
cd tanpura
```

2. Place your Tanpura audio samples in the `mp3/` directory:
```
mp3/
├── Tanpura_C#3_Pa.mp3
├── Tanpura_C#3_Ni.mp3
├── Tanpura_C#3_Sa.mp3
└── Tanpura_C#3_Kharaj.mp3
```

3. Build the project:
```bash
cargo build --release
```

4. Run the executable:
```bash
cargo run --release
```

The compiled binary will be located at `target/release/tanpura.exe`.

## Usage

Launch the application to start the Tanpura drone. The left and right channels will begin playing automatically with a slight offset for authentic stereo effect.

### Keyboard Controls

#### Basic Controls
- `q` - Quit gracefully after completing the current cycle
- `l` - Toggle left channel on/off
- `r` - Toggle right channel on/off
- `s` - Print status of both channels (pitch, enabled strings, etc.)

#### Pitch Controls
- `+` - Increase pitch for both channels
- `-` - Decrease pitch for both channels
- `=` - Reset pitch to base value (0.89x)

#### Left Channel String Controls (Numbers)
- `1` - Toggle Pa string (left)
- `2` - Toggle Ni string (left)
- `3` - Toggle Sa1 string (left)
- `4` - Toggle Sa2 string (left)
- `5` - Toggle Kharaj string (left)

#### Right Channel String Controls (Shift + Numbers)
- `!` - Toggle Pa string (right)
- `@` - Toggle Ni string (right)
- `#` - Toggle Sa1 string (right)
- `$` - Toggle Sa2 string (right)
- `%` - Toggle Kharaj string (right)

## Technical Details

### Architecture

- **Audio Engine**: Rodio (Rust audio playback library)
- **Terminal UI**: Crossterm (for raw mode input handling)
- **Asset Embedding**: rust-embed (compile-time asset bundling)
- **Concurrency**: Multi-threaded playback with Arc/Mutex synchronization

### Audio Processing

- **Spatial Audio**: 3D positioned audio sources with binaural simulation
- **Pitch Manipulation**: Real-time playback speed adjustment (0.5x - 2.0x range)
- **Fade Out**: 4-second smooth volume fade with 100 steps
- **Buffer Management**: Queue-based sink management (max 20 active sounds per channel)

### String Pattern

The traditional Tanpura plucking pattern is simulated as:
1. **Pa** (0.9s delay)
2. **Ni** (0.9s delay)
3. **Sa** (0.5s delay)
4. **Sa** (0.5s delay)
5. **Kharaj** (0.6s + 0.5s transition delay)

## Project Structure

```
tanpura/
├── src/
│   └── main.rs          # Main application logic
├── mp3/                 # Audio samples (embedded at compile time)
├── mobile/              # Tanpura EQ - React Native + Expo 8-band Channel EQ
├── Cargo.toml           # Rust dependencies
├── build.rs             # Build script
└── README.md            # This file
```

## Mobile EQ

`mobile/` holds **Tanpura EQ**, a React Native + Expo rebuild of Apple's 8-band
Channel EQ — a high-pass, a low shelf, four parametric bands, a high shelf and a
low-pass, with a live spectrum analyser and draggable control points. It runs on
[`react-native-audio-api`](https://docs.swmansion.com/react-native-audio-api/),
Software Mansion's Web Audio implementation for React Native, and adapts between
a phone layout and the full eight-column desktop-style readout on tablets.

```bash
cd mobile
npm install
npx expo prebuild
npx expo run:ios       # or: npx expo run:android
```

See [`mobile/README.md`](mobile/README.md) for the controls, the gesture map and
notes on the filter maths.

## Configuration

### Constants (in `src/main.rs`)

- `BASE_PITCH_BEND`: 0.89 - Base pitch multiplier
- `EXTRA_TRANSITION_DELAY`: 0.5s - Delay between Kharaj and Pa
- `RIGHT_START_DELAY`: 0.1s - Offset for right channel
- `FADE_OUT_SECONDS`: 4.0 - Duration of fade-out
- `PITCH_STEP`: 0.01 - Pitch adjustment increment

## Troubleshooting

### No Audio Output
- Ensure your system has a working audio output device
- Check Windows audio settings and volume levels
- Verify the `mp3/` directory contains the required audio files

### Build Errors
- Update Rust to the latest stable version: `rustup update`
- Clear the build cache: `cargo clean`
- Ensure all dependencies are available

### Choppy Playback
- Close other audio-intensive applications
- Try building with `--release` flag for optimized performance

## Roadmap

### Planned Features
- [ ] **Mobile Support** (Android/iOS) - Cross-platform build for mobile devices
      (an Expo app with an 8-band EQ now lives in `mobile/`)
- [ ] Additional Ragas and scales (C, D, E, etc.)
- [x] GUI interface with visual feedback (`mobile/` - 8-band Channel EQ)
- [ ] MIDI input support for live control
- [ ] Recording/export functionality
- [ ] Preset management system
- [ ] Tempo/speed adjustment controls
- [ ] Reverb and effects processing

### Known Limitations
- **Windows Only**: Currently only supports Windows desktop builds
- **Mobile Builds**: Android and iOS builds are not functional (previous attempts failed due to platform audio API complexities)
- **Audio Format**: Requires MP3 files (no runtime format conversion)

## Dependencies

- `rodio` 0.17 - Audio playback and processing
- `crossterm` 0.25 - Terminal input handling
- `rust-embed` 8.6.0 - Asset embedding at compile time

## License

[Add your license information here]

## Credits

This project simulates the traditional Indian Tanpura instrument using digital audio processing techniques. Audio samples should be sourced appropriately with respect to licensing.

## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests for:
- Bug fixes
- Performance improvements
- New features
- Documentation improvements
- Audio sample quality enhancements

## Contact

[Add your contact information here]

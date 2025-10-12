# Tanpura - Digital Indian Classical Drone Instrument

A realistic digital implementation of the Tanpura, a traditional Indian classical music drone instrument, built with Rust. This application features a beautiful Terminal User Interface (TUI) with authentic stereo spatial audio simulation, individual string control, and dynamic pitch adjustment.

## Overview

The Tanpura is a four-stringed drone instrument fundamental to Indian classical music, providing a continuous harmonic backdrop for musicians. This digital version simulates the authentic plucking pattern of a traditional Tanpura with:

- **📟 Modern TUI Interface** - Built with Ratatui for an intuitive terminal experience
- **Five string patterns**: Pa, Ni, Sa (x2), and Kharaj
- **Dynamic pitch control** for tuning adjustment (0.5x - 2.0x range)
- **Tempo control** for speed adjustment (0.2x - 3.0x range)
- **Individual string toggling** for custom patterns
- **Volume control** with real-time adjustment (0-100%)
- **Theme support** - Light and dark modes
- **Debug mode** - View real-time logs and playback information
- **Embedded audio assets** for standalone executable

## Features

### Audio Engine
- Real-time spatial audio processing using 3D positioning
- Authentic timing patterns matching traditional Tanpura playing
- Smooth pitch bend simulation (base: 0.89x playback speed)
- Per-string enable/disable for custom drone patterns
- Tempo adjustment affects all string timing dynamically
- Volume control with instant feedback

### User Interface
- **Tab-based navigation** - Switch between Tanpura controls and Settings
- **Visual feedback** - Real-time display of playback status, volume, pitch, and tempo
- **Keyboard-driven** - Complete control without mouse
- **Responsive design** - Works in any terminal size
- **Help panel** - Always-visible control reference
- **Gauges and indicators** - Visual representation of volume levels
- **Color-coded status** - Green for active, red for stopped

## Prerequisites

- **Rust**: 1.70 or later
- **Windows OS**: Currently supports Windows desktop only
- **Audio output device**: Required for playback
- **Terminal**: Windows Terminal recommended for best experience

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

4. Run the application:
```bash
cargo run --release
```

The compiled binary will be located at `target/release/tanpura.exe`.

## Usage

Launch the application to see the TUI interface with two tabs: **Tanpura** (main controls) and **Settings** (configuration).

### TUI Layout

The interface is divided into sections:

#### Tanpura Tab
- **Left Panel**:
  - Playback status (Playing/Stopped)
  - Volume gauge (0-100%)
  - Pitch control (0.5x - 2.0x)
  - Tempo control (0.2x - 3.0x)
  - String configuration (5 strings with enable/disable)

- **Right Panel**:
  - Help/Controls reference
  - Debug logs (when enabled)

#### Settings Tab
- Theme toggle (Light/Dark)
- Debug mode toggle
- About information

### Keyboard Controls

#### Global Controls
- `Tab` / `Shift+Tab` - Switch between tabs
- `Q` / `Esc` / `Ctrl+C` - Quit application
- `↑` / `↓` or `j` / `k` - Navigate items
- `Enter` / `Space` - Select/activate item

#### Playback Controls
- `P` / `Space` - Toggle playback (Play/Pause)

#### Volume Controls
- `+` / `=` - Increase volume by 5%
- `-` / `_` - Decrease volume by 5%

#### Pitch Controls
- `→` / `L` - Increase pitch
- `←` / `H` - Decrease pitch
- `0` - Reset pitch to base value (0.89x)

#### Tempo Controls
- `>` / `Shift+.` - Increase tempo
- `<` / `Shift+,` - Decrease tempo

#### String Controls
- `1` - Toggle String 1 (Pa/Ni/Ma - configurable)
- `2` - Toggle String 2 (Ni - configurable)
- `3` - Toggle String 3 (Sa - upper)
- `4` - Toggle String 4 (Sa - middle)
- `5` - Toggle String 5 (Kharaj - lower)

#### String Note Selection
- `[` - Cycle string note backward (for strings 1 & 2)
- `]` - Cycle string note forward (for strings 1 & 2)

#### Settings
- `T` - Toggle theme (Light/Dark)
- `D` - Toggle debug logs
- `S` - Print status (legacy command)

## Technical Details

### Architecture

- **TUI Framework**: Ratatui 0.28 - Modern terminal UI framework
- **Audio Engine**: Rodio 0.17 - Rust audio playback library
- **Terminal Backend**: Crossterm 0.28 - Cross-platform terminal manipulation
- **Asset Embedding**: rust-embed 8.6.0 - Compile-time asset bundling
- **Concurrency**: Multi-threaded playback with Arc/Mutex synchronization

### Audio Processing

- **Spatial Audio**: 3D positioned audio sources with binaural simulation
- **Pitch Manipulation**: Real-time playback speed adjustment (0.5x - 2.0x range)
- **Tempo Control**: Dynamic timing adjustment (0.2x - 3.0x range)
- **Volume Control**: Real-time volume adjustment with sink management
- **Fade Out**: 4-second smooth volume fade with 100 steps
- **Buffer Management**: Queue-based sink management (max 20 active sounds)

### String Pattern

The traditional Tanpura plucking pattern is simulated as:
1. **String 1** - Pa/Ni/Ma (configurable, 0.9s × tempo)
2. **String 2** - Ni (configurable, 0.9s × tempo)
3. **String 3** - Sa upper (0.5s × tempo)
4. **String 4** - Sa middle (0.5s × tempo)
5. **String 5** - Kharaj lower (0.6s × tempo + 0.5s transition delay)

All delays are multiplied by the current tempo setting for consistent playback speed.

## Project Structure

```
tanpura/
├── src/
│   ├── main.rs          # Main entry point and TUI integration
│   ├── audio.rs         # Audio engine and Tanpura player
│   ├── tui/
│   │   ├── mod.rs       # TUI module exports
│   │   ├── app.rs       # Application state management
│   │   ├── ui.rs        # UI rendering and layout
│   │   └── event.rs     # Event handling and key bindings
│   └── main_old.rs      # Legacy CLI version (backup)
├── mp3/                 # Audio samples (embedded at compile time)
├── Cargo.toml           # Rust dependencies
├── build.rs             # Build script
└── README.md            # This file
```

## Configuration

### Audio Constants (in `src/audio.rs`)

- `BASE_PITCH_BEND`: 0.89 - Base pitch multiplier
- `EXTRA_TRANSITION_DELAY`: 0.5s - Delay between Kharaj and Pa
- `FADE_OUT_SECONDS`: 4.0 - Duration of fade-out
- `FADE_STEPS`: 100 - Number of steps in fade

### App State (in `src/tui/app.rs`)

Default values:
- Volume: 100%
- Pitch: 0.89x
- Tempo: 1.0x
- Theme: Light mode
- Debug: Disabled

## Troubleshooting

### TUI Display Issues
- Use Windows Terminal or a modern terminal emulator
- Ensure terminal supports 256 colors
- Try resizing the terminal window if layout looks broken

### No Audio Output
- Ensure your system has a working audio output device
- Check Windows audio settings and volume levels
- Verify the `mp3/` directory contains the required audio files
- Check app volume is not set to 0%

### Build Errors
- Update Rust to the latest stable version: `rustup update`
- Clear the build cache: `cargo clean`
- Ensure all dependencies are available

### Choppy Playback
- Close other audio-intensive applications
- Use `--release` flag for optimized performance
- Check CPU usage and close unnecessary processes

### Keyboard Not Responding
- Ensure the terminal window has focus
- Try pressing `Esc` to ensure no modal dialogs are blocking
- Restart the application if controls become unresponsive

## Roadmap

### Completed Features
- ✅ Terminal User Interface with Ratatui
- ✅ Tab-based navigation
- ✅ Real-time volume control
- ✅ Pitch adjustment
- ✅ Tempo control
- ✅ Individual string enable/disable
- ✅ Theme support (Light/Dark)
- ✅ Debug logging
- ✅ Visual feedback with gauges

### Planned Features
- [ ] **Mobile Support** (Android/iOS) - Cross-platform build for mobile devices
- [ ] Additional Ragas and scales (C, D, E, etc.)
- [ ] Graphical GUI interface option
- [ ] MIDI input support for live control
- [ ] Recording/export functionality
- [ ] Preset management system
- [ ] Reverb and effects processing
- [ ] Configuration file support
- [ ] Multiple Tanpura instances
- [ ] Stereo panning controls

### Known Limitations
- **Windows Only**: Currently only supports Windows desktop builds
- **Mobile Builds**: Android and iOS builds are not functional (previous attempts failed due to platform audio API complexities)
- **Audio Format**: Requires MP3 files (no runtime format conversion)
- **Single Instance**: Only one Tanpura player at a time
- **String Note Options**: Limited to Pa, Ni, Ma, Sa, Kharaj

## Dependencies

- `ratatui` 0.28 - Terminal user interface framework
- `crossterm` 0.28 - Cross-platform terminal manipulation
- `rodio` 0.17 - Audio playback and processing
- `rust-embed` 8.6.0 - Asset embedding at compile time

## Screenshots

The TUI features:
- Clean, organized layout with bordered sections
- Color-coded status indicators
- Progress bars for volume visualization
- Real-time feedback for all controls
- Helpful keyboard shortcuts displayed at bottom

## Performance

- **Memory Usage**: ~30-50MB (including embedded audio)
- **CPU Usage**: ~5-10% during playback (varies with string count)
- **Startup Time**: <1 second
- **Audio Latency**: Minimal (<10ms)

## License

[Add your license information here]

## Credits

This project simulates the traditional Indian Tanpura instrument using digital audio processing techniques. Audio samples should be sourced appropriately with respect to licensing.

Built with:
- [Ratatui](https://github.com/ratatui-org/ratatui) - Terminal UI framework
- [Rodio](https://github.com/RustAudio/rodio) - Audio playback
- [Crossterm](https://github.com/crossterm-rs/crossterm) - Terminal control

## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests for:
- Bug fixes
- Performance improvements
- New features
- Documentation improvements
- Audio sample quality enhancements
- UI/UX improvements
- Additional string patterns
- New raga support

## Contact

[Add your contact information here]

//! Audio engine for Tanpura playback
//!
//! This module contains the audio playback engine for the Tanpura instrument,
//! including spatial audio processing, string pattern management, and dynamic
//! control of pitch, tempo, and volume.

use std::collections::VecDeque;
use std::io::Cursor;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use rodio::{Decoder, OutputStream, OutputStreamHandle, Source, SpatialSink};
use rust_embed::RustEmbed;

/// Embedded audio assets from the mp3/ directory
#[derive(RustEmbed)]
#[folder = "mp3/"]
struct Asset;

/// Audio engine constants
const BASE_PITCH_BEND: f32 = 0.89;
const EXTRA_TRANSITION_DELAY: f32 = 0.5;
const FADE_OUT_SECONDS: f32 = 4.0;
const FADE_STEPS: u32 = 100;

/// Pattern type: (file_path, delay_in_seconds)
type Pattern = Vec<(&'static str, f32)>;

/// String types in the Tanpura
#[derive(Clone, Copy, Debug)]
#[allow(dead_code)]
pub enum StringType {
    Pa,
    Ni,
    Sa1,
    Sa2,
    Kharaj,
}

/// Core Tanpura audio player with spatial audio and dynamic controls
pub struct TanpuraPlayer {
    name: String,
    pattern: Pattern,
    stream_handle: OutputStreamHandle,
    emitter: [f32; 3],
    left_ear: [f32; 3],
    right_ear: [f32; 3],
    sink_queue: Arc<Mutex<VecDeque<SpatialSink>>>,
    max_active_sinks: usize,
    pub running: Arc<Mutex<bool>>,
    complete_cycle: Arc<Mutex<bool>>,
    pub enabled: Arc<Mutex<bool>>,
    pub pitch_multiplier: Arc<Mutex<f32>>,
    pub string_enabled: Arc<Mutex<[bool; 5]>>,
    pub volume: Arc<Mutex<f32>>,
    pub tempo: Arc<Mutex<f32>>,
}

impl TanpuraPlayer {
    /// Create a new Tanpura player
    pub fn new(
        name: &str,
        pattern: Pattern,
        stream_handle: OutputStreamHandle,
        emitter: [f32; 3],
        left_ear: [f32; 3],
        right_ear: [f32; 3],
        max_active_sinks: usize,
    ) -> Self {
        TanpuraPlayer {
            name: name.to_string(),
            pattern,
            stream_handle,
            emitter,
            left_ear,
            right_ear,
            sink_queue: Arc::new(Mutex::new(VecDeque::new())),
            max_active_sinks,
            running: Arc::new(Mutex::new(false)),
            complete_cycle: Arc::new(Mutex::new(false)),
            enabled: Arc::new(Mutex::new(true)),
            pitch_multiplier: Arc::new(Mutex::new(BASE_PITCH_BEND)),
            string_enabled: Arc::new(Mutex::new([true; 5])),
            volume: Arc::new(Mutex::new(1.0)),
            tempo: Arc::new(Mutex::new(1.0)),
        }
    }

    /// Spawn the playback thread
    pub fn spawn(&self) -> thread::JoinHandle<()> {
        let _name = self.name.clone();
        let pattern = self.pattern.clone();
        let stream_handle = self.stream_handle.clone();
        let emitter = self.emitter;
        let left_ear = self.left_ear;
        let right_ear = self.right_ear;
        let max_active_sinks = self.max_active_sinks;
        let sink_queue = Arc::clone(&self.sink_queue);
        let running = Arc::clone(&self.running);
        let complete_cycle = Arc::clone(&self.complete_cycle);
        let enabled = Arc::clone(&self.enabled);
        let pitch_multiplier = Arc::clone(&self.pitch_multiplier);
        let string_enabled = Arc::clone(&self.string_enabled);
        let volume = Arc::clone(&self.volume);
        let tempo = Arc::clone(&self.tempo);

        thread::spawn(move || {
            let mut _cycle_count = 0;
            let mut pattern_index = 0;
            let mut next_pluck_time = Instant::now();

            while *running.lock().unwrap() {
                // Wait until scheduled pluck time
                while Instant::now() < next_pluck_time {
                    if !*running.lock().unwrap() {
                        break;
                    }
                    thread::sleep(Duration::from_millis(1));
                }
                if !*running.lock().unwrap() {
                    break;
                }

                let (file_path, base_delay) = pattern[pattern_index];
                let tempo_multiplier = *tempo.lock().unwrap();
                let delay_until_next = base_delay * tempo_multiplier;

                // Skip if channel disabled
                if !*enabled.lock().unwrap() {
                    Self::advance_pattern(
                        &mut pattern_index,
                        &mut _cycle_count,
                        &mut next_pluck_time,
                        delay_until_next,
                        tempo_multiplier,
                        pattern.len(),
                        &complete_cycle,
                        &running,
                    );
                    continue;
                }

                // Skip if string disabled
                let strings = string_enabled.lock().unwrap();
                let is_string_enabled = strings[pattern_index];
                drop(strings);

                if !is_string_enabled {
                    Self::advance_pattern(
                        &mut pattern_index,
                        &mut _cycle_count,
                        &mut next_pluck_time,
                        delay_until_next,
                        tempo_multiplier,
                        pattern.len(),
                        &complete_cycle,
                        &running,
                    );
                    continue;
                }

                // Play the string
                let asset_key = file_path.rsplit('/').next().unwrap_or(file_path);

                if let Some(file) = Asset::get(asset_key) {
                    let cursor = Cursor::new(file.data);
                    if let Ok(source) = Decoder::new(cursor) {
                        if let Ok(spatial_sink) = SpatialSink::try_new(
                            &stream_handle,
                            emitter,
                            left_ear,
                            right_ear,
                        ) {
                            let current_pitch = *pitch_multiplier.lock().unwrap();
                            let current_volume = *volume.lock().unwrap();

                            spatial_sink.set_volume(current_volume);
                            spatial_sink.append(source.speed(current_pitch));

                            let mut queue = sink_queue.lock().unwrap();
                            queue.push_back(spatial_sink);
                            while queue.len() > max_active_sinks {
                                queue.pop_front();
                            }
                        }
                    }
                }

                Self::advance_pattern(
                    &mut pattern_index,
                    &mut _cycle_count,
                    &mut next_pluck_time,
                    delay_until_next,
                    tempo_multiplier,
                    pattern.len(),
                    &complete_cycle,
                    &running,
                );
            }
        })
    }

    /// Helper to advance pattern state
    fn advance_pattern(
        pattern_index: &mut usize,
        cycle_count: &mut usize,
        next_pluck_time: &mut Instant,
        delay: f32,
        tempo: f32,
        pattern_len: usize,
        complete_cycle: &Arc<Mutex<bool>>,
        running: &Arc<Mutex<bool>>,
    ) {
        *next_pluck_time += Duration::from_secs_f32(delay);
        if *pattern_index == pattern_len - 1 {
            *next_pluck_time += Duration::from_secs_f32(EXTRA_TRANSITION_DELAY * tempo);
        }
        *pattern_index = (*pattern_index + 1) % pattern_len;
        if *pattern_index == 0 {
            *cycle_count += 1;
            if *complete_cycle.lock().unwrap() {
                *running.lock().unwrap() = false;
            }
        }
    }

    /// Signal to finish after current cycle
    #[allow(dead_code)]
    pub fn finish_cycle(&self) {
        *self.complete_cycle.lock().unwrap() = true;
    }

    /// Fade out all active sounds
    #[allow(dead_code)]
    pub fn fade_out(&self) {
        let fade_step_duration = Duration::from_secs_f32(FADE_OUT_SECONDS / FADE_STEPS as f32);
        let volume_step = 1.0 / FADE_STEPS as f32;
        let sink_queue = self.sink_queue.lock().unwrap();

        for step in 0..FADE_STEPS {
            let current_volume = (1.0 - (step as f32 * volume_step)).max(0.0);
            for sink in sink_queue.iter() {
                sink.set_volume(current_volume);
            }
            thread::sleep(fade_step_duration);
        }

        for sink in sink_queue.iter() {
            sink.set_volume(0.0);
            sink.stop();
        }
    }

    /// Enable/disable the entire player
    #[allow(dead_code)]
    pub fn set_enabled(&self, value: bool) {
        *self.enabled.lock().unwrap() = value;
    }

    /// Set pitch multiplier (0.5 - 2.0)
    pub fn set_pitch(&self, new_pitch: f32) {
        *self.pitch_multiplier.lock().unwrap() = new_pitch.clamp(0.5, 2.0);
    }

    /// Get current pitch
    #[allow(dead_code)]
    pub fn get_pitch(&self) -> f32 {
        *self.pitch_multiplier.lock().unwrap()
    }

    /// Set volume (0.0 - 1.0)
    pub fn set_volume(&self, vol: f32) {
        *self.volume.lock().unwrap() = vol.clamp(0.0, 1.0);
    }

    /// Set tempo multiplier (0.2 - 3.0)
    pub fn set_tempo(&self, new_tempo: f32) {
        *self.tempo.lock().unwrap() = new_tempo.clamp(0.2, 3.0);
    }

    /// Toggle a specific string on/off
    pub fn toggle_string(&self, string_index: usize) {
        if string_index < 5 {
            let mut strings = self.string_enabled.lock().unwrap();
            strings[string_index] = !strings[string_index];
        }
    }

    /// Set a specific string on/off
    pub fn set_string(&self, string_index: usize, enabled: bool) {
        if string_index < 5 {
            let mut strings = self.string_enabled.lock().unwrap();
            strings[string_index] = enabled;
        }
    }

    /// Get the status of all strings
    #[allow(dead_code)]
    pub fn get_string_status(&self) -> [bool; 5] {
        *self.string_enabled.lock().unwrap()
    }
}

/// High-level audio engine managing the Tanpura player lifecycle
pub struct AudioEngine {
    _stream: OutputStream,
    stream_handle: OutputStreamHandle,
    pub player: Option<TanpuraPlayer>,
    thread_handle: Option<thread::JoinHandle<()>>,
}

impl AudioEngine {
    /// Create a new audio engine
    pub fn new() -> Result<Self, Box<dyn std::error::Error>> {
        let (stream, stream_handle) = OutputStream::try_default()?;

        Ok(Self {
            _stream: stream,
            stream_handle,
            player: None,
            thread_handle: None,
        })
    }

    /// Start the Tanpura player
    pub fn start(&mut self) -> Result<(), Box<dyn std::error::Error>> {
        if self.player.is_some() {
            return Ok(()); // Already started
        }

        // Define the traditional Tanpura pattern
        let pattern: Pattern = vec![
            ("mp3/Tanpura_C#3_Pa.mp3", 0.9),
            ("mp3/Tanpura_C#3_Ni.mp3", 0.9),
            ("mp3/Tanpura_C#3_Sa.mp3", 0.5),
            ("mp3/Tanpura_C#3_Sa.mp3", 0.5),
            ("mp3/Tanpura_C#3_Kharaj.mp3", 0.6),
        ];

        let player = TanpuraPlayer::new(
            "Tanpura",
            pattern,
            self.stream_handle.clone(),
            [0.0, 0.0, 0.0],  // Emitter position
            [-0.2, 0.0, 0.0], // Left ear position
            [0.2, 0.0, 0.0],  // Right ear position
            20,               // Max active sinks
        );

        *player.running.lock().unwrap() = true;
        let handle = player.spawn();

        self.player = Some(player);
        self.thread_handle = Some(handle);

        Ok(())
    }

    /// Stop the Tanpura player
    pub fn stop(&mut self) {
        if let Some(ref player) = self.player {
            *player.running.lock().unwrap() = false;
        }

        if let Some(handle) = self.thread_handle.take() {
            let _ = handle.join();
        }

        self.player = None;
    }
}

impl Drop for AudioEngine {
    fn drop(&mut self) {
        self.stop();
    }
}

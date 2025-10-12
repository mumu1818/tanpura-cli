//! Tanpura Audio Engine Module
//!
//! A comprehensive, modular audio engine for the Tanpura instrument.
//! Supports multiple concurrent instances, player pooling, dynamic configuration,
//! and real-time control of pitch, tempo, volume, and string patterns.

use std::collections::HashMap;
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

// ============= CONFIGURATION TYPES =============

/// Musical notes supported by the Tanpura
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum MusicalNote {
    Sa,
    KomalRe,
    ShudhRe,
    KomalGa,
    ShudhGa,
    Ma,
    TivraMa,
    Pa,
    KomalDha,
    ShudhDha,
    KomalNi,
    Ni,
    Kharaj,
}

impl MusicalNote {
    /// Get the audio asset key for this note
    pub fn asset_key(&self) -> &'static str {
        match self {
            MusicalNote::Pa => "Tanpura_C#3_Pa.mp3",
            MusicalNote::Ni => "Tanpura_C#3_Ni.mp3",
            MusicalNote::Sa | MusicalNote::Kharaj => "Tanpura_C#3_Sa.mp3",
            _ => "Tanpura_C#3_Sa.mp3", // Default to Sa for notes without dedicated files
        }
    }

    /// Get the transpose ratio for this note (relative to Sa)
    pub fn transpose_ratio(&self) -> f32 {
        match self {
            MusicalNote::Sa => 1.0,
            MusicalNote::KomalRe => 1.0595,      // 1 semitone
            MusicalNote::ShudhRe => 1.1225,      // 2 semitones
            MusicalNote::KomalGa => 1.1892,      // 3 semitones
            MusicalNote::ShudhGa => 1.2599,      // 4 semitones
            MusicalNote::Ma => 1.3348,           // 5 semitones
            MusicalNote::TivraMa => 1.4142,      // 6 semitones
            MusicalNote::Pa => 1.4983,           // 7 semitones
            MusicalNote::KomalDha => 1.5874,     // 8 semitones
            MusicalNote::ShudhDha => 1.6818,     // 9 semitones
            MusicalNote::KomalNi => 1.7818,      // 10 semitones
            MusicalNote::Ni => 1.8877,           // 11 semitones
            MusicalNote::Kharaj => 0.5,          // 1 octave down
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            MusicalNote::Sa => "Sa",
            MusicalNote::KomalRe => "Komal Re",
            MusicalNote::ShudhRe => "Shudh Re",
            MusicalNote::KomalGa => "Komal Ga",
            MusicalNote::ShudhGa => "Shudh Ga",
            MusicalNote::Ma => "Ma",
            MusicalNote::TivraMa => "Tivra Ma",
            MusicalNote::Pa => "Pa",
            MusicalNote::KomalDha => "Komal Dha",
            MusicalNote::ShudhDha => "Shudh Dha",
            MusicalNote::KomalNi => "Komal Ni",
            MusicalNote::Ni => "Ni",
            MusicalNote::Kharaj => "Kharaj",
        }
    }
}

/// String configuration in modal pattern
#[derive(Debug, Clone)]
pub struct StringConfig {
    pub note: MusicalNote,
    pub enabled: bool,
}

/// Modal configuration (4-string or 5-string pattern)
#[derive(Debug, Clone)]
pub struct ModalConfiguration {
    pub mode: StringMode,
    pub string1: StringConfig,
    pub string2: Option<StringConfig>, // Only for 5-string mode
    pub string3: StringConfig,         // Always Sa
    pub string4: StringConfig,         // Always Sa
    pub string5: StringConfig,         // Always Kharaj
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum StringMode {
    FourString,
    FiveString,
}

impl Default for ModalConfiguration {
    fn default() -> Self {
        Self {
            mode: StringMode::FourString,
            string1: StringConfig {
                note: MusicalNote::Pa,
                enabled: true,
            },
            string2: None,
            string3: StringConfig {
                note: MusicalNote::Sa,
                enabled: true,
            },
            string4: StringConfig {
                note: MusicalNote::Sa,
                enabled: true,
            },
            string5: StringConfig {
                note: MusicalNote::Kharaj,
                enabled: true,
            },
        }
    }
}

/// Tanpura audio configuration
#[derive(Debug, Clone)]
pub struct TanpuraAudioConfig {
    /// Base pitch multiplier (0.5 - 2.0)
    pub base_pitch: f32,
    /// Fine tuning in cents (-50 to +50)
    pub fine_tuning: f32,
    /// Master volume (0 - 100)
    pub volume: u8,
    /// Integrated drone volume (0 - 100)
    pub surpeti_volume: u8,
    /// Tempo multiplier (0.2 - 3.0)
    pub tempo: f32,
    /// String configuration
    pub modal_configuration: ModalConfiguration,
    /// Enable fade out on stop
    pub fade_out_enabled: bool,
    /// Continue in background
    pub background_playback: bool,
}

impl Default for TanpuraAudioConfig {
    fn default() -> Self {
        Self {
            base_pitch: 0.89,
            fine_tuning: 0.0,
            volume: 100,
            surpeti_volume: 0,
            tempo: 1.0,
            modal_configuration: ModalConfiguration::default(),
            fade_out_enabled: true,
            background_playback: true,
        }
    }
}

/// Audio session configuration
#[derive(Debug, Clone)]
pub struct AudioSessionConfig {
    pub plays_in_silent_mode: bool,
    pub mix_with_others: bool,
    pub low_latency: bool,
}

impl Default for AudioSessionConfig {
    fn default() -> Self {
        Self {
            plays_in_silent_mode: true,
            mix_with_others: true,
            low_latency: true,
        }
    }
}

// ============= PLAYBACK STATE =============

/// Playback state of a Tanpura instance
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum PlaybackState {
    Stopped,
    Playing,
    Paused,
}

/// Complete state of a Tanpura instance
#[derive(Debug, Clone)]
pub struct TanpuraState {
    pub state: PlaybackState,
    pub cycle_count: u64,
    pub config: TanpuraAudioConfig,
}

// ============= ERROR HANDLING =============

#[derive(Debug, Clone)]
pub struct AudioError {
    pub code: String,
    pub message: String,
    pub recoverable: bool,
}

impl std::fmt::Display for AudioError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[{}] {}", self.code, self.message)
    }
}

impl std::error::Error for AudioError {}

// ============= EVENT SYSTEM =============

/// Event callbacks for Tanpura instances
pub type EventCallback = Arc<dyn Fn(&str) + Send + Sync>;

#[derive(Clone)]
pub struct TanpuraEvents {
    pub on_playback_started: Option<EventCallback>,
    pub on_playback_stopped: Option<EventCallback>,
    pub on_cycle_complete: Option<Arc<dyn Fn(&str, u64) + Send + Sync>>,
    pub on_string_plucked: Option<Arc<dyn Fn(&str, usize, MusicalNote) + Send + Sync>>,
    pub on_error: Option<Arc<dyn Fn(&str, AudioError) + Send + Sync>>,
}

impl Default for TanpuraEvents {
    fn default() -> Self {
        Self {
            on_playback_started: None,
            on_playback_stopped: None,
            on_cycle_complete: None,
            on_string_plucked: None,
            on_error: None,
        }
    }
}

// ============= INTERNAL STRUCTURES =============

/// Internal string pattern representation
#[derive(Debug, Clone)]
struct StringPattern {
    strings: Vec<StringInfo>,
}

#[derive(Debug, Clone)]
struct StringInfo {
    note: MusicalNote,
    enabled: bool,
    asset_key: String,
    transpose_ratio: f32,
    delay_ms: u64,
}

impl StringPattern {
    fn from_modal_config(config: &ModalConfiguration) -> Self {
        let mut strings = Vec::new();

        // String 1
        strings.push(StringInfo {
            note: config.string1.note,
            enabled: config.string1.enabled,
            asset_key: config.string1.note.asset_key().to_string(),
            transpose_ratio: config.string1.note.transpose_ratio(),
            delay_ms: 900,
        });

        // String 2 (only in 5-string mode)
        if let Some(ref string2) = config.string2 {
            strings.push(StringInfo {
                note: string2.note,
                enabled: string2.enabled,
                asset_key: string2.note.asset_key().to_string(),
                transpose_ratio: string2.note.transpose_ratio(),
                delay_ms: 900,
            });
        }

        // String 3 (Sa)
        strings.push(StringInfo {
            note: config.string3.note,
            enabled: config.string3.enabled,
            asset_key: config.string3.note.asset_key().to_string(),
            transpose_ratio: config.string3.note.transpose_ratio(),
            delay_ms: 500,
        });

        // String 4 (Sa)
        strings.push(StringInfo {
            note: config.string4.note,
            enabled: config.string4.enabled,
            asset_key: config.string4.note.asset_key().to_string(),
            transpose_ratio: config.string4.note.transpose_ratio(),
            delay_ms: 500,
        });

        // String 5 (Kharaj)
        strings.push(StringInfo {
            note: config.string5.note,
            enabled: config.string5.enabled,
            asset_key: config.string5.note.asset_key().to_string(),
            transpose_ratio: config.string5.note.transpose_ratio(),
            delay_ms: 600,
        });

        StringPattern { strings }
    }
}

/// Player pool for a specific string type
struct PlayerPool {
    players: Vec<Option<SpatialSink>>,
    current_index: usize,
}

impl PlayerPool {
    fn new(size: usize) -> Self {
        let mut players = Vec::with_capacity(size);
        for _ in 0..size {
            players.push(None);
        }
        Self {
            players,
            current_index: 0,
        }
    }

    fn get_next(&mut self) -> &mut Option<SpatialSink> {
        let index = self.current_index;
        self.current_index = (self.current_index + 1) % self.players.len();
        &mut self.players[index]
    }
}

/// Instance of a Tanpura player
struct TanpuraInstance {
    id: String,
    config: Arc<Mutex<TanpuraAudioConfig>>,
    state: Arc<Mutex<TanpuraState>>,
    running: Arc<Mutex<bool>>,
    thread_handle: Option<thread::JoinHandle<()>>,
    events: TanpuraEvents,
    debug_logs: Arc<Mutex<Vec<String>>>,
}

// ============= MAIN AUDIO ENGINE =============

/// High-level Tanpura audio engine
pub struct TanpuraAudioEngine {
    _stream: OutputStream,
    stream_handle: OutputStreamHandle,
    instances: Arc<Mutex<HashMap<String, TanpuraInstance>>>,
    next_instance_id: Arc<Mutex<u64>>,
    session_config: AudioSessionConfig,
}

impl TanpuraAudioEngine {
    // ============= LIFECYCLE =============

    /// Initialize the audio engine and load resources
    pub fn initialize(config: Option<AudioSessionConfig>) -> Result<Self, Box<dyn std::error::Error>> {
        let (stream, stream_handle) = OutputStream::try_default()?;

        Ok(Self {
            _stream: stream,
            stream_handle,
            instances: Arc::new(Mutex::new(HashMap::new())),
            next_instance_id: Arc::new(Mutex::new(0)),
            session_config: config.unwrap_or_default(),
        })
    }

    /// Create a new Tanpura instance
    pub fn create(&self, config: TanpuraAudioConfig) -> Result<String, Box<dyn std::error::Error>> {
        let mut id_counter = self.next_instance_id.lock().unwrap();
        let instance_id = format!("tanpura_{}", *id_counter);
        *id_counter += 1;
        drop(id_counter);

        let state = TanpuraState {
            state: PlaybackState::Stopped,
            cycle_count: 0,
            config: config.clone(),
        };

        let instance = TanpuraInstance {
            id: instance_id.clone(),
            config: Arc::new(Mutex::new(config)),
            state: Arc::new(Mutex::new(state)),
            running: Arc::new(Mutex::new(false)),
            thread_handle: None,
            events: TanpuraEvents::default(),
            debug_logs: Arc::new(Mutex::new(Vec::new())),
        };

        let mut instances = self.instances.lock().unwrap();
        instances.insert(instance_id.clone(), instance);

        Ok(instance_id)
    }

    /// Start playback for an instance
    pub fn start(&self, instance_id: &str) -> Result<(), Box<dyn std::error::Error>> {
        let mut instances = self.instances.lock().unwrap();
        let instance = instances.get_mut(instance_id)
            .ok_or_else(|| AudioError {
                code: "INSTANCE_NOT_FOUND".to_string(),
                message: format!("Instance {} not found", instance_id),
                recoverable: false,
            })?;

        // Check if already running
        if *instance.running.lock().unwrap() {
            return Ok(());
        }

        // Update state
        {
            let mut state = instance.state.lock().unwrap();
            state.state = PlaybackState::Playing;
        }

        // Start playback thread
        *instance.running.lock().unwrap() = true;
        let handle = self.spawn_playback_thread(
            instance_id.to_string(),
            Arc::clone(&instance.config),
            Arc::clone(&instance.state),
            Arc::clone(&instance.running),
            instance.events.clone(),
            Arc::clone(&instance.debug_logs),
        )?;

        instance.thread_handle = Some(handle);

        // Fire event
        if let Some(ref callback) = instance.events.on_playback_started {
            callback(instance_id);
        }

        Ok(())
    }

    /// Stop playback for an instance
    pub fn stop(&self, instance_id: &str) -> Result<(), Box<dyn std::error::Error>> {
        let mut instances = self.instances.lock().unwrap();
        let instance = instances.get_mut(instance_id)
            .ok_or_else(|| AudioError {
                code: "INSTANCE_NOT_FOUND".to_string(),
                message: format!("Instance {} not found", instance_id),
                recoverable: false,
            })?;

        // Stop running
        *instance.running.lock().unwrap() = false;

        // Wait for thread to finish
        if let Some(handle) = instance.thread_handle.take() {
            let _ = handle.join();
        }

        // Update state
        {
            let mut state = instance.state.lock().unwrap();
            state.state = PlaybackState::Stopped;
        }

        // Fire event
        if let Some(ref callback) = instance.events.on_playback_stopped {
            callback(instance_id);
        }

        Ok(())
    }

    /// Destroy instance and free resources
    pub fn destroy(&self, instance_id: &str) -> Result<(), Box<dyn std::error::Error>> {
        // Stop first
        let _ = self.stop(instance_id);

        // Remove from instances
        let mut instances = self.instances.lock().unwrap();
        instances.remove(instance_id);

        Ok(())
    }

    /// Cleanup all resources
    pub fn cleanup(&self) -> Result<(), Box<dyn std::error::Error>> {
        let instance_ids: Vec<String> = {
            let instances = self.instances.lock().unwrap();
            instances.keys().cloned().collect()
        };

        for id in instance_ids {
            let _ = self.destroy(&id);
        }

        Ok(())
    }

    // ============= REAL-TIME CONTROLS =============

    /// Update pitch (affects playback rate)
    pub fn set_pitch(&self, instance_id: &str, pitch: f32) {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    config.base_pitch = pitch.clamp(0.5, 2.0);
                }
            }
        }
    }

    /// Update fine tuning in cents
    pub fn set_fine_tuning(&self, instance_id: &str, cents: f32) {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    config.fine_tuning = cents.clamp(-50.0, 50.0);
                }
            }
        }
    }

    /// Update master volume
    pub fn set_volume(&self, instance_id: &str, volume: u8) {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    config.volume = volume.min(100);
                }
            }
        }
    }

    /// Update tempo (affects string delay timing)
    pub fn set_tempo(&self, instance_id: &str, tempo: f32) {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    config.tempo = tempo.clamp(0.2, 3.0);
                }
            }
        }
    }

    /// Update surpeti (drone) volume
    pub fn set_surpeti_volume(&self, instance_id: &str, volume: u8) {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    config.surpeti_volume = volume.min(100);
                    // TODO: Start/stop surpeti based on volume
                }
            }
        }
    }

    /// Update modal configuration (string pattern)
    pub fn update_modal_configuration(
        &self,
        instance_id: &str,
        modal_config: ModalConfiguration,
    ) -> Result<(), Box<dyn std::error::Error>> {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    config.modal_configuration = modal_config;
                }
            }
        }
        Ok(())
    }

    /// Enable/disable individual strings
    pub fn set_string_enabled(&self, instance_id: &str, string_index: usize, enabled: bool) {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                if let Ok(mut config) = instance.config.lock() {
                    let modal = &mut config.modal_configuration;
                    match string_index {
                        0 => modal.string1.enabled = enabled,
                        1 => {
                            if let Some(ref mut s2) = modal.string2 {
                                s2.enabled = enabled;
                            }
                        }
                        2 => modal.string3.enabled = enabled,
                        3 => modal.string4.enabled = enabled,
                        4 => modal.string5.enabled = enabled,
                        _ => {}
                    }
                }
            }
        }
    }

    // ============= STATE QUERIES =============

    /// Get current playback state
    pub fn get_state(&self, instance_id: &str) -> Option<TanpuraState> {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                return instance.state.lock().ok().map(|s| s.clone());
            }
        }
        None
    }

    /// Check if instance is currently playing
    pub fn is_playing(&self, instance_id: &str) -> bool {
        if let Some(state) = self.get_state(instance_id) {
            state.state == PlaybackState::Playing
        } else {
            false
        }
    }

    /// Get current cycle count
    pub fn get_cycle_count(&self, instance_id: &str) -> u64 {
        if let Some(state) = self.get_state(instance_id) {
            state.cycle_count
        } else {
            0
        }
    }

    /// Get debug logs for troubleshooting
    pub fn get_debug_logs(&self, instance_id: &str) -> Vec<String> {
        if let Ok(instances) = self.instances.lock() {
            if let Some(instance) = instances.get(instance_id) {
                return instance.debug_logs.lock().unwrap().clone();
            }
        }
        Vec::new()
    }

    // ============= INTERNAL METHODS =============

    /// Spawn playback thread for an instance
    fn spawn_playback_thread(
        &self,
        instance_id: String,
        config: Arc<Mutex<TanpuraAudioConfig>>,
        state: Arc<Mutex<TanpuraState>>,
        running: Arc<Mutex<bool>>,
        events: TanpuraEvents,
        _debug_logs: Arc<Mutex<Vec<String>>>,
    ) -> Result<thread::JoinHandle<()>, Box<dyn std::error::Error>> {
        let stream_handle = self.stream_handle.clone();

        let handle = thread::spawn(move || {
            // Initialize player pools (3 players per string type)
            let mut player_pools: HashMap<String, PlayerPool> = HashMap::new();

            let mut cycle_count = 0u64;
            let mut pattern_index = 0;
            let mut next_pluck_time = Instant::now();

            while *running.lock().unwrap() {
                // Get current configuration
                let current_config = config.lock().unwrap().clone();
                let pattern = StringPattern::from_modal_config(&current_config.modal_configuration);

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

                // Get string info
                if pattern_index >= pattern.strings.len() {
                    pattern_index = 0;
                }
                let string_info = &pattern.strings[pattern_index];

                // Calculate delay until next pluck
                let delay_ms = (string_info.delay_ms as f32 * current_config.tempo) as u64;

                // Skip if string disabled
                if !string_info.enabled {
                    next_pluck_time += Duration::from_millis(delay_ms);
                    pattern_index = (pattern_index + 1) % pattern.strings.len();
                    if pattern_index == 0 {
                        cycle_count += 1;
                        next_pluck_time += Duration::from_millis(500); // Cycle gap
                    }
                    continue;
                }

                // Play the string
                if let Some(file) = Asset::get(&string_info.asset_key) {
                    let cursor = Cursor::new(file.data);
                    if let Ok(source) = Decoder::new(cursor) {
                        if let Ok(sink) = SpatialSink::try_new(
                            &stream_handle,
                            [0.0, 0.0, 0.0],  // Emitter
                            [-0.2, 0.0, 0.0], // Left ear
                            [0.2, 0.0, 0.0],  // Right ear
                        ) {
                            // Calculate pitch with fine tuning
                            let cents_multiplier = 2f32.powf(current_config.fine_tuning / 1200.0);
                            let total_pitch = current_config.base_pitch
                                * string_info.transpose_ratio
                                * cents_multiplier;

                            let volume = current_config.volume as f32 / 100.0;

                            sink.set_volume(volume);
                            sink.append(source.speed(total_pitch));

                            // Store in pool
                            let pool = player_pools
                                .entry(string_info.asset_key.clone())
                                .or_insert_with(|| PlayerPool::new(3));
                            *pool.get_next() = Some(sink);

                            // Fire event
                            if let Some(ref callback) = events.on_string_plucked {
                                callback(&instance_id, pattern_index, string_info.note);
                            }
                        }
                    }
                }

                // Advance pattern
                next_pluck_time += Duration::from_millis(delay_ms);
                pattern_index = (pattern_index + 1) % pattern.strings.len();

                if pattern_index == 0 {
                    cycle_count += 1;
                    next_pluck_time += Duration::from_millis(500); // Cycle gap

                    // Update state
                    if let Ok(mut s) = state.lock() {
                        s.cycle_count = cycle_count;
                    }

                    // Fire event
                    if let Some(ref callback) = events.on_cycle_complete {
                        callback(&instance_id, cycle_count);
                    }
                }
            }
        });

        Ok(handle)
    }
}

impl Drop for TanpuraAudioEngine {
    fn drop(&mut self) {
        let _ = self.cleanup();
    }
}

// ============= LEGACY COMPATIBILITY =============

/// Legacy AudioEngine for backward compatibility
pub struct AudioEngine {
    engine: TanpuraAudioEngine,
    current_instance: Option<String>,
}

impl AudioEngine {
    pub fn new() -> Result<Self, Box<dyn std::error::Error>> {
        Ok(Self {
            engine: TanpuraAudioEngine::initialize(None)?,
            current_instance: None,
        })
    }

    pub fn start(&mut self) -> Result<(), Box<dyn std::error::Error>> {
        if self.current_instance.is_some() {
            return Ok(());
        }

        let config = TanpuraAudioConfig::default();
        let instance_id = self.engine.create(config)?;
        self.engine.start(&instance_id)?;
        self.current_instance = Some(instance_id);

        Ok(())
    }

    pub fn stop(&mut self) {
        if let Some(ref id) = self.current_instance {
            let _ = self.engine.stop(id);
            let _ = self.engine.destroy(id);
        }
        self.current_instance = None;
    }

    pub fn player(&self) -> Option<LegacyPlayerAdapter> {
        self.current_instance.as_ref().map(|id| {
            LegacyPlayerAdapter {
                engine: &self.engine,
                instance_id: id.clone(),
            }
        })
    }
}

/// Adapter to provide legacy player interface
pub struct LegacyPlayerAdapter<'a> {
    engine: &'a TanpuraAudioEngine,
    instance_id: String,
}

impl<'a> LegacyPlayerAdapter<'a> {
    pub fn set_pitch(&self, pitch: f32) {
        self.engine.set_pitch(&self.instance_id, pitch);
    }

    pub fn set_volume(&self, volume: f32) {
        self.engine.set_volume(&self.instance_id, (volume * 100.0) as u8);
    }

    pub fn set_tempo(&self, tempo: f32) {
        self.engine.set_tempo(&self.instance_id, tempo);
    }

    pub fn toggle_string(&self, string_index: usize) {
        if let Some(state) = self.engine.get_state(&self.instance_id) {
            let modal = &state.config.modal_configuration;
            let current_enabled = match string_index {
                0 => modal.string1.enabled,
                1 => modal.string2.as_ref().map(|s| s.enabled).unwrap_or(false),
                2 => modal.string3.enabled,
                3 => modal.string4.enabled,
                4 => modal.string5.enabled,
                _ => return,
            };
            self.engine.set_string_enabled(&self.instance_id, string_index, !current_enabled);
        }
    }

    pub fn set_string(&self, string_index: usize, enabled: bool) {
        self.engine.set_string_enabled(&self.instance_id, string_index, enabled);
    }
}

use std::collections::VecDeque;
use std::io::Cursor;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use crossterm::event::{self, Event, KeyCode};
use crossterm::terminal::{disable_raw_mode, enable_raw_mode};
use rodio::{Decoder, OutputStream, Source, SpatialSink};
use rust_embed::RustEmbed;

// --- Embedding assets ---
#[derive(RustEmbed)]
#[folder = "mp3/"]
struct Asset;

// --- Global constants ---
const BASE_PITCH_BEND: f32 = 0.89; // Base pitch multiplier for all sounds.
const EXTRA_TRANSITION_DELAY: f32 = 0.5; // Extra delay when transitioning from Kharaj to Pa.
const RIGHT_START_DELAY: f32 = 0.1; // Delay before starting the right player.
const FADE_OUT_SECONDS: f32 = 4.0;
const FADE_STEPS: u32 = 100;
const PITCH_STEP: f32 = 0.01; // How much to change pitch per key press

// Our audio pattern: a vector of tuples (file_path, base delay until the next pluck).
type Pattern = Vec<(&'static str, f32)>;

#[derive(Clone, Copy, Debug)]
enum StringType {
    Pa,
    Ni, 
    Sa1,
    Sa2,
    Kharaj,
}

struct TanpuraPlayer {
    name: String,
    pattern: Pattern,
    stream_handle: rodio::OutputStreamHandle,
    emitter: [f32; 3],
    left_ear: [f32; 3],
    right_ear: [f32; 3],
    sink_queue: Arc<Mutex<VecDeque<SpatialSink>>>,
    max_active_sinks: usize,
    running: Arc<Mutex<bool>>,
    complete_cycle: Arc<Mutex<bool>>,
    enabled: Arc<Mutex<bool>>,
    pitch_multiplier: Arc<Mutex<f32>>, // Dynamic pitch control
    string_enabled: Arc<Mutex<[bool; 5]>>, // Individual string control [Pa, Ni, Sa1, Sa2, Kharaj]
}

impl TanpuraPlayer {
    fn new(
        name: &str,
        pattern: Pattern,
        stream_handle: rodio::OutputStreamHandle,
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
            running: Arc::new(Mutex::new(true)),
            complete_cycle: Arc::new(Mutex::new(false)),
            enabled: Arc::new(Mutex::new(true)),
            pitch_multiplier: Arc::new(Mutex::new(BASE_PITCH_BEND)),
            string_enabled: Arc::new(Mutex::new([true; 5])), // All strings enabled by default
        }
    }

    /// Get the string type for a given pattern index
    fn get_string_type(pattern_index: usize) -> StringType {
        match pattern_index {
            0 => StringType::Pa,
            1 => StringType::Ni,
            2 => StringType::Sa1,
            3 => StringType::Sa2,
            4 => StringType::Kharaj,
            _ => StringType::Pa, // Default
        }
    }

    /// Spawns the plucking loop (runs on its own thread).
    fn spawn(&self) -> thread::JoinHandle<()> {
        let name = self.name.clone();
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

        thread::spawn(move || {
            let mut cycle_count = 0;
            let mut pattern_index = 0;
            let mut next_pluck_time = Instant::now();
            
            while *running.lock().unwrap() {
                // Wait until the scheduled pluck time.
                while Instant::now() < next_pluck_time {
                    if !*running.lock().unwrap() {
                        break;
                    }
                    thread::sleep(Duration::from_millis(1));
                }
                if !*running.lock().unwrap() {
                    break;
                }

                let (file_path, delay_until_next) = pattern[pattern_index];

                // Check whether this channel is enabled. If not, skip playing.
                if !*enabled.lock().unwrap() {
                    println!("{}: channel disabled, skipping file index {} (cycle {})", 
                             name, pattern_index, cycle_count + 1);
                    // Even if disabled, update the timing.
                    next_pluck_time += Duration::from_secs_f32(delay_until_next);
                    if pattern_index == pattern.len() - 1 {
                        next_pluck_time += Duration::from_secs_f32(EXTRA_TRANSITION_DELAY);
                    }
                    pattern_index = (pattern_index + 1) % pattern.len();
                    if pattern_index == 0 {
                        cycle_count += 1;
                        println!("{}: completed cycle {}", name, cycle_count);
                        if *complete_cycle.lock().unwrap() {
                            println!("{}: final cycle completed, exiting...", name);
                            *running.lock().unwrap() = false;
                        }
                    }
                    continue;
                }

                // Check if this specific string is enabled
                let strings = string_enabled.lock().unwrap();
                let string_type = Self::get_string_type(pattern_index);
                let is_string_enabled = strings[pattern_index];
                
                if !is_string_enabled {
                    println!("{}: string {:?} disabled, skipping file index {} (cycle {})", 
                             name, string_type, pattern_index, cycle_count + 1);
                    // Update timing even when string is disabled
                    next_pluck_time += Duration::from_secs_f32(delay_until_next);
                    if pattern_index == pattern.len() - 1 {
                        next_pluck_time += Duration::from_secs_f32(EXTRA_TRANSITION_DELAY);
                    }
                    pattern_index = (pattern_index + 1) % pattern.len();
                    if pattern_index == 0 {
                        cycle_count += 1;
                        println!("{}: completed cycle {}", name, cycle_count);
                        if *complete_cycle.lock().unwrap() {
                            println!("{}: final cycle completed, exiting...", name);
                            *running.lock().unwrap() = false;
                        }
                    }
                    continue;
                }

                // Strip the directory part. The asset key is just the file name.
                let asset_key = match file_path.rfind('/') {
                    Some(pos) => &file_path[pos + 1..],
                    None => file_path,
                };

                // Lookup the embedded asset.
                match Asset::get(asset_key) {
                    Some(file) => {
                        let cursor = Cursor::new(file.data);
                        match Decoder::new(cursor) {
                            Ok(source) => {
                                let spatial_sink = SpatialSink::try_new(
                                    &stream_handle,
                                    emitter,
                                    left_ear,
                                    right_ear,
                                )
                                .expect(&format!("{}: Failed to create SpatialSink", name));
                                
                                // Get current pitch multiplier
                                let current_pitch = *pitch_multiplier.lock().unwrap();
                                
                                println!(
                                    "{}: plucking {:?} (file index {}, cycle {}, pitch: {:.3})",
                                    name, string_type, pattern_index, cycle_count + 1, current_pitch
                                );
                                
                                spatial_sink.append(source.speed(current_pitch));

                                let mut queue = sink_queue.lock().unwrap();
                                queue.push_back(spatial_sink);
                                while queue.len() > max_active_sinks {
                                    queue.pop_front();
                                }
                            }
                            Err(e) => eprintln!("{}: Failed to decode {}: {}", name, asset_key, e),
                        }
                    }
                    None => eprintln!("{}: Could not find asset: {}", name, asset_key),
                }

                next_pluck_time += Duration::from_secs_f32(delay_until_next);
                if pattern_index == pattern.len() - 1 {
                    next_pluck_time += Duration::from_secs_f32(EXTRA_TRANSITION_DELAY);
                }
                pattern_index = (pattern_index + 1) % pattern.len();
                if pattern_index == 0 {
                    cycle_count += 1;
                    println!("{}: completed cycle {}", name, cycle_count);
                    if *complete_cycle.lock().unwrap() {
                        println!("{}: final cycle completed, exiting...", name);
                        *running.lock().unwrap() = false;
                    }
                }
            }
            println!("{}: plucking thread finished.", name);
        })
    }

    /// Signals the player to finish its current cycle (graceful shutdown).
    fn finish_cycle(&self) {
        let mut flag = self.complete_cycle.lock().unwrap();
        *flag = true;
    }

    /// Fade out any active sinks.
    fn fade_out(&self) {
        let fade_step_duration = Duration::from_secs_f32(FADE_OUT_SECONDS / FADE_STEPS as f32);
        let volume_step = 1.0 / FADE_STEPS as f32;
        let sink_queue = self.sink_queue.lock().unwrap();
        for step in 0..FADE_STEPS {
            let current_volume = 1.0 - (step as f32 * volume_step);
            let clamped_volume = current_volume.max(0.0);
            for sink in sink_queue.iter() {
                sink.set_volume(clamped_volume);
            }
            thread::sleep(fade_step_duration);
        }
        for sink in sink_queue.iter() {
            sink.set_volume(0.0);
            sink.stop();
        }
    }

    /// Sets the enabled flag for this channel.
    fn set_enabled(&self, value: bool) {
        let mut flag = self.enabled.lock().unwrap();
        *flag = value;
        println!("{}: channel enabled set to {}", self.name, value);
    }

    /// Adjusts the pitch multiplier
    fn adjust_pitch(&self, delta: f32) {
        let mut pitch = self.pitch_multiplier.lock().unwrap();
        *pitch = (*pitch + delta).max(0.5).min(2.0); // Clamp between 0.5x and 2.0x speed
        println!("{}: pitch adjusted to {:.3}", self.name, *pitch);
    }

    /// Sets the pitch multiplier directly
    fn set_pitch(&self, new_pitch: f32) {
        let mut pitch = self.pitch_multiplier.lock().unwrap();
        *pitch = new_pitch.max(0.5).min(2.0); // Clamp between 0.5x and 2.0x speed
        println!("{}: pitch set to {:.3}", self.name, *pitch);
    }

    /// Gets current pitch multiplier
    fn get_pitch(&self) -> f32 {
        *self.pitch_multiplier.lock().unwrap()
    }

    /// Toggle a specific string on/off
    fn toggle_string(&self, string_index: usize) {
        if string_index < 5 {
            let mut strings = self.string_enabled.lock().unwrap();
            strings[string_index] = !strings[string_index];
            let string_type = Self::get_string_type(string_index);
            println!("{}: string {:?} (index {}) set to {}", 
                     self.name, string_type, string_index, strings[string_index]);
        }
    }

    /// Set a specific string on/off
    #[allow(dead_code)]
    fn set_string(&self, string_index: usize, enabled: bool) {
        if string_index < 5 {
            let mut strings = self.string_enabled.lock().unwrap();
            strings[string_index] = enabled;
            let string_type = Self::get_string_type(string_index);
            println!("{}: string {:?} (index {}) set to {}", 
                     self.name, string_type, string_index, enabled);
        }
    }

    /// Get string status
    fn get_string_status(&self) -> [bool; 5] {
        *self.string_enabled.lock().unwrap()
    }

    /// Print current status
    fn print_status(&self) {
        let pitch = self.get_pitch();
        let strings = self.get_string_status();
        let enabled = *self.enabled.lock().unwrap();
        
        println!("\n{} Status:", self.name);
        println!("  Channel enabled: {}", enabled);
        println!("  Pitch: {:.3}", pitch);
        println!("  Strings:");
        println!("    Pa (0): {}", strings[0]);
        println!("    Ni (1): {}", strings[1]);
        println!("    Sa1 (2): {}", strings[2]);
        println!("    Sa2 (3): {}", strings[3]);
        println!("    Kharaj (4): {}", strings[4]);
    }
}

fn print_controls() {
    println!("\n=== CONTROLS ===");
    println!("q - Quit gracefully after current cycle");
    println!("l - Toggle left channel on/off");
    println!("r - Toggle right channel on/off");
    println!("s - Print status of both channels");
    println!();
    println!("PITCH CONTROLS:");
    println!("+ - Increase pitch for both channels");
    println!("- - Decrease pitch for both channels");
    println!("= - Reset pitch to base value");
    println!();
    println!("LEFT CHANNEL STRING CONTROLS:");
    println!("1 - Toggle Pa string (left)");
    println!("2 - Toggle Ni string (left)");
    println!("3 - Toggle Sa1 string (left)");
    println!("4 - Toggle Sa2 string (left)");
    println!("5 - Toggle Kharaj string (left)");
    println!();
    println!("RIGHT CHANNEL STRING CONTROLS (Shift + number):");
    println!("! - Toggle Pa string (right)");
    println!("@ - Toggle Ni string (right)");
    println!("# - Toggle Sa1 string (right)");
    println!("$ - Toggle Sa2 string (right)");
    println!("% - Toggle Kharaj string (right)");
    println!("================\n");
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Define the common audio pattern.
    let pattern: Pattern = vec![
        ("mp3/Tanpura_C#3_Pa.mp3", 0.9),
        ("mp3/Tanpura_C#3_Ni.mp3", 0.9),
        ("mp3/Tanpura_C#3_Sa.mp3", 0.5),
        ("mp3/Tanpura_C#3_Sa.mp3", 0.5),
        ("mp3/Tanpura_C#3_Kharaj.mp3", 0.6),
    ];
    let (_stream, stream_handle) = OutputStream::try_default()?;

    // Instantiate two players (Left and Right) with their spatial parameters.
    let left_player = TanpuraPlayer::new(
        "Left Player",
        pattern.clone(),
        stream_handle.clone(),
        [-1.0, 0.0, 0.0],
        [-1.2, 0.0, 0.0],
        [-0.8, 0.0, 0.0],
        20,
    );

    let right_player = TanpuraPlayer::new(
        "Right Player",
        pattern.clone(),
        stream_handle.clone(),
        [1.0, 0.0, 0.0],
        [0.8, 0.0, 0.0],
        [1.2, 0.0, 0.0],
        20,
    );

    print_controls();
    println!("Starting Tanpura players...");
    
    enable_raw_mode()?;
    let start_time = Instant::now();

    // Spawn the left player.
    let left_handle = left_player.spawn();

    // Insert a small delay before spawning the right player.
    thread::sleep(Duration::from_secs_f32(RIGHT_START_DELAY));
    let right_handle = right_player.spawn();

    // Main thread: monitor for user input.
    loop {
        if event::poll(Duration::from_millis(100))? {
            if let Event::Key(key_event) = event::read()? {
                match key_event.code {
                    KeyCode::Char('q') => {
                        println!("\n'q' pressed. Will exit after the current cycle (for both players)...");
                        left_player.finish_cycle();
                        right_player.finish_cycle();
                        break;
                    }
                    KeyCode::Char('l') => {
                        let current = *left_player.enabled.lock().unwrap();
                        left_player.set_enabled(!current);
                    }
                    KeyCode::Char('r') => {
                        let current = *right_player.enabled.lock().unwrap();
                        right_player.set_enabled(!current);
                    }
                    KeyCode::Char('s') => {
                        left_player.print_status();
                        right_player.print_status();
                    }
                    KeyCode::Char('+') | KeyCode::Char('=') if key_event.code == KeyCode::Char('=') => {
                        // Reset pitch to base value
                        left_player.set_pitch(BASE_PITCH_BEND);
                        right_player.set_pitch(BASE_PITCH_BEND);
                    }
                    KeyCode::Char('+') => {
                        left_player.adjust_pitch(PITCH_STEP);
                        right_player.adjust_pitch(PITCH_STEP);
                    }
                    KeyCode::Char('-') => {
                        left_player.adjust_pitch(-PITCH_STEP);
                        right_player.adjust_pitch(-PITCH_STEP);
                    }
                    // Left channel string controls
                    KeyCode::Char('1') => left_player.toggle_string(0), // Pa
                    KeyCode::Char('2') => left_player.toggle_string(1), // Ni
                    KeyCode::Char('3') => left_player.toggle_string(2), // Sa1
                    KeyCode::Char('4') => left_player.toggle_string(3), // Sa2
                    KeyCode::Char('5') => left_player.toggle_string(4), // Kharaj
                    // Right channel string controls (Shift + number)
                    KeyCode::Char('!') => right_player.toggle_string(0), // Pa
                    KeyCode::Char('@') => right_player.toggle_string(1), // Ni
                    KeyCode::Char('#') => right_player.toggle_string(2), // Sa1
                    KeyCode::Char('$') => right_player.toggle_string(3), // Sa2
                    KeyCode::Char('%') => right_player.toggle_string(4), // Kharaj
                    _ => {}
                }
            }
        }
        if !*left_player.running.lock().unwrap() && !*right_player.running.lock().unwrap() {
            break;
        }
    }

    // Wait for both players to finish.
    left_handle.join().expect("Left player thread panicked");
    right_handle.join().expect("Right player thread panicked");

    println!("Plucking finished. Fading out remaining sounds...");
    left_player.fade_out();
    right_player.fade_out();

    disable_raw_mode()?;
    println!("Playback stopped gracefully after {:.2} seconds.",
             start_time.elapsed().as_secs_f32());
    Ok(())
}
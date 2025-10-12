use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Tab {
    Tanpura,
    Settings,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum StringNote {
    Pa,
    Ni,
    Ma,
    Sa,
    Kharaj,
}

impl StringNote {
    pub fn as_str(&self) -> &str {
        match self {
            StringNote::Pa => "Pa",
            StringNote::Ni => "Ni",
            StringNote::Ma => "Ma",
            StringNote::Sa => "Sa",
            StringNote::Kharaj => "Kharaj",
        }
    }

    pub fn next(&self) -> Self {
        match self {
            StringNote::Pa => StringNote::Ni,
            StringNote::Ni => StringNote::Ma,
            StringNote::Ma => StringNote::Sa,
            StringNote::Sa => StringNote::Kharaj,
            StringNote::Kharaj => StringNote::Pa,
        }
    }

    pub fn prev(&self) -> Self {
        match self {
            StringNote::Pa => StringNote::Kharaj,
            StringNote::Ni => StringNote::Pa,
            StringNote::Ma => StringNote::Ni,
            StringNote::Sa => StringNote::Ma,
            StringNote::Kharaj => StringNote::Sa,
        }
    }
}

#[derive(Debug, Clone)]
pub struct StringConfig {
    pub note: StringNote,
    pub enabled: bool,
}

#[derive(Debug, Clone)]
pub struct TanpuraConfig {
    pub string1: StringConfig, // Pa/Ni/Ma
    pub string2: StringConfig, // Ni
    pub string3: StringConfig, // Sa (upper)
    pub string4: StringConfig, // Sa (middle)
    pub string5: StringConfig, // Kharaj (lower Sa)
}

impl Default for TanpuraConfig {
    fn default() -> Self {
        Self {
            string1: StringConfig {
                note: StringNote::Pa,
                enabled: true,
            },
            string2: StringConfig {
                note: StringNote::Ni,
                enabled: false,
            },
            string3: StringConfig {
                note: StringNote::Sa,
                enabled: true,
            },
            string4: StringConfig {
                note: StringNote::Sa,
                enabled: true,
            },
            string5: StringConfig {
                note: StringNote::Kharaj,
                enabled: true,
            },
        }
    }
}

pub struct App {
    pub should_quit: bool,
    pub current_tab: Tab,
    pub selected_item: usize,

    // Tanpura state
    pub is_playing: bool,
    pub volume: u8,
    pub pitch: f32,
    pub tempo: f32,
    pub tanpura_config: TanpuraConfig,

    // Settings
    pub theme_dark: bool,
    pub show_debug: bool,

    // Debug logs
    pub debug_logs: Arc<Mutex<Vec<String>>>,
}

impl Default for App {
    fn default() -> Self {
        Self {
            should_quit: false,
            current_tab: Tab::Tanpura,
            selected_item: 0,
            is_playing: false,
            volume: 100,
            pitch: 0.89,
            tempo: 1.0,
            tanpura_config: TanpuraConfig::default(),
            theme_dark: false,
            show_debug: false,
            debug_logs: Arc::new(Mutex::new(Vec::new())),
        }
    }
}

impl App {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn quit(&mut self) {
        self.should_quit = true;
    }

    pub fn next_tab(&mut self) {
        self.current_tab = match self.current_tab {
            Tab::Tanpura => Tab::Settings,
            Tab::Settings => Tab::Tanpura,
        };
        self.selected_item = 0;
    }

    pub fn previous_tab(&mut self) {
        self.next_tab(); // Only 2 tabs, so next = previous
    }

    pub fn next_item(&mut self) {
        let max_items = match self.current_tab {
            Tab::Tanpura => 9, // Play, Volume, Pitch, Tempo, 5 strings
            Tab::Settings => 2, // Theme, Debug
        };
        self.selected_item = (self.selected_item + 1) % max_items;
    }

    pub fn previous_item(&mut self) {
        let max_items = match self.current_tab {
            Tab::Tanpura => 9,
            Tab::Settings => 2,
        };
        self.selected_item = if self.selected_item == 0 {
            max_items - 1
        } else {
            self.selected_item - 1
        };
    }

    #[allow(dead_code)]
    pub fn toggle_playback(&mut self) {
        self.is_playing = !self.is_playing;
        self.log(format!("Playback: {}", if self.is_playing { "Started" } else { "Stopped" }));
    }

    pub fn adjust_volume(&mut self, delta: i16) {
        let new_volume = (self.volume as i16 + delta).clamp(0, 100) as u8;
        self.volume = new_volume;
        self.log(format!("Volume: {}%", self.volume));
    }

    pub fn adjust_pitch(&mut self, delta: f32) {
        self.pitch = (self.pitch + delta).clamp(0.5, 2.0);
        self.log(format!("Pitch: {:.3}x", self.pitch));
    }

    pub fn reset_pitch(&mut self) {
        self.pitch = 0.89;
        self.log("Pitch reset to 0.89x".to_string());
    }

    pub fn adjust_tempo(&mut self, delta: f32) {
        self.tempo = (self.tempo + delta).clamp(0.2, 3.0);
        self.log(format!("Tempo: {:.2}x", self.tempo));
    }

    pub fn toggle_string(&mut self, string_num: usize) {
        match string_num {
            1 => self.tanpura_config.string1.enabled = !self.tanpura_config.string1.enabled,
            2 => self.tanpura_config.string2.enabled = !self.tanpura_config.string2.enabled,
            3 => self.tanpura_config.string3.enabled = !self.tanpura_config.string3.enabled,
            4 => self.tanpura_config.string4.enabled = !self.tanpura_config.string4.enabled,
            5 => self.tanpura_config.string5.enabled = !self.tanpura_config.string5.enabled,
            _ => {}
        }
        self.log(format!("String {} toggled", string_num));
    }

    pub fn cycle_string_note(&mut self, string_num: usize, forward: bool) {
        let new_note = match string_num {
            1 => {
                let current = self.tanpura_config.string1.note;
                let new = if forward { current.next() } else { current.prev() };
                self.tanpura_config.string1.note = new;
                new
            }
            2 => {
                let current = self.tanpura_config.string2.note;
                let new = if forward { current.next() } else { current.prev() };
                self.tanpura_config.string2.note = new;
                new
            }
            _ => return,
        };

        self.log(format!("String {} note: {}", string_num, new_note.as_str()));
    }

    pub fn toggle_theme(&mut self) {
        self.theme_dark = !self.theme_dark;
        self.log(format!("Theme: {}", if self.theme_dark { "Dark" } else { "Light" }));
    }

    pub fn toggle_debug(&mut self) {
        self.show_debug = !self.show_debug;
    }

    pub fn log(&self, message: String) {
        if let Ok(mut logs) = self.debug_logs.lock() {
            let timestamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_secs();
            logs.push(format!("[{}] {}", timestamp % 10000, message));
            if logs.len() > 50 {
                logs.remove(0);
            }
        }
    }

    pub fn get_logs(&self) -> Vec<String> {
        self.debug_logs.lock().unwrap().clone()
    }
}

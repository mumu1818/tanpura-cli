use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyModifiers};
use std::time::Duration;

pub struct EventHandler;

impl EventHandler {
    pub fn new() -> Self {
        Self
    }

    pub fn poll(&self, timeout: Duration) -> std::io::Result<Option<Event>> {
        if event::poll(timeout)? {
            Ok(Some(event::read()?))
        } else {
            Ok(None)
        }
    }
}

pub fn handle_key_event(key: KeyEvent) -> KeyAction {
    match (key.code, key.modifiers) {
        // Quit
        (KeyCode::Char('q'), KeyModifiers::NONE) => KeyAction::Quit,
        (KeyCode::Char('c'), KeyModifiers::CONTROL) => KeyAction::Quit,
        (KeyCode::Esc, _) => KeyAction::Quit,

        // Tab navigation
        (KeyCode::Tab, KeyModifiers::NONE) => KeyAction::NextTab,
        (KeyCode::BackTab, _) | (KeyCode::Tab, KeyModifiers::SHIFT) => KeyAction::PreviousTab,

        // Item navigation
        (KeyCode::Down, _) | (KeyCode::Char('j'), KeyModifiers::NONE) => KeyAction::NextItem,
        (KeyCode::Up, _) | (KeyCode::Char('k'), KeyModifiers::NONE) => KeyAction::PreviousItem,

        // Actions
        (KeyCode::Enter, _) | (KeyCode::Char(' '), KeyModifiers::NONE) => KeyAction::Select,

        // Volume control
        (KeyCode::Char('+'), _) | (KeyCode::Char('='), _) => KeyAction::VolumeUp,
        (KeyCode::Char('-'), _) | (KeyCode::Char('_'), _) => KeyAction::VolumeDown,

        // Pitch control
        (KeyCode::Right, _) | (KeyCode::Char('l'), KeyModifiers::NONE) => KeyAction::PitchUp,
        (KeyCode::Left, _) | (KeyCode::Char('h'), KeyModifiers::NONE) => KeyAction::PitchDown,
        (KeyCode::Char('0'), _) => KeyAction::ResetPitch,

        // Tempo control
        (KeyCode::Char('>'), _) | (KeyCode::Char('.'), KeyModifiers::SHIFT) => KeyAction::TempoUp,
        (KeyCode::Char('<'), _) | (KeyCode::Char(','), KeyModifiers::SHIFT) => KeyAction::TempoDown,

        // String toggles
        (KeyCode::Char('1'), _) => KeyAction::ToggleString(1),
        (KeyCode::Char('2'), _) => KeyAction::ToggleString(2),
        (KeyCode::Char('3'), _) => KeyAction::ToggleString(3),
        (KeyCode::Char('4'), _) => KeyAction::ToggleString(4),
        (KeyCode::Char('5'), _) => KeyAction::ToggleString(5),

        // String note cycling
        (KeyCode::Char('['), _) => KeyAction::CycleNote(false),
        (KeyCode::Char(']'), _) => KeyAction::CycleNote(true),

        // Settings
        (KeyCode::Char('t'), _) => KeyAction::ToggleTheme,
        (KeyCode::Char('d'), _) => KeyAction::ToggleDebug,

        // Playback
        (KeyCode::Char('p'), _) => KeyAction::TogglePlayback,

        _ => KeyAction::None,
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum KeyAction {
    None,
    Quit,
    NextTab,
    PreviousTab,
    NextItem,
    PreviousItem,
    Select,
    VolumeUp,
    VolumeDown,
    PitchUp,
    PitchDown,
    ResetPitch,
    TempoUp,
    TempoDown,
    ToggleString(usize),
    CycleNote(bool), // true = forward, false = backward
    ToggleTheme,
    ToggleDebug,
    TogglePlayback,
}

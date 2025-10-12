mod audio;
mod tui;

use crossterm::{
    event::{DisableMouseCapture, EnableMouseCapture, Event},
    execute,
    terminal::{disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen},
};
use ratatui::{backend::CrosstermBackend, Terminal};
use std::{
    error::Error,
    io,
    time::{Duration, Instant},
};

use audio::AudioEngine;
use tui::event::{handle_key_event, KeyAction};
use tui::{App, EventHandler};

fn main() -> Result<(), Box<dyn Error>> {
    // Setup audio engine
    let mut audio_engine = AudioEngine::new()?;

    // Setup terminal
    enable_raw_mode()?;
    let mut stdout = io::stdout();
    execute!(stdout, EnterAlternateScreen, EnableMouseCapture)?;
    let backend = CrosstermBackend::new(stdout);
    let mut terminal = Terminal::new(backend)?;

    // Create app state
    let mut app = App::new();
    let event_handler = EventHandler::new();

    // Main loop
    let tick_rate = Duration::from_millis(100);
    let mut last_tick = Instant::now();

    let result = run_app(
        &mut terminal,
        &mut app,
        &event_handler,
        tick_rate,
        &mut last_tick,
        &mut audio_engine,
    );

    // Cleanup
    audio_engine.stop();

    // Restore terminal
    disable_raw_mode()?;
    execute!(
        terminal.backend_mut(),
        LeaveAlternateScreen,
        DisableMouseCapture
    )?;
    terminal.show_cursor()?;

    if let Err(err) = result {
        println!("Error: {}", err);
    }

    Ok(())
}

fn run_app<B: ratatui::backend::Backend>(
    terminal: &mut Terminal<B>,
    app: &mut App,
    event_handler: &EventHandler,
    tick_rate: Duration,
    last_tick: &mut Instant,
    audio_engine: &mut AudioEngine,
) -> io::Result<()> {
    loop {
        terminal.draw(|f| tui::ui::draw(f, app))?;

        let timeout = tick_rate
            .checked_sub(last_tick.elapsed())
            .unwrap_or_else(|| Duration::from_secs(0));

        if let Some(event) = event_handler.poll(timeout)? {
            if let Event::Key(key) = event {
                let action = handle_key_event(key);
                handle_action(app, action, audio_engine);
            }
        }

        if last_tick.elapsed() >= tick_rate {
            *last_tick = Instant::now();
        }

        if app.should_quit {
            return Ok(());
        }
    }
}

fn handle_action(app: &mut App, action: KeyAction, audio_engine: &mut AudioEngine) {
    match action {
        KeyAction::Quit => app.quit(),
        KeyAction::NextTab => app.next_tab(),
        KeyAction::PreviousTab => app.previous_tab(),
        KeyAction::NextItem => app.next_item(),
        KeyAction::PreviousItem => app.previous_item(),
        KeyAction::Select => {
            match app.current_tab {
                tui::app::Tab::Tanpura => match app.selected_item {
                    0 => toggle_playback(app, audio_engine),
                    4..=8 => {
                        let string_num = app.selected_item - 3;
                        app.toggle_string(string_num);
                        if let Some(player) = audio_engine.player() {
                            player.toggle_string(string_num - 1);
                        }
                    }
                    _ => {}
                },
                tui::app::Tab::Settings => match app.selected_item {
                    0 => app.toggle_theme(),
                    1 => app.toggle_debug(),
                    _ => {}
                },
            }
        }
        KeyAction::VolumeUp => {
            app.adjust_volume(5);
            if let Some(player) = audio_engine.player() {
                player.set_volume(app.volume as f32 / 100.0);
            }
        }
        KeyAction::VolumeDown => {
            app.adjust_volume(-5);
            if let Some(player) = audio_engine.player() {
                player.set_volume(app.volume as f32 / 100.0);
            }
        }
        KeyAction::PitchUp => {
            app.adjust_pitch(0.01);
            if let Some(player) = audio_engine.player() {
                player.set_pitch(app.pitch);
            }
        }
        KeyAction::PitchDown => {
            app.adjust_pitch(-0.01);
            if let Some(player) = audio_engine.player() {
                player.set_pitch(app.pitch);
            }
        }
        KeyAction::ResetPitch => {
            app.reset_pitch();
            if let Some(player) = audio_engine.player() {
                player.set_pitch(app.pitch);
            }
        }
        KeyAction::TempoUp => {
            app.adjust_tempo(0.1);
            if let Some(player) = audio_engine.player() {
                player.set_tempo(app.tempo);
            }
        }
        KeyAction::TempoDown => {
            app.adjust_tempo(-0.1);
            if let Some(player) = audio_engine.player() {
                player.set_tempo(app.tempo);
            }
        }
        KeyAction::FineTuningUp => {
            app.adjust_fine_tuning(1.0);
            // TODO: Apply to audio engine when implemented
        }
        KeyAction::FineTuningDown => {
            app.adjust_fine_tuning(-1.0);
            // TODO: Apply to audio engine when implemented
        }
        KeyAction::ResetFineTuning => {
            app.reset_fine_tuning();
            // TODO: Apply to audio engine when implemented
        }
        KeyAction::SurpetiVolumeUp => {
            app.adjust_surpeti_volume(5);
            // TODO: Apply to audio engine when implemented
        }
        KeyAction::SurpetiVolumeDown => {
            app.adjust_surpeti_volume(-5);
            // TODO: Apply to audio engine when implemented
        }
        KeyAction::ToggleString(n) => {
            app.toggle_string(n);
            if let Some(player) = audio_engine.player() {
                player.toggle_string(n - 1);
            }
        }
        KeyAction::CycleNote(forward) => {
            if app.selected_item >= 4 && app.selected_item <= 5 {
                let string_num = app.selected_item - 3;
                app.cycle_string_note(string_num, forward);
            }
        }
        KeyAction::ToggleTheme => app.toggle_theme(),
        KeyAction::ToggleDebug => app.toggle_debug(),
        KeyAction::TogglePlayback => toggle_playback(app, audio_engine),
        KeyAction::None => {}
    }
}

fn toggle_playback(app: &mut App, audio_engine: &mut AudioEngine) {
    if app.is_playing {
        audio_engine.stop();
        app.is_playing = false;
        app.log("Playback stopped".to_string());
    } else {
        match audio_engine.start() {
            Ok(_) => {
                app.is_playing = true;
                app.log("Playback started".to_string());

                // Apply current app settings to player
                if let Some(player) = audio_engine.player() {
                    player.set_pitch(app.pitch);
                    player.set_volume(app.volume as f32 / 100.0);
                    player.set_tempo(app.tempo);

                    // Apply string configuration
                    let config = &app.tanpura_config;
                    player.set_string(0, config.string1.enabled);
                    player.set_string(1, config.string2.enabled);
                    player.set_string(2, config.string3.enabled);
                    player.set_string(3, config.string4.enabled);
                    player.set_string(4, config.string5.enabled);
                }
            }
            Err(e) => {
                app.log(format!("Failed to start playback: {}", e));
            }
        }
    }
}

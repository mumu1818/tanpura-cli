use ratatui::{
    layout::{Alignment, Constraint, Direction, Layout, Rect},
    style::{Color, Modifier, Style, Stylize},
    text::{Line, Span, Text},
    widgets::{Block, Borders, Gauge, List, ListItem, Paragraph, Tabs, Wrap},
    Frame,
};

use super::app::{App, Tab};

pub fn draw(f: &mut Frame, app: &App) {
    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(3), // Header
            Constraint::Min(0),    // Content
            Constraint::Length(3), // Footer
        ])
        .split(f.area());

    draw_header(f, app, chunks[0]);

    match app.current_tab {
        Tab::Tanpura => draw_tanpura_tab(f, app, chunks[1]),
        Tab::Settings => draw_settings_tab(f, app, chunks[1]),
    }

    draw_footer(f, app, chunks[2]);
}

fn draw_header(f: &mut Frame, app: &App, area: Rect) {
    let (bg, fg) = get_theme_colors(app.theme_dark);

    let titles = vec!["Tanpura", "Settings"];
    let tabs = Tabs::new(titles)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("🎵 Tanpura TUI")
                .style(Style::default().bg(bg).fg(fg)),
        )
        .select(match app.current_tab {
            Tab::Tanpura => 0,
            Tab::Settings => 1,
        })
        .style(Style::default().fg(fg))
        .highlight_style(
            Style::default()
                .fg(Color::Yellow)
                .add_modifier(Modifier::BOLD),
        );

    f.render_widget(tabs, area);
}

fn draw_tanpura_tab(f: &mut Frame, app: &App, area: Rect) {
    let (bg, fg) = get_theme_colors(app.theme_dark);

    let chunks = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(60), Constraint::Percentage(40)])
        .split(area);

    // Left: Controls
    let left_chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(5),  // Playback control
            Constraint::Length(5),  // Volume
            Constraint::Length(5),  // Pitch
            Constraint::Length(5),  // Fine Tuning
            Constraint::Length(5),  // Tempo
            Constraint::Length(5),  // Surpeti Volume
            Constraint::Min(10),    // Strings
        ])
        .split(chunks[0]);

    // Playback Control
    let status = if app.is_playing { "🎼 Playing" } else { "⏸  Stopped" };
    let playback_text = vec![
        Line::from(vec![
            Span::styled("Status: ", Style::default().fg(fg)),
            Span::styled(
                status,
                Style::default()
                    .fg(if app.is_playing { Color::Green } else { Color::Red })
                    .add_modifier(Modifier::BOLD),
            ),
        ]),
        Line::from(Span::styled(
            "Press [P] or [Space] to toggle playback",
            Style::default().fg(Color::DarkGray),
        )),
    ];
    let playback = Paragraph::new(playback_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("Playback")
                .style(Style::default().bg(bg).fg(fg)),
        )
        .alignment(Alignment::Left);
    f.render_widget(playback, left_chunks[0]);

    // Volume Control
    let volume_gauge = Gauge::default()
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title(format!("Volume: {}%", app.volume))
                .style(Style::default().bg(bg).fg(fg)),
        )
        .gauge_style(Style::default().fg(Color::Cyan))
        .ratio(app.volume as f64 / 100.0)
        .label(format!("{}%", app.volume));
    f.render_widget(volume_gauge, left_chunks[1]);

    // Pitch Control
    let pitch_text = vec![
        Line::from(vec![
            Span::styled("Pitch: ", Style::default().fg(fg)),
            Span::styled(
                format!("{:.3}x", app.pitch),
                Style::default()
                    .fg(Color::Yellow)
                    .add_modifier(Modifier::BOLD),
            ),
        ]),
        Line::from(Span::styled(
            "[←/→] adjust  [0] reset",
            Style::default().fg(Color::DarkGray),
        )),
    ];
    let pitch = Paragraph::new(pitch_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("Pitch")
                .style(Style::default().bg(bg).fg(fg)),
        );
    f.render_widget(pitch, left_chunks[2]);

    // Fine Tuning Control
    let fine_tuning_text = vec![
        Line::from(vec![
            Span::styled("Fine Tuning: ", Style::default().fg(fg)),
            Span::styled(
                format!("{:+.1} cents", app.fine_tuning),
                Style::default()
                    .fg(if app.fine_tuning.abs() < 0.1 { Color::Green } else { Color::Cyan })
                    .add_modifier(Modifier::BOLD),
            ),
        ]),
        Line::from(Span::styled(
            "[F/Shift+F] adjust  [R] reset",
            Style::default().fg(Color::DarkGray),
        )),
    ];
    let fine_tuning = Paragraph::new(fine_tuning_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("Fine Tuning")
                .style(Style::default().bg(bg).fg(fg)),
        );
    f.render_widget(fine_tuning, left_chunks[3]);

    // Tempo Control
    let tempo_text = vec![
        Line::from(vec![
            Span::styled("Tempo: ", Style::default().fg(fg)),
            Span::styled(
                format!("{:.2}x", app.tempo),
                Style::default()
                    .fg(Color::Magenta)
                    .add_modifier(Modifier::BOLD),
            ),
        ]),
        Line::from(Span::styled(
            "[</>] adjust speed",
            Style::default().fg(Color::DarkGray),
        )),
    ];
    let tempo = Paragraph::new(tempo_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("Tempo")
                .style(Style::default().bg(bg).fg(fg)),
        );
    f.render_widget(tempo, left_chunks[4]);

    // Surpeti Volume Control
    let surpeti_gauge = Gauge::default()
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title(format!("Surpeti (Drone): {}%", app.surpeti_volume))
                .style(Style::default().bg(bg).fg(fg)),
        )
        .gauge_style(Style::default().fg(if app.surpeti_volume > 0 { Color::LightBlue } else { Color::DarkGray }))
        .ratio(app.surpeti_volume as f64 / 100.0)
        .label(format!("{}%", app.surpeti_volume));
    f.render_widget(surpeti_gauge, left_chunks[5]);

    // String Configuration
    let string_items = vec![
        format!(
            "[1] String 1 ({}) {}",
            app.tanpura_config.string1.note.as_str(),
            if app.tanpura_config.string1.enabled { "✓" } else { "✗" }
        ),
        format!(
            "[2] String 2 ({}) {}",
            app.tanpura_config.string2.note.as_str(),
            if app.tanpura_config.string2.enabled { "✓" } else { "✗" }
        ),
        format!(
            "[3] String 3 (Sa) {}",
            if app.tanpura_config.string3.enabled { "✓" } else { "✗" }
        ),
        format!(
            "[4] String 4 (Sa) {}",
            if app.tanpura_config.string4.enabled { "✓" } else { "✗" }
        ),
        format!(
            "[5] String 5 (Kharaj) {}",
            if app.tanpura_config.string5.enabled { "✓" } else { "✗" }
        ),
    ];

    let strings: Vec<ListItem> = string_items
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let style = if i + 4 == app.selected_item && app.current_tab == Tab::Tanpura {
                Style::default()
                    .fg(Color::Yellow)
                    .add_modifier(Modifier::BOLD)
            } else if s.contains("✓") {
                Style::default().fg(Color::Green)
            } else {
                Style::default().fg(fg)
            };
            ListItem::new(s.clone()).style(style)
        })
        .collect();

    let strings_list = List::new(strings)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("String Configuration")
                .style(Style::default().bg(bg).fg(fg)),
        );
    f.render_widget(strings_list, left_chunks[6]);

    // Right: Info & Debug
    let right_chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(16), Constraint::Min(10)])
        .split(chunks[1]);

    // Info Panel
    let info_text = vec![
        Line::from(Span::styled("Controls:", Style::default().fg(Color::Yellow).bold())),
        Line::from(""),
        Line::from(Span::styled("P/Space - Play/Pause", Style::default().fg(fg))),
        Line::from(Span::styled("+/- - Volume", Style::default().fg(fg))),
        Line::from(Span::styled("←/→ - Pitch  [0] Reset", Style::default().fg(fg))),
        Line::from(Span::styled("F/Shift+F - Fine Tune  [R] Reset", Style::default().fg(fg))),
        Line::from(Span::styled("</> - Tempo", Style::default().fg(fg))),
        Line::from(Span::styled("S/Shift+S - Surpeti Vol", Style::default().fg(fg))),
        Line::from(Span::styled("1-5 - Toggle strings", Style::default().fg(fg))),
        Line::from(Span::styled("[/] - Change string note", Style::default().fg(fg))),
        Line::from(Span::styled("Tab - Switch tabs", Style::default().fg(fg))),
        Line::from(Span::styled("Q/Esc - Quit", Style::default().fg(fg))),
    ];

    let info = Paragraph::new(info_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("Help")
                .style(Style::default().bg(bg).fg(fg)),
        )
        .wrap(Wrap { trim: true });
    f.render_widget(info, right_chunks[0]);

    // Debug Logs
    if app.show_debug {
        let logs = app.get_logs();
        let log_items: Vec<ListItem> = logs
            .iter()
            .rev()
            .take(20)
            .map(|log| ListItem::new(log.clone()).style(Style::default().fg(Color::DarkGray)))
            .collect();

        let logs_list = List::new(log_items).block(
            Block::default()
                .borders(Borders::ALL)
                .title("Debug Logs")
                .style(Style::default().bg(bg).fg(fg)),
        );
        f.render_widget(logs_list, right_chunks[1]);
    } else {
        let placeholder = Paragraph::new(Text::styled(
            "Debug logs disabled.\nPress 'D' to toggle.",
            Style::default().fg(Color::DarkGray),
        ))
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("Debug Logs")
                .style(Style::default().bg(bg).fg(fg)),
        )
        .alignment(Alignment::Center);
        f.render_widget(placeholder, right_chunks[1]);
    }
}

fn draw_settings_tab(f: &mut Frame, app: &App, area: Rect) {
    let (bg, fg) = get_theme_colors(app.theme_dark);

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(10), Constraint::Min(10)])
        .split(area);

    // Settings options
    let settings_items = vec![
        format!(
            "[T] Theme: {}",
            if app.theme_dark { "Dark" } else { "Light" }
        ),
        format!("[D] Debug Logs: {}", if app.show_debug { "On" } else { "Off" }),
    ];

    let settings: Vec<ListItem> = settings_items
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let style = if i == app.selected_item && app.current_tab == Tab::Settings {
                Style::default()
                    .fg(Color::Yellow)
                    .add_modifier(Modifier::BOLD)
            } else {
                Style::default().fg(fg)
            };
            ListItem::new(s.clone()).style(style)
        })
        .collect();

    let settings_list = List::new(settings).block(
        Block::default()
            .borders(Borders::ALL)
            .title("Settings")
            .style(Style::default().bg(bg).fg(fg)),
    );
    f.render_widget(settings_list, chunks[0]);

    // About
    let about_text = vec![
        Line::from(Span::styled(
            "Tanpura - Digital Indian Classical Drone Instrument",
            Style::default().fg(Color::Cyan).bold(),
        )),
        Line::from(""),
        Line::from(Span::styled("Version: 0.1.0", Style::default().fg(fg))),
        Line::from(Span::styled("Built with Rust + Ratatui", Style::default().fg(fg))),
        Line::from(""),
        Line::from(Span::styled(
            "A realistic simulation of the traditional Tanpura",
            Style::default().fg(Color::DarkGray),
        )),
        Line::from(Span::styled(
            "with spatial audio and authentic string patterns.",
            Style::default().fg(Color::DarkGray),
        )),
    ];

    let about = Paragraph::new(about_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .title("About")
                .style(Style::default().bg(bg).fg(fg)),
        )
        .alignment(Alignment::Left);
    f.render_widget(about, chunks[1]);
}

fn draw_footer(f: &mut Frame, app: &App, area: Rect) {
    let (bg, fg) = get_theme_colors(app.theme_dark);

    let footer_text = vec![Line::from(vec![
        Span::styled("Tab", Style::default().fg(Color::Yellow).bold()),
        Span::styled(": Switch  ", Style::default().fg(fg)),
        Span::styled("Q", Style::default().fg(Color::Yellow).bold()),
        Span::styled(": Quit  ", Style::default().fg(fg)),
        Span::styled("P", Style::default().fg(Color::Yellow).bold()),
        Span::styled(": Play/Pause  ", Style::default().fg(fg)),
        Span::styled("D", Style::default().fg(Color::Yellow).bold()),
        Span::styled(": Debug", Style::default().fg(fg)),
    ])];

    let footer = Paragraph::new(footer_text)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .style(Style::default().bg(bg).fg(fg)),
        )
        .alignment(Alignment::Center);

    f.render_widget(footer, area);
}

fn get_theme_colors(dark: bool) -> (Color, Color) {
    if dark {
        (Color::Black, Color::White)
    } else {
        (Color::White, Color::Black)
    }
}

//! Terminal User Interface (TUI) module
//!
//! This module provides a complete terminal-based interface for the Tanpura application,
//! including application state management, UI rendering, and event handling.

pub mod app;
pub mod event;
pub mod ui;

pub use app::App;
pub use event::EventHandler;

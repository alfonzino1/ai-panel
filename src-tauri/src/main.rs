#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;

use commands::AppState;
use tauri::Manager;

/**
 * Entry point of the Tauri application.
 * Sets up the window, application state, and registers IPC commands.
 */
fn main() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::check_opencode_health,
            commands::list_opencode_agents,
            commands::create_opencode_session,
            commands::send_opencode_message,
            commands::abort_opencode_session,
            commands::connect_opencode,
        ])
        .setup(|app| {
            let _window = app
                .get_webview_window("main")
                .expect("main window not found");

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}

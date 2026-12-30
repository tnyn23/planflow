// Composition Root cua PlanFlow Desktop (Tauri v2): noi 4 module Rust va dang ky 22 lenh IPC
mod commands;
mod seed;
mod state;

use tauri::Manager;

use crate::state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .setup(|app| {
            let db_path = app
                .path()
                .app_data_dir()
                .map(|dir| dir.join("planflow.db"))
                .unwrap_or_else(|_| std::path::PathBuf::from("planflow.db"));

            let app_state = AppState::open_file(&db_path)
                .map_err(|err| std::io::Error::other(err.to_string()))?;
            seed::ensure_starter_seed(&app_state)
                .map_err(|err| std::io::Error::other(err.to_string()))?;
            app.manage(app_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::tasks_list_by_day,
            commands::tasks_list_week,
            commands::tasks_count_yesterday_unfinished,
            commands::tasks_quick_capture,
            commands::tasks_manual_update,
            commands::tasks_unlock_field,
            commands::tasks_reclassify_unlocked,
            commands::tasks_soft_delete,
            commands::tasks_restore,
            commands::tasks_rollover_yesterday,
            commands::milestones_list,
            commands::milestones_create,
            commands::milestones_update,
            commands::milestones_soft_delete,
            commands::ai_run_daily_review,
            commands::ai_get_latest_review,
            commands::ai_apply_suggestion,
            commands::settings_get,
            commands::settings_update,
            commands::workspace_get_blob,
            commands::workspace_set_blob,
            commands::workspace_seed_starter_data,
            commands::ai_get_config,
            commands::ai_save_config,
            commands::ai_set_api_key,
            commands::ai_clear_api_key,
            commands::ai_test_connection,
            commands::ai_chat,
            commands::ai_rewrite_note,
            commands::ai_transcribe_audio,
            commands::ai_plan_milestone,
            commands::ai_reclassify_task,
            commands::ai_get_token_usage,
            commands::ai_list_learning_examples,
            commands::ai_add_learning_example,
            commands::ai_delete_learning_example,
        ]);

    if let Err(err) = builder.run(tauri::generate_context!()) {
        eprintln!("Failed to run PlanFlow desktop host: {err}");
    }
}

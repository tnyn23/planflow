// Composition Root cua PlanFlow Desktop (Tauri v2): noi 4 module Rust, System Tray, Global Shortcut (G1), Thong bao (G3), Converter va Donut Ctrl+Keo
mod autostart;
mod backup;
mod commands;
mod converter;
mod donut_trigger;
mod meeting;
mod reminders;
mod seed;
mod state;

use std::sync::atomic::Ordering;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Manager, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, ShortcutState};

use crate::state::AppState;

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn toggle_quick_capture_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("quick-capture") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
        } else {
            let _ = win.center();
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
}

fn preopen_app_state() -> Option<AppState> {
    #[cfg(windows)]
    {
        let appdata = std::env::var_os("APPDATA")?;
        let data_dir = std::path::PathBuf::from(appdata).join("com.tnyn23.planflow");
        let db_path = data_dir.join("planflow.db");
        let backup_dir = data_dir.join("backups");
        AppState::open_file_with_backups(&db_path, backup_dir).ok()
    }
    #[cfg(not(windows))]
    {
        None
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        if shortcut.key == Code::KeyD {
                            donut_trigger::toggle_donut_center(app);
                        } else {
                            toggle_quick_capture_window(app);
                        }
                    }
                })
                .build(),
        );
    // Quan ly AppState truoc khi cua so WebView2 duoc tao de tranh race-condition IPC luc khoi dong
    if let Some(app_state) = preopen_app_state() {
        builder = builder.manage(app_state);
    }
    let builder = builder
        .on_window_event(|window, event| match (window.label(), event) {
            ("main", WindowEvent::CloseRequested { api, .. }) => {
                let keep_in_tray = window
                    .app_handle()
                    .try_state::<AppState>()
                    .map(|s| s.minimize_to_tray.load(Ordering::Relaxed))
                    .unwrap_or(true);
                if keep_in_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            ("quick-capture", WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                let _ = window.hide();
            }
            ("quick-capture", WindowEvent::Focused(false)) => {
                let _ = window.hide();
            }
            ("donut-overlay", WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
        })
        .setup(|app| {
            if app.try_state::<AppState>().is_none() {
                let data_dir = app
                    .path()
                    .app_data_dir()
                    .unwrap_or_else(|_| std::path::PathBuf::from("."));
                let db_path = data_dir.join("planflow.db");
                let backup_dir = data_dir.join("backups");

                let app_state = AppState::open_file_with_backups(&db_path, backup_dir)
                    .map_err(|err| std::io::Error::other(err.to_string()))?;
                app.manage(app_state);
            }
            let app_state = app.state::<AppState>();
            seed::ensure_starter_seed(&app_state)
                .map_err(|err| std::io::Error::other(err.to_string()))?;

            // Tu dong tao snapshot SQLite moi ngay (giu 14 ngay) va don thung rac qua 30 ngay (BR-004, BK3)
            if let Err(err) = backup::ensure_daily_snapshot(
                &app_state.db,
                &app_state.backup_dir,
                &backup::today_vn_iso(),
            ) {
                eprintln!("Auto snapshot skipped: {err}");
            }
            if let Err(err) = app_state.tasks.purge_expired_deleted(30) {
                eprintln!("Task trash purge skipped: {err}");
            }
            if let Err(err) = app_state.milestones.purge_expired_deleted(30) {
                eprintln!("Milestone trash purge skipped: {err}");
            }

            // Nap tuy chon desktop (G1/G3 + Donut Ctrl+Keo)
            let prefs = reminders::load_desktop_prefs(&app_state);
            app_state
                .minimize_to_tray
                .store(prefs.minimize_to_tray, Ordering::Relaxed);
            app_state
                .ctrl_drag_donut
                .store(prefs.ctrl_drag_donut, Ordering::Relaxed);

            // Dang ky phim tat ghi nhanh toan cuc (Alt+Shift+Space, fallback Ctrl+Shift+Space)
            let mut registered_shortcut = String::new();
            for candidate in ["Alt+Shift+Space", "Ctrl+Shift+Space"] {
                match app.global_shortcut().register(candidate) {
                    Ok(()) => {
                        registered_shortcut = candidate.to_string();
                        break;
                    }
                    Err(err) => {
                        eprintln!("Global shortcut '{candidate}' skipped: {err}");
                    }
                }
            }
            if let Ok(mut guard) = app_state.active_shortcut.lock() {
                *guard = registered_shortcut.clone();
            }

            // Dang ky phim tat mo nhanh Vong tron Donut (Alt+Shift+D)
            if let Err(err) = app.global_shortcut().register("Alt+Shift+D") {
                eprintln!("Global shortcut 'Alt+Shift+D' skipped: {err}");
            }

            // Tao System Tray chay nen (G1 + Donut)
            let quick_label = if registered_shortcut.is_empty() {
                "Ghi nhanh".to_string()
            } else {
                format!("Ghi nhanh ({registered_shortcut})")
            };
            let item_quick = MenuItem::with_id(app, "quick", quick_label, true, None::<&str>)?;
            let item_donut = MenuItem::with_id(
                app,
                "donut",
                "Vòng tròn Đổi file (Ctrl+Kéo / Alt+Shift+D)",
                true,
                None::<&str>,
            )?;
            let item_open = MenuItem::with_id(app, "open", "Mở PlanFlow", true, None::<&str>)?;
            let item_quit =
                MenuItem::with_id(app, "quit", "Thoát hẳn PlanFlow", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&item_quick, &item_donut, &item_open, &item_quit])?;

            let mut tray_builder = TrayIconBuilder::with_id("planflow-tray")
                .menu(&menu)
                .tooltip("PlanFlow — Kế hoạch, Ghi chú & Đổi file")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "quick" => toggle_quick_capture_window(app),
                    "donut" => donut_trigger::toggle_donut_center(app),
                    "open" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            if let Err(err) = tray_builder.build(app) {
                eprintln!("Tray icon skipped: {err}");
            }

            // Khi khoi dong cung Windows co --minimized thi an cua so chinh xuong khay he thong
            if std::env::args().any(|arg| arg == "--minimized") {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
            reminders::spawn_reminder_loop(app.handle().clone());
            donut_trigger::spawn_donut_trigger_loop(app.handle().clone());
            let ext_meetings_dir = app_state.meetings_dir.clone();
            let ext_mgr = std::sync::Arc::clone(&app_state.meeting_manager);
            meeting::spawn_extension_bridge(app.handle().clone(), ext_meetings_dir, ext_mgr);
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
            commands::ai_break_down_task,
            commands::trash_list,
            commands::trash_restore_task,
            commands::trash_purge_task,
            commands::trash_restore_milestone,
            commands::trash_purge_milestone,
            commands::backup_list_snapshots,
            commands::backup_create_snapshot_now,
            commands::backup_import_json,
            commands::open_external_url,
            commands::desktop_get_prefs,
            commands::desktop_save_prefs,
            commands::desktop_send_test_notification,
            commands::quick_capture_hide,
            commands::quick_capture_notify_saved,
            commands::converter_get_engines,
            commands::converter_convert_file,
            commands::converter_extract_document,
            commands::converter_export_note_docx,
            commands::converter_export_tasks_xlsx,
            commands::converter_fetch_url_image,
            commands::converter_open_in_explorer,
            commands::donut_hide,
            commands::donut_set_busy,
            commands::meeting_list_windows,
            commands::meeting_list_screens,
            commands::meeting_get_status,
            commands::meeting_start_app_recording,
            commands::meeting_start_screen_recording,
            commands::meeting_stop_app_recording,
            commands::meeting_process_recording,
            commands::meeting_list_records,
            commands::meeting_delete_record,
            commands::meeting_export_docx,
            commands::meeting_open_extension_folder,
            commands::meeting_get_extension_info,
            commands::meeting_reprocess_record,
            commands::meeting_stop_tab_recording,
            commands::meeting_set_include_mic,
            commands::meeting_get_media_url,
            commands::meeting_rename_record,
        ]);

    if let Err(err) = builder.run(tauri::generate_context!()) {
        eprintln!("Failed to run PlanFlow desktop host: {err}");
    }
}

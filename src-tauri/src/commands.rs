use std::sync::Arc;

use serde::Serialize;
use tauri::{Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

use planflow_ai_review_application::{
    AiAudioTranscribeDto, AiChatReplyDto, AiChatTurn, AiConnectionTestDto, AiLearningExampleDto,
    AiMilestonePlanDto, AiNoteRewriteDto, AiPageContext, AiReclassifyResultDto, AiReviewDto,
    AiTaskBreakdownDto, AiTokenUsageDto, CreateLearningExampleRequest,
};
use planflow_building_blocks_domain::DomainError;
use planflow_milestones_application::{
    CreateMilestoneRequest, MilestoneDto, UpdateMilestoneRequest,
};
use planflow_settings_backup_application::{
    AiConfigDto, AppSettingsDto, UpdateAiConfigRequest, UpdateSettingsRequest,
};
use planflow_tasks_application::{
    ManualUpdateTaskRequest, QuickCaptureRequest, RolloverResultDto, WorkItemDto,
};

use crate::backup::{self, BackupSnapshotInfo, ImportBackupResult};
use crate::converter::{
    self, ConvertFileRequest, ConvertFileResultDto, ConverterEnginesDto, ExtractedDocumentDto,
    FetchedImageDto,
};
use crate::meeting::{
    self, CapturableScreenDto, CapturableWindowDto, MeetingProcessRequest, MeetingRecordDto,
    MeetingRecordingStatusDto, MeetingStopResultDto,
};
use crate::reminders::{self, DesktopPrefs};
use crate::seed::{self, SeedStarterResult};
use crate::state::AppState;

#[derive(Debug, Clone, Serialize)]
pub struct TrashListDto {
    pub tasks: Vec<WorkItemDto>,
    pub milestones: Vec<MilestoneDto>,
}

// Chuan tra loi thong nhat qua Tauri IPC anh xa 1-1 tu DomainError
#[derive(Debug, Clone, Serialize)]
pub struct ApiError {
    pub code: String,
    pub message: String,
    pub kind: String,
}

impl From<DomainError> for ApiError {
    fn from(err: DomainError) -> Self {
        Self {
            code: err.code().to_string(),
            message: err.message().to_string(),
            kind: err.kind().as_str().to_string(),
        }
    }
}

type CmdResult<T> = Result<T, ApiError>;

#[tauri::command]
pub fn tasks_list_by_day(state: State<'_, AppState>, date: String) -> CmdResult<Vec<WorkItemDto>> {
    state.tasks.list_by_day(&date).map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_list_week(state: State<'_, AppState>) -> CmdResult<Vec<WorkItemDto>> {
    state.tasks.list_week().map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_count_yesterday_unfinished(
    state: State<'_, AppState>,
    today_date: String,
) -> CmdResult<usize> {
    state
        .tasks
        .count_yesterday_unfinished(&today_date)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_quick_capture(
    state: State<'_, AppState>,
    request: QuickCaptureRequest,
) -> CmdResult<WorkItemDto> {
    state.tasks.quick_capture(request).map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_manual_update(
    state: State<'_, AppState>,
    request: ManualUpdateTaskRequest,
) -> CmdResult<WorkItemDto> {
    state.tasks.manual_update(request).map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_unlock_field(
    state: State<'_, AppState>,
    id: String,
    field: String,
) -> CmdResult<WorkItemDto> {
    state
        .tasks
        .unlock_field(&id, &field)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_reclassify_unlocked(state: State<'_, AppState>, id: String) -> CmdResult<WorkItemDto> {
    state.tasks.reclassify_unlocked(&id).map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_soft_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    state.tasks.soft_delete(&id).map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_restore(state: State<'_, AppState>, id: String) -> CmdResult<WorkItemDto> {
    state
        .tasks
        .restore_soft_deleted(&id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn tasks_rollover_yesterday(
    state: State<'_, AppState>,
    today_date: String,
    target_date: Option<String>,
) -> CmdResult<RolloverResultDto> {
    state
        .tasks
        .rollover_yesterday(&today_date, target_date.as_deref())
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn milestones_list(state: State<'_, AppState>) -> CmdResult<Vec<MilestoneDto>> {
    state.milestones.list_milestones().map_err(ApiError::from)
}

#[tauri::command]
pub fn milestones_create(
    state: State<'_, AppState>,
    request: CreateMilestoneRequest,
) -> CmdResult<MilestoneDto> {
    state
        .milestones
        .create_milestone(request)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn milestones_update(
    state: State<'_, AppState>,
    request: UpdateMilestoneRequest,
) -> CmdResult<MilestoneDto> {
    state
        .milestones
        .update_milestone(request)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn milestones_soft_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    state
        .milestones
        .soft_delete_milestone(&id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_run_daily_review(
    state: State<'_, AppState>,
    date: String,
) -> CmdResult<AiReviewDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.run_daily_review(&date))
        .await
        .map_err(|err| ApiError {
            code: "AI_TASK_JOIN".to_string(),
            message: format!("AI worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_get_latest_review(
    state: State<'_, AppState>,
    date: String,
) -> CmdResult<Option<AiReviewDto>> {
    state
        .ai_review
        .get_latest_review(&date)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_apply_suggestion(
    state: State<'_, AppState>,
    suggestion_id: String,
) -> CmdResult<WorkItemDto> {
    state
        .ai_review
        .apply_suggestion(&suggestion_id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn settings_get(state: State<'_, AppState>) -> CmdResult<AppSettingsDto> {
    state.settings.get_settings().map_err(ApiError::from)
}

#[tauri::command]
pub fn settings_update(
    state: State<'_, AppState>,
    request: UpdateSettingsRequest,
) -> CmdResult<AppSettingsDto> {
    state
        .settings
        .update_settings(request)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn workspace_get_blob(state: State<'_, AppState>, key: String) -> CmdResult<Option<String>> {
    state
        .settings
        .get_workspace_blob(&key)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn workspace_set_blob(
    state: State<'_, AppState>,
    key: String,
    value_json: String,
) -> CmdResult<()> {
    state
        .settings
        .set_workspace_blob(&key, &value_json)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn workspace_seed_starter_data(
    state: State<'_, AppState>,
    base_date: String,
) -> CmdResult<SeedStarterResult> {
    seed::seed_starter_data_for_date(&state, &base_date).map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_get_config(state: State<'_, AppState>) -> CmdResult<AiConfigDto> {
    state.settings.get_ai_config().map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_save_config(
    state: State<'_, AppState>,
    request: UpdateAiConfigRequest,
) -> CmdResult<AiConfigDto> {
    state
        .settings
        .update_ai_config(request)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_set_api_key(
    state: State<'_, AppState>,
    provider: String,
    api_key: String,
) -> CmdResult<AiConfigDto> {
    state
        .settings
        .set_ai_api_key(&provider, &api_key)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_clear_api_key(state: State<'_, AppState>, provider: String) -> CmdResult<AiConfigDto> {
    state
        .settings
        .clear_ai_api_key(&provider)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_test_connection(state: State<'_, AppState>) -> CmdResult<AiConnectionTestDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.test_connection())
        .await
        .map_err(|err| ApiError {
            code: "AI_TASK_JOIN".to_string(),
            message: format!("AI worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_chat(
    state: State<'_, AppState>,
    date: String,
    message: String,
    history: Vec<AiChatTurn>,
    page_context: Option<AiPageContext>,
) -> CmdResult<AiChatReplyDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || {
        ai.chat_with_context(&date, &message, history, page_context)
    })
    .await
    .map_err(|err| ApiError {
        code: "AI_TASK_JOIN".to_string(),
        message: format!("AI worker error: {err}"),
        kind: "unexpected".to_string(),
    })?
    .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_rewrite_note(
    state: State<'_, AppState>,
    raw_text: String,
    mode: String,
) -> CmdResult<AiNoteRewriteDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.rewrite_note(&raw_text, &mode))
        .await
        .map_err(|err| ApiError {
            code: "AI_TASK_JOIN".to_string(),
            message: format!("AI worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_transcribe_audio(
    state: State<'_, AppState>,
    file_name: String,
    mime_type: String,
    base64_audio: String,
    mode: String,
) -> CmdResult<AiAudioTranscribeDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || {
        ai.transcribe_audio(&file_name, &mime_type, &base64_audio, &mode)
    })
    .await
    .map_err(|err| ApiError {
        code: "AI_TASK_JOIN".to_string(),
        message: format!("AI worker error: {err}"),
        kind: "unexpected".to_string(),
    })?
    .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_plan_milestone(
    state: State<'_, AppState>,
    milestone_id: String,
) -> CmdResult<AiMilestonePlanDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.plan_milestone_steps(&milestone_id))
        .await
        .map_err(|err| ApiError {
            code: "AI_TASK_JOIN".to_string(),
            message: format!("AI worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_reclassify_task(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<AiReclassifyResultDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.reclassify_task(&id))
        .await
        .map_err(|err| ApiError {
            code: "AI_TASK_JOIN".to_string(),
            message: format!("AI worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_get_token_usage(state: State<'_, AppState>) -> CmdResult<AiTokenUsageDto> {
    state
        .ai_review
        .get_token_usage_today()
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_list_learning_examples(
    state: State<'_, AppState>,
) -> CmdResult<Vec<AiLearningExampleDto>> {
    state
        .ai_review
        .list_learning_examples()
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_add_learning_example(
    state: State<'_, AppState>,
    request: CreateLearningExampleRequest,
) -> CmdResult<AiLearningExampleDto> {
    state
        .ai_review
        .add_learning_example(request)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn ai_delete_learning_example(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    state
        .ai_review
        .delete_learning_example(&id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn ai_break_down_task(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<AiTaskBreakdownDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.break_down_task(&id))
        .await
        .map_err(|err| ApiError {
            code: "AI_TASK_JOIN".to_string(),
            message: format!("AI worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn trash_list(state: State<'_, AppState>) -> CmdResult<TrashListDto> {
    let tasks = state.tasks.list_deleted().map_err(ApiError::from)?;
    let milestones = state
        .milestones
        .list_deleted_milestones()
        .map_err(ApiError::from)?;
    Ok(TrashListDto { tasks, milestones })
}

#[tauri::command]
pub fn trash_restore_task(state: State<'_, AppState>, id: String) -> CmdResult<WorkItemDto> {
    state
        .tasks
        .restore_soft_deleted(&id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn trash_purge_task(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    state.tasks.purge_deleted(&id).map_err(ApiError::from)
}

#[tauri::command]
pub fn trash_restore_milestone(state: State<'_, AppState>, id: String) -> CmdResult<MilestoneDto> {
    state
        .milestones
        .restore_milestone(&id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn trash_purge_milestone(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    state
        .milestones
        .purge_milestone(&id)
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn backup_list_snapshots(state: State<'_, AppState>) -> CmdResult<Vec<BackupSnapshotInfo>> {
    backup::list_snapshots(&state.backup_dir).map_err(ApiError::from)
}

#[tauri::command]
pub fn backup_create_snapshot_now(state: State<'_, AppState>) -> CmdResult<BackupSnapshotInfo> {
    backup::create_snapshot_now(&state.db, &state.backup_dir, &backup::now_vn_stamp())
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn backup_import_json(
    state: State<'_, AppState>,
    payload_json: String,
) -> CmdResult<ImportBackupResult> {
    backup::import_backup_json(&state, &payload_json).map_err(ApiError::from)
}

// Kiem tra URL chi cho phep giao thuc http/https va loai bo ky tu dieu khien/nguy hiem
fn validate_external_url(raw: &str) -> Result<String, ApiError> {
    let clean = raw.trim();
    if clean.is_empty() || clean.len() > 2048 {
        return Err(ApiError {
            code: "INVALID_URL".to_string(),
            message: "Lien ket rong hoac vuot qua gioi han 2048 ky tu.".to_string(),
            kind: "validation".to_string(),
        });
    }

    let lower = clean.to_ascii_lowercase();
    let scheme_len = if lower.starts_with("https://") {
        8
    } else if lower.starts_with("http://") {
        7
    } else {
        return Err(ApiError {
            code: "INVALID_URL_SCHEME".to_string(),
            message: "Chi ho tro mo lien ket http:// hoac https://.".to_string(),
            kind: "validation".to_string(),
        });
    };

    if clean.len() <= scheme_len {
        return Err(ApiError {
            code: "INVALID_URL".to_string(),
            message: "Lien ket thieu ten mien.".to_string(),
            kind: "validation".to_string(),
        });
    }

    if clean.chars().any(|c| {
        c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '<' | '>' | '`' | '\\')
    }) {
        return Err(ApiError {
            code: "INVALID_URL_CHARS".to_string(),
            message: "Lien ket chua khoang trang hoac ky tu khong hop le.".to_string(),
            kind: "validation".to_string(),
        });
    }

    Ok(clean.to_string())
}

#[tauri::command]
pub fn open_external_url(url: String) -> CmdResult<()> {
    let clean = validate_external_url(&url)?;

    // Goi thang trinh xu ly URL cua he dieu hanh, khong qua shell de tranh injection
    #[cfg(target_os = "windows")]
    let spawn_res = std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", &clean])
        .spawn();

    #[cfg(target_os = "macos")]
    let spawn_res = std::process::Command::new("open").arg(&clean).spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let spawn_res = std::process::Command::new("xdg-open").arg(&clean).spawn();

    spawn_res.map(|_| ()).map_err(|err| ApiError {
        code: "OPEN_URL_FAILED".to_string(),
        message: format!("Khong mo duoc trinh duyet mac dinh: {err}"),
        kind: "unexpected".to_string(),
    })
}

#[tauri::command]
pub fn desktop_get_prefs(state: State<'_, AppState>) -> CmdResult<DesktopPrefs> {
    let mut prefs = reminders::load_desktop_prefs(&state);
    prefs.launch_at_login = crate::autostart::is_autostart_enabled();
    Ok(prefs)
}

#[tauri::command]
pub fn desktop_save_prefs(
    state: State<'_, AppState>,
    prefs: DesktopPrefs,
) -> CmdResult<DesktopPrefs> {
    crate::autostart::set_autostart_enabled(prefs.launch_at_login).map_err(ApiError::from)?;
    reminders::save_desktop_prefs(&state, prefs).map_err(ApiError::from)
}

#[tauri::command]
pub fn desktop_send_test_notification(app: tauri::AppHandle) -> CmdResult<()> {
    app.notification()
        .builder()
        .title("PlanFlow — Thử nghiệm thông báo")
        .body("Thông báo nhắc việc Timebox và Hạn chót trên Windows đang hoạt động bình thường.")
        .show()
        .map_err(|err| ApiError {
            code: "NOTIFICATION_FAILED".to_string(),
            message: format!("Khong gui duoc thong bao Windows: {err}"),
            kind: "unexpected".to_string(),
        })
}

#[tauri::command]
pub fn quick_capture_hide(app: tauri::AppHandle) -> CmdResult<()> {
    if let Some(win) = app.get_webview_window("quick-capture") {
        win.hide().map_err(|err| ApiError {
            code: "WINDOW_HIDE_FAILED".to_string(),
            message: format!("Khong an duoc cua so ghi nhanh: {err}"),
            kind: "unexpected".to_string(),
        })?;
    }
    Ok(())
}

#[tauri::command]
pub fn quick_capture_notify_saved(app: tauri::AppHandle) -> CmdResult<()> {
    app.emit("planflow:data-updated", ())
        .map_err(|err| ApiError {
            code: "EVENT_EMIT_FAILED".to_string(),
            message: format!("Khong dong bo duoc su kien luu du lieu: {err}"),
            kind: "unexpected".to_string(),
        })
}

#[tauri::command]
pub fn converter_get_engines() -> ConverterEnginesDto {
    converter::detect_engines()
}

#[tauri::command]
pub async fn converter_convert_file(
    request: ConvertFileRequest,
) -> CmdResult<ConvertFileResultDto> {
    tauri::async_runtime::spawn_blocking(move || converter::convert_file(request))
        .await
        .map_err(|err| ApiError {
            code: "CONVERTER_TASK_JOIN".to_string(),
            message: format!("Converter worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn converter_extract_document(
    file_name: String,
    base64_data: String,
) -> CmdResult<ExtractedDocumentDto> {
    tauri::async_runtime::spawn_blocking(move || {
        converter::extract_document_text(&file_name, &base64_data)
    })
    .await
    .map_err(|err| ApiError {
        code: "CONVERTER_EXTRACT_JOIN".to_string(),
        message: format!("Extract worker error: {err}"),
        kind: "unexpected".to_string(),
    })?
    .map_err(ApiError::from)
}

#[tauri::command]
pub fn converter_export_note_docx(
    title: String,
    plain_text: String,
) -> CmdResult<ConvertFileResultDto> {
    converter::export_note_to_docx(&title, &plain_text).map_err(ApiError::from)
}

#[tauri::command]
pub fn converter_export_tasks_xlsx(
    title: String,
    rows: Vec<Vec<String>>,
) -> CmdResult<ConvertFileResultDto> {
    converter::export_tasks_to_xlsx(&title, &rows).map_err(ApiError::from)
}

#[tauri::command]
pub async fn converter_fetch_url_image(url: String) -> CmdResult<FetchedImageDto> {
    tauri::async_runtime::spawn_blocking(move || converter::fetch_image_from_url(&url))
        .await
        .map_err(|err| ApiError {
            code: "CONVERTER_FETCH_JOIN".to_string(),
            message: format!("Fetch worker error: {err}"),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn converter_open_in_explorer(path: String) -> CmdResult<()> {
    converter::open_path_in_explorer(&path).map_err(ApiError::from)
}

#[tauri::command]
pub fn donut_hide(app: tauri::AppHandle, state: State<'_, AppState>) -> CmdResult<()> {
    state
        .donut_busy
        .store(false, std::sync::atomic::Ordering::Relaxed);
    if let Some(win) = app.get_webview_window("donut-overlay") {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
pub fn donut_set_busy(state: State<'_, AppState>, busy: bool) -> CmdResult<()> {
    state
        .donut_busy
        .store(busy, std::sync::atomic::Ordering::Relaxed);
    Ok(())
}

// ===== Hop & Boc bang (M6) =====
#[tauri::command]
pub fn meeting_list_windows() -> CmdResult<Vec<CapturableWindowDto>> {
    meeting::list_capturable_windows().map_err(ApiError::from)
}

#[tauri::command]
pub async fn meeting_list_screens() -> CmdResult<Vec<CapturableScreenDto>> {
    tauri::async_runtime::spawn_blocking(meeting::list_capturable_screens)
        .await
        .map_err(|err| ApiError {
            code: "MEETING_JOIN".to_string(),
            message: err.to_string(),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn meeting_start_screen_recording(
    state: State<'_, AppState>,
    screen_name: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    mode: String,
    include_system_audio: bool,
    include_mic: bool,
    auto_stop_mins: u32,
    silence_stop_mins: u32,
) -> CmdResult<MeetingRecordingStatusDto> {
    meeting::start_screen_recording(
        state.meeting_manager.as_ref(),
        &state.meetings_dir,
        &screen_name,
        x,
        y,
        width,
        height,
        &mode,
        include_system_audio,
        include_mic,
        auto_stop_mins,
        silence_stop_mins,
    )
    .map_err(ApiError::from)
}

#[tauri::command]
pub fn meeting_get_status(state: State<'_, AppState>) -> MeetingRecordingStatusDto {
    state.meeting_manager.status()
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn meeting_start_app_recording(
    state: State<'_, AppState>,
    pid: u32,
    hwnd: Option<u64>,
    window_title: String,
    mode: String,
    include_mic: bool,
    auto_stop_mins: u32,
    silence_stop_mins: u32,
) -> CmdResult<MeetingRecordingStatusDto> {
    meeting::start_app_recording(
        state.meeting_manager.as_ref(),
        &state.meetings_dir,
        pid,
        hwnd.unwrap_or(0),
        &window_title,
        &mode,
        include_mic,
        auto_stop_mins,
        silence_stop_mins,
    )
    .map_err(ApiError::from)
}

#[tauri::command]
pub async fn meeting_stop_app_recording(
    state: State<'_, AppState>,
) -> CmdResult<MeetingStopResultDto> {
    let mgr = Arc::clone(&state.meeting_manager);
    tauri::async_runtime::spawn_blocking(move || meeting::stop_app_recording(mgr.as_ref()))
        .await
        .map_err(|err| ApiError {
            code: "MEETING_JOIN".to_string(),
            message: err.to_string(),
            kind: "unexpected".to_string(),
        })?
        .map_err(ApiError::from)
}

#[tauri::command]
pub async fn meeting_process_recording(
    state: State<'_, AppState>,
    request: MeetingProcessRequest,
) -> CmdResult<MeetingRecordDto> {
    let meetings_dir = state.meetings_dir.clone();
    let ai_review = Arc::clone(&state.ai_review);
    let settings = Arc::clone(&state.settings);
    let mgr = Arc::clone(&state.meeting_manager);
    let dedup_key = request
        .file_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);
    if let Some(ref k) = dedup_key {
        if !mgr.try_begin_processing(k) {
            return Err(ApiError {
                code: "MEETING_ALREADY_PROCESSING".to_string(),
                message: "Ban ghi nay dang duoc xu ly.".to_string(),
                kind: "conflict".to_string(),
            });
        }
    }
    let result = tauri::async_runtime::spawn_blocking(move || {
        meeting::process_meeting_recording(
            &meetings_dir,
            ai_review.as_ref(),
            settings.as_ref(),
            request,
        )
    })
    .await
    .map_err(|err| ApiError {
        code: "MEETING_JOIN".to_string(),
        message: err.to_string(),
        kind: "unexpected".to_string(),
    })?
    .map_err(ApiError::from);
    if let Some(ref k) = dedup_key {
        mgr.finish_processing(k);
    }
    result
}

#[tauri::command]
pub fn meeting_list_records(state: State<'_, AppState>) -> CmdResult<Vec<MeetingRecordDto>> {
    meeting::list_meeting_records(&state).map_err(ApiError::from)
}

#[tauri::command]
pub fn meeting_delete_record(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    meeting::delete_meeting_record(&state, &id).map_err(ApiError::from)
}

#[tauri::command]
pub fn meeting_export_docx(record: MeetingRecordDto) -> CmdResult<ConvertFileResultDto> {
    meeting::export_meeting_to_docx(&record).map_err(ApiError::from)
}

#[tauri::command]
pub fn meeting_open_extension_folder() -> CmdResult<String> {
    meeting::open_extension_folder().map_err(ApiError::from)
}

#[tauri::command]
pub fn meeting_get_extension_info() -> meeting::ExtensionInfoDto {
    meeting::get_extension_info()
}

#[tauri::command]
pub async fn meeting_reprocess_record(
    state: State<'_, AppState>,
    id: String,
    industry_context: String,
    custom_instructions: String,
) -> CmdResult<MeetingRecordDto> {
    let meetings_dir = state.meetings_dir.clone();
    let ai_review = Arc::clone(&state.ai_review);
    let settings = Arc::clone(&state.settings);
    let mgr = Arc::clone(&state.meeting_manager);
    let dedup_key = format!("reprocess:{id}");
    if !mgr.try_begin_processing(&dedup_key) {
        return Err(ApiError {
            code: "MEETING_ALREADY_PROCESSING".to_string(),
            message: "Biên bản này đang được bóc băng lại.".to_string(),
            kind: "conflict".to_string(),
        });
    }
    let result = tauri::async_runtime::spawn_blocking(move || {
        meeting::reprocess_meeting_record(
            &meetings_dir,
            ai_review.as_ref(),
            settings.as_ref(),
            &id,
            &industry_context,
            &custom_instructions,
        )
    })
    .await
    .map_err(|err| ApiError {
        code: "MEETING_JOIN".to_string(),
        message: err.to_string(),
        kind: "unexpected".to_string(),
    })?
    .map_err(ApiError::from);
    mgr.finish_processing(&dedup_key);
    result
}

#[tauri::command]
pub fn meeting_stop_tab_recording(state: State<'_, AppState>) -> CmdResult<()> {
    state.meeting_manager.request_tab_stop();
    Ok(())
}

#[tauri::command]
pub fn meeting_set_include_mic(state: State<'_, AppState>, enabled: bool) -> CmdResult<bool> {
    state.meeting_manager.set_include_mic(enabled);
    Ok(state.meeting_manager.include_mic())
}

#[tauri::command]
pub fn meeting_get_media_url(
    state: State<'_, AppState>,
    media_path: String,
) -> CmdResult<Option<String>> {
    Ok(meeting::build_media_stream_url(
        &state.meetings_dir,
        state.meeting_manager.as_ref(),
        &media_path,
    ))
}

#[tauri::command]
pub fn meeting_rename_record(
    state: State<'_, AppState>,
    id: String,
    title: String,
) -> CmdResult<MeetingRecordDto> {
    meeting::rename_meeting_record(&state, &id, &title).map_err(ApiError::from)
}

#[cfg(test)]
mod tests {
    use super::validate_external_url;

    #[test]
    fn validates_http_and_https_urls() {
        assert_eq!(
            validate_external_url(" https://example.com/path?a=1#b ").ok(),
            Some("https://example.com/path?a=1#b".to_string())
        );
        assert_eq!(
            validate_external_url("HTTP://docs.rs/tauri").ok(),
            Some("HTTP://docs.rs/tauri".to_string())
        );
    }

    #[test]
    fn rejects_invalid_or_unsafe_urls() {
        assert!(validate_external_url("").is_err());
        assert!(validate_external_url("https://").is_err());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("file:///C:/Windows/win.ini").is_err());
        assert!(validate_external_url("ftp://example.com").is_err());
        assert!(validate_external_url("https://example.com/a b").is_err());
        assert!(validate_external_url("https://example.com/\nfoo").is_err());
        assert!(validate_external_url("https://example.com/\"x").is_err());
        assert!(validate_external_url("https://example.com/'x").is_err());
        assert!(validate_external_url("https://example.com/<x>").is_err());
        assert!(validate_external_url("https://example.com/`x").is_err());
        assert!(validate_external_url("https://example.com/\\x").is_err());
        let too_long = format!("https://example.com/{}", "a".repeat(2050));
        assert!(validate_external_url(&too_long).is_err());
    }
}

use std::sync::Arc;

use serde::Serialize;
use tauri::State;

use planflow_ai_review_application::{
    AiAudioTranscribeDto, AiChatReplyDto, AiChatTurn, AiConnectionTestDto, AiLearningExampleDto,
    AiMilestonePlanDto, AiNoteRewriteDto, AiReclassifyResultDto, AiReviewDto, AiTokenUsageDto,
    CreateLearningExampleRequest,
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

use crate::seed::{self, SeedStarterResult};
use crate::state::AppState;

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
) -> CmdResult<RolloverResultDto> {
    state
        .tasks
        .rollover_yesterday(&today_date)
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
) -> CmdResult<AiChatReplyDto> {
    let ai = Arc::clone(&state.ai_review);
    tauri::async_runtime::spawn_blocking(move || ai.chat_with_context(&date, &message, history))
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

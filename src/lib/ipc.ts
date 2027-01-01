// Lop giao tiep typed Tauri IPC giua React va loi Rust (co fallback local khi chay Vite browser)
import { invoke } from "@tauri-apps/api/core";

export interface ApiError {
  code: string;
  message: string;
  kind: "Validation" | "NotFound" | "Conflict" | "Unauthorized" | "Forbidden" | "Unexpected";
}

export type TaskCategory = "work" | "finance" | "health" | "family" | "personal";

export interface WorkItemDto {
  id: string;
  milestone_id: string | null;
  title: string;
  description_md: string;
  status: "todo" | "in_progress" | "done" | "archived";
  category: TaskCategory;
  classified_by: "ai" | "manual" | string;
  priority: "P1" | "P2" | "P3" | "P4";
  quadrant: "do_now" | "schedule" | "delegate" | "eliminate" | "someday" | "inbox";
  is_mit: boolean;
  estimate_minutes: number | null;
  planned_date: string | null;
  timebox_start_min: number | null;
  waiting_for_person: string | null;
  waiting_since_utc: number | null;
  waiting_days: number | null;
  tags: string[];
  manual_override_mask: number;
  locked_fields: string[];
  created_at_utc: number;
  updated_at_utc: number;
}

export interface MilestoneDto {
  id: string;
  title: string;
  kind: "deadline" | "annual" | "okr" | "learning";
  target_date: string;
  is_lunar: boolean;
  color_hex: string;
  status: "planned" | "active" | "at_risk" | "completed" | "missed";
  total_tasks: number;
  completed_tasks: number;
  progress_pct: number;
  created_at_utc: number;
  updated_at_utc: number;
}

export interface AiSuggestionDto {
  id: string;
  review_id: string;
  target_work_item_id: string;
  action_kind: string;
  title: string;
  reason: string;
  respects_manual_lock: boolean;
  blocked_by_manual_lock: boolean;
  applied_at_utc: number | null;
}

export interface AiReviewDto {
  id: string;
  scope_kind: string;
  scope_key: string;
  provider: string;
  score_0_100: number;
  summary_md: string;
  created_at_utc: number;
  suggestions: AiSuggestionDto[];
}

export interface AppSettingsDto {
  theme_mode: "auto" | "light" | "dark";
  language: "vi" | "en";
  daily_capacity_minutes: number;
  accent_hex: string;
  auto_classify_on_add: boolean;
  sound_enabled: boolean;
}

export interface ManualUpdateTaskRequest {
  id: string;
  title?: string;
  description_md?: string;
  status?: string;
  category?: string;
  priority?: string;
  quadrant?: string;
  is_mit?: boolean;
  estimate_minutes?: number | null;
  planned_date?: string | null;
  timebox_start_min?: number | null;
  milestone_id?: string | null;
  waiting_for_person?: string | null;
  tags?: string[];
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const ipc = {
  tasksListByDay: (date: string) => invoke<WorkItemDto[]>("tasks_list_by_day", { date }),
  tasksListWeek: () => invoke<WorkItemDto[]>("tasks_list_week"),
  tasksCountYesterdayUnfinished: (todayDate: string) =>
    invoke<number>("tasks_count_yesterday_unfinished", { todayDate }),
  tasksQuickCapture: (request: {
    raw_input: string;
    planned_date?: string | null;
    default_quadrant?: string | null;
    auto_classify?: boolean;
  }) => invoke<WorkItemDto>("tasks_quick_capture", { request }),
  tasksManualUpdate: (request: ManualUpdateTaskRequest) =>
    invoke<WorkItemDto>("tasks_manual_update", { request }),
  tasksUnlockField: (id: string, field: string) =>
    invoke<WorkItemDto>("tasks_unlock_field", { id, field }),
  tasksSoftDelete: (id: string) => invoke<void>("tasks_soft_delete", { id }),
  tasksRestore: (id: string) => invoke<WorkItemDto>("tasks_restore", { id }),
  tasksRolloverYesterday: (todayDate: string, targetDate?: string) =>
    invoke<{ moved_count: number }>("tasks_rollover_yesterday", {
      todayDate,
      targetDate: targetDate ?? null,
    }),

  milestonesList: () => invoke<MilestoneDto[]>("milestones_list"),
  milestonesCreate: (request: {
    title: string;
    kind: string;
    target_date: string;
    is_lunar?: boolean;
    color_hex?: string;
  }) => invoke<MilestoneDto>("milestones_create", { request }),
  milestonesUpdate: (request: {
    id: string;
    title?: string;
    kind?: string;
    target_date?: string;
    status?: string;
    color_hex?: string;
  }) => invoke<MilestoneDto>("milestones_update", { request }),
  milestonesSoftDelete: (id: string) => invoke<void>("milestones_soft_delete", { id }),

  aiRunDailyReview: (date: string) => invoke<AiReviewDto>("ai_run_daily_review", { date }),
  aiGetLatestReview: (date: string) => invoke<AiReviewDto | null>("ai_get_latest_review", { date }),
  aiApplySuggestion: (suggestionId: string) =>
    invoke<WorkItemDto>("ai_apply_suggestion", { suggestionId }),

  settingsGet: () => invoke<AppSettingsDto>("settings_get"),
  settingsUpdate: (request: {
    theme_mode?: string;
    language?: string;
    daily_capacity_minutes?: number;
    accent_hex?: string;
    auto_classify_on_add?: boolean;
    sound_enabled?: boolean;
  }) => invoke<AppSettingsDto>("settings_update", { request }),

  workspaceGetBlob: (key: string) => invoke<string | null>("workspace_get_blob", { key }),
  workspaceSetBlob: (key: string, valueJson: string) =>
    invoke<void>("workspace_set_blob", { key, valueJson }),
  workspaceSeedStarterData: (baseDate: string) =>
    invoke<{
      milestones_created: number;
      tasks_created: number;
      review_created: boolean;
      extras_seeded: boolean;
    }>("workspace_seed_starter_data", { baseDate }),

  aiGetConfig: () => invoke<AiConfigDto>("ai_get_config"),
  aiSaveConfig: (request: UpdateAiConfigRequest) =>
    invoke<AiConfigDto>("ai_save_config", { request }),
  aiSetApiKey: (provider: string, apiKey: string) =>
    invoke<AiConfigDto>("ai_set_api_key", { provider, apiKey }),
  aiClearApiKey: (provider: string) => invoke<AiConfigDto>("ai_clear_api_key", { provider }),
  aiTestConnection: () => invoke<AiConnectionTestDto>("ai_test_connection"),
  aiChat: (
    date: string,
    message: string,
    history: AiChatTurnDto[],
    pageContext?: AiPageContextDto | null,
  ) => invoke<AiChatReplyDto>("ai_chat", { date, message, history, pageContext }),
  aiRewriteNote: (rawText: string, mode: string) =>
    invoke<AiNoteRewriteDto>("ai_rewrite_note", { rawText, mode }),
  aiTranscribeAudio: (
    fileName: string,
    mimeType: string,
    base64Audio: string,
    mode: string,
  ) =>
    invoke<AiAudioTranscribeDto>("ai_transcribe_audio", {
      fileName,
      mimeType,
      base64Audio,
      mode,
    }),
  aiPlanMilestone: (milestoneId: string) =>
    invoke<AiMilestonePlanDto>("ai_plan_milestone", { milestoneId }),
  aiReclassifyTask: (id: string) =>
    invoke<AiReclassifyResultDto>("ai_reclassify_task", { id }),
  aiGetTokenUsage: () => invoke<AiTokenUsageDto>("ai_get_token_usage"),
  aiListLearningExamples: () => invoke<AiLearningExampleDto[]>("ai_list_learning_examples"),
  aiAddLearningExample: (request: CreateLearningExampleRequest) =>
    invoke<AiLearningExampleDto>("ai_add_learning_example", { request }),
  aiDeleteLearningExample: (id: string) => invoke<void>("ai_delete_learning_example", { id }),
  trashList: () => invoke<TrashListDto>("trash_list"),
  trashRestoreTask: (id: string) => invoke<WorkItemDto>("trash_restore_task", { id }),
  trashPurgeTask: (id: string) => invoke<void>("trash_purge_task", { id }),
  trashRestoreMilestone: (id: string) => invoke<MilestoneDto>("trash_restore_milestone", { id }),
  trashPurgeMilestone: (id: string) => invoke<void>("trash_purge_milestone", { id }),
  backupListSnapshots: () => invoke<BackupSnapshotInfo[]>("backup_list_snapshots"),
  backupCreateSnapshotNow: () => invoke<BackupSnapshotInfo>("backup_create_snapshot_now"),
  backupImportJson: (payloadJson: string) =>
    invoke<ImportBackupResult>("backup_import_json", { payloadJson }),
  openExternalUrl: (url: string) => invoke<void>("open_external_url", { url }),
  desktopGetPrefs: () => invoke<DesktopPrefsDto>("desktop_get_prefs"),
  desktopSavePrefs: (prefs: DesktopPrefsDto) =>
    invoke<DesktopPrefsDto>("desktop_save_prefs", { prefs }),
  desktopSendTestNotification: () => invoke<void>("desktop_send_test_notification"),
  quickCaptureHide: () => invoke<void>("quick_capture_hide"),
  quickCaptureNotifySaved: () => invoke<void>("quick_capture_notify_saved"),
  converterGetEngines: () => invoke<ConverterEnginesDto>("converter_get_engines"),
  converterConvertFile: (request: ConvertFileRequest) =>
    invoke<ConvertFileResultDto>("converter_convert_file", { request }),
  converterExtractDocument: (fileName: string, base64Data: string) =>
    invoke<ExtractedDocumentDto>("converter_extract_document", { fileName, base64Data }),
  converterFetchUrlImage: (url: string) =>
    invoke<FetchedImageDto>("converter_fetch_url_image", { url }),
  converterOpenInExplorer: (path: string) =>
    invoke<void>("converter_open_in_explorer", { path }),
  donutHide: () => invoke<void>("donut_hide"),
  donutSetBusy: (busy: boolean) => invoke<void>("donut_set_busy", { busy }),
  meetingListWindows: () => invoke<CapturableWindowDto[]>("meeting_list_windows"),
  meetingListScreens: () => invoke<CapturableScreenDto[]>("meeting_list_screens"),
  meetingGetStatus: () => invoke<MeetingRecordingStatusDto>("meeting_get_status"),
  meetingStartAppRecording: (args: {
    pid: number;
    hwnd?: number;
    windowTitle: string;
    mode: "audio" | "video";
    includeMic: boolean;
    autoStopMins: number;
    silenceStopMins: number;
  }) => invoke<MeetingRecordingStatusDto>("meeting_start_app_recording", args),
  meetingStartScreenRecording: (args: {
    screenName: string;
    x: number;
    y: number;
    width: number;
    height: number;
    mode: "audio" | "video";
    includeSystemAudio: boolean;
    includeMic: boolean;
    autoStopMins: number;
    silenceStopMins: number;
  }) => invoke<MeetingRecordingStatusDto>("meeting_start_screen_recording", args),
  meetingStopAppRecording: () => invoke<MeetingStopResultDto>("meeting_stop_app_recording"),
  meetingProcessRecording: (request: MeetingProcessRequest) =>
    invoke<MeetingRecordDto>("meeting_process_recording", { request }),
  meetingListRecords: () => invoke<MeetingRecordDto[]>("meeting_list_records"),
  meetingDeleteRecord: (id: string) => invoke<void>("meeting_delete_record", { id }),
  meetingExportDocx: (record: MeetingRecordDto) =>
    invoke<ConvertFileResultDto>("meeting_export_docx", { record }),
  meetingOpenExtensionFolder: () => invoke<string>("meeting_open_extension_folder"),
  meetingGetExtensionInfo: () => invoke<ExtensionInfoDto>("meeting_get_extension_info"),
  meetingReprocessRecord: (args: {
    id: string;
    industryContext: string;
    customInstructions: string;
  }) => invoke<MeetingRecordDto>("meeting_reprocess_record", args),
  meetingStopTabRecording: () => invoke<void>("meeting_stop_tab_recording"),
  meetingSetIncludeMic: (enabled: boolean) =>
    invoke<boolean>("meeting_set_include_mic", { enabled }),
  meetingGetMediaUrl: (mediaPath: string) =>
    invoke<string | null>("meeting_get_media_url", { mediaPath }),
  meetingRenameRecord: (id: string, title: string) =>
    invoke<MeetingRecordDto>("meeting_rename_record", { id, title }),
};

// Mo lien ket ngoai bang trinh duyet mac dinh tren Windows khi chay Tauri WebView2
export async function openUrlExternally(rawUrl: string): Promise<void> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Lien ket rong.");
  }
  const normalized = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!/^https?:\/\//i.test(normalized)) {
    throw new Error("Chi ho tro mo lien ket http:// hoac https://.");
  }
  if (isTauriRuntime()) {
    await ipc.openExternalUrl(normalized);
    return;
  }
  window.open(normalized, "_blank", "noopener,noreferrer");
}

export interface AiConfigDto {
  provider: "offline" | "gemini" | "openai_compatible" | "ollama";
  model: string;
  base_url: string;
  daily_token_limit: number;
  persona_tone: "companion_mentor" | "strict_mentor" | "gentle" | "concise";
  user_profile_md: string;
  custom_rules: string[];
  has_api_key: boolean;
  gemini_has_key: boolean;
  openai_has_key: boolean;
}

export interface UpdateAiConfigRequest {
  provider?: string;
  model?: string;
  base_url?: string;
  daily_token_limit?: number;
  persona_tone?: string;
  user_profile_md?: string;
  custom_rules?: string[];
}

export interface AiConnectionTestDto {
  ok: boolean;
  provider: string;
  model: string;
  latency_ms: number;
  message: string;
}

export interface AiChatTurnDto {
  role: string;
  text: string;
}

export interface AiPageContextDto {
  active_tab: string;
  active_note_id?: string | null;
  active_note_title?: string | null;
  active_meeting_id?: string | null;
  active_meeting_title?: string | null;
}

export interface AiChatActionDto {
  kind: "add_task" | "open_note" | "open_meeting" | "open_tab" | string;
  label: string;
  title?: string | null;
  planned_date?: string | null;
  timebox_start_min?: number | null;
  category?: string | null;
  priority?: string | null;
  target_id?: string | null;
  target_tab?: string | null;
}

export interface AiChatReplyDto {
  reply: string;
  actions?: AiChatActionDto[];
  follow_ups?: string[];
  provider_used: string;
  used_fallback: boolean;
}

export interface AiNoteRewriteDto {
  html: string;
  tasks: string[];
  provider_used: string;
  used_fallback: boolean;
}

export interface AiAudioTranscribeDto {
  transcript: string;
  html: string;
  tasks: string[];
  provider_used: string;
  used_fallback: boolean;
}

export interface AiMilestonePlanDto {
  milestone_title: string;
  created_tasks: WorkItemDto[];
  provider_used: string;
  used_fallback: boolean;
}

export interface AiReclassifyResultDto {
  task: WorkItemDto;
  provider_used: string;
  used_fallback: boolean;
}

export interface TrashListDto {
  tasks: WorkItemDto[];
  milestones: MilestoneDto[];
}

export interface BackupSnapshotInfo {
  file_name: string;
  size_bytes: number;
  created_date: string;
}

export interface DesktopPrefsDto {
  notifications_enabled: boolean;
  lead_minutes: number;
  minimize_to_tray: boolean;
  ctrl_drag_donut: boolean;
  launch_at_login: boolean;
  active_shortcut: string;
}

export interface ConverterEnginesDto {
  ms_word: boolean;
  ms_excel: boolean;
  ms_powerpoint: boolean;
  libreoffice: boolean;
  ffmpeg: boolean;
  rust_native: boolean;
  output_dir: string;
}

export interface ExtractedDocumentDto {
  file_name: string;
  format: string;
  plain_text: string;
  char_count: number;
  truncated: boolean;
}

export interface FetchedImageDto {
  file_name: string;
  ext: string;
  size_bytes: number;
  base64_data: string;
}

export interface ConvertFileRequest {
  source_path?: string | null;
  file_name?: string | null;
  base64_data?: string | null;
  target_format: string;
}

export interface ConvertFileResultDto {
  output_path: string;
  output_name: string;
  size_bytes: number;
  engine_used: string;
  duration_ms: number;
}

export interface ImportBackupResult {
  settings_restored: boolean;
  milestones_imported: number;
  tasks_imported: number;
  extras_restored: boolean;
}

export interface AiTokenUsageDto {
  total_tokens_today: number;
  prompt_tokens_today: number;
  completion_tokens_today: number;
  daily_token_limit: number;
  estimated_usd_today: number;
  calls_today: number;
}

export interface AiLearningExampleDto {
  id: string;
  kind: string;
  input_text: string;
  ai_output: string;
  user_output: string;
  created_at_utc: number;
}

export interface CreateLearningExampleRequest {
  kind: string;
  input_text: string;
  ai_output: string;
  user_output: string;
}

export interface CapturableWindowDto {
  pid: number;
  hwnd: number;
  process_name: string;
  title: string;
  app_kind: string;
}

export interface CapturableScreenDto {
  index: number;
  name: string;
  primary: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  thumbnail_data_url: string | null;
}

export interface ExtensionInfoDto {
  folder_path: string | null;
  exists: boolean;
}

export interface MeetingRecordingStatusDto {
  active: boolean;
  source_kind: string;
  title: string;
  mode: string;
  elapsed_secs: number;
  audio_level: number;
  extension_connected: boolean;
  extension_recording: boolean;
  extension_tab_title: string;
  extension_elapsed_secs: number;
  auto_stop_reason: string | null;
  last_saved_path: string | null;
}

export interface MeetingStopResultDto {
  file_path: string;
  duration_secs: number;
  size_bytes: number;
  mode: string;
  source_kind: string;
  title: string;
  auto_stop_reason: string | null;
}

export interface MeetingTranscriptSegmentDto {
  timestamp: string;
  speaker: string;
  text: string;
}

export interface MeetingActionItemDto {
  title: string;
  owner: string;
  due_date: string;
  priority: string;
}

export interface MeetingTopicDetailDto {
  time_range: string;
  heading: string;
  details: string;
}

export interface MeetingRecordDto {
  id: string;
  title: string;
  created_at_iso: string;
  duration_secs: number;
  mode: "audio" | "video" | string;
  source_kind: string;
  source_label: string;
  media_path: string | null;
  detected_industry: string;
  industry_input: string;
  custom_instructions: string;
  note_summary: string;
  key_decisions: string[];
  action_items: MeetingActionItemDto[];
  detailed_topics: MeetingTopicDetailDto[];
  transcript: MeetingTranscriptSegmentDto[];
  provider_used: string;
}

export interface MeetingProcessRequest {
  file_path?: string | null;
  base64_data?: string | null;
  file_name?: string | null;
  title: string;
  mode: "audio" | "video";
  source_kind: "tab" | "app" | "screen" | "file";
  source_label: string;
  industry_context: string;
  custom_instructions: string;
  duration_secs?: number | null;
}

export function formatApiError(err: unknown): string {
  if (typeof err === "object" && err !== null && "message" in err) {
    const e = err as ApiError;
    return `[${e.code ?? "ERROR"}] ${e.message}`;
  }
  return String(err);
}

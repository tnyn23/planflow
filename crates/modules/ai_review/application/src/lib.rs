// Lop Application module AiReview: dieu phoi AiCompletionProvider da nha cung cap + Fallback Heuristic + Token Guard CS1 + Tu hoc ca nhan hoa
use std::sync::Arc;

use serde::{Deserialize, Deserializer, Serialize};

use planflow_ai_review_domain::{
    evaluate_day, AiLearningExampleRecord, AiReviewRecord, AiReviewRepository, AiSuggestionRecord,
    AiTokenUsageRecord, DailyEvalInput, MilestoneEvalSnapshot, TaskEvalSnapshot,
};
use planflow_building_blocks_domain::{Clock, DomainError, DomainResult};
use planflow_milestones_application::MilestonesModuleApi;
use planflow_settings_backup_application::{AiConfigDto, SettingsModuleApi};
use planflow_tasks_application::{
    AiClassificationUpdate, ConfirmedAiChange, ManualUpdateTaskRequest, QuickCaptureRequest,
    TasksModuleApi, WorkItemDto,
};

const MS_PER_DAY: i64 = 86_400_000;
const VN_OFFSET_MS: i64 = 7 * 3_600_000;
const EXTRAS_BLOB_KEY: &str = "planflow_workspace_extras_v2";
const MEETINGS_BLOB_KEY: &str = "planflow_meetings_v1";
const WORK_DAY_START_MIN: i32 = 8 * 60;
const WORK_DAY_END_MIN: i32 = 22 * 60;

pub trait AiReviewIdGenerator: Send + Sync {
    fn next_id(&self) -> String;
}

#[derive(Debug, Clone)]
pub struct AiAudioAttachment {
    pub mime_type: String,
    pub base64_data: String,
}

#[derive(Debug, Clone)]
pub struct AiCompletionRequest {
    pub provider: String,
    pub model: String,
    pub base_url: String,
    pub api_key: Option<String>,
    pub system_prompt: String,
    pub user_prompt: String,
    pub expect_json: bool,
    pub audio_attachment: Option<AiAudioAttachment>,
}

#[derive(Debug, Clone)]
pub struct AiCompletionResponse {
    pub content: String,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub latency_ms: u64,
}

// Trait goi LLM doc lap voi thu vien HTTP (ADR-0003)
pub trait AiCompletionProvider: Send + Sync {
    fn complete(&self, request: &AiCompletionRequest) -> DomainResult<AiCompletionResponse>;
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiSuggestionDto {
    pub id: String,
    pub review_id: String,
    pub target_work_item_id: String,
    pub action_kind: String,
    pub title: String,
    pub reason: String,
    pub respects_manual_lock: bool,
    pub blocked_by_manual_lock: bool,
    pub applied_at_utc: Option<i64>,
}

impl From<&AiSuggestionRecord> for AiSuggestionDto {
    fn from(s: &AiSuggestionRecord) -> Self {
        Self {
            id: s.id.clone(),
            review_id: s.review_id.clone(),
            target_work_item_id: s.target_work_item_id.clone(),
            action_kind: s.action_kind.clone(),
            title: s.title.clone(),
            reason: s.reason.clone(),
            respects_manual_lock: s.respects_manual_lock,
            blocked_by_manual_lock: s.blocked_by_manual_lock,
            applied_at_utc: s.applied_at_utc,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiReviewDto {
    pub id: String,
    pub scope_kind: String,
    pub scope_key: String,
    pub provider: String,
    pub score_0_100: i32,
    pub summary_md: String,
    pub created_at_utc: i64,
    pub suggestions: Vec<AiSuggestionDto>,
}

impl From<&AiReviewRecord> for AiReviewDto {
    fn from(r: &AiReviewRecord) -> Self {
        Self {
            id: r.id.clone(),
            scope_kind: r.scope_kind.clone(),
            scope_key: r.scope_key.clone(),
            provider: r.provider.clone(),
            score_0_100: r.score_0_100,
            summary_md: r.summary_md.clone(),
            created_at_utc: r.created_at_utc,
            suggestions: r.suggestions.iter().map(AiSuggestionDto::from).collect(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiConnectionTestDto {
    pub ok: bool,
    pub provider: String,
    pub model: String,
    pub latency_ms: u64,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiChatTurn {
    pub role: String,
    pub text: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiPageContext {
    #[serde(default)]
    pub active_tab: String,
    #[serde(default)]
    pub active_note_id: Option<String>,
    #[serde(default)]
    pub active_note_title: Option<String>,
    #[serde(default)]
    pub active_meeting_id: Option<String>,
    #[serde(default)]
    pub active_meeting_title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiChatActionDto {
    pub kind: String,
    pub label: String,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub planned_date: Option<String>,
    #[serde(default)]
    pub timebox_start_min: Option<i32>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub priority: Option<String>,
    #[serde(default)]
    pub target_id: Option<String>,
    #[serde(default)]
    pub target_tab: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiChatReplyDto {
    pub reply: String,
    #[serde(default)]
    pub actions: Vec<AiChatActionDto>,
    #[serde(default)]
    pub follow_ups: Vec<String>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiNoteRewriteDto {
    pub html: String,
    pub tasks: Vec<String>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiAudioTranscribeDto {
    pub transcript: String,
    pub html: String,
    pub tasks: Vec<String>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct MeetingTranscriptSegmentDto {
    pub timestamp: String,
    pub speaker: String,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct MeetingChunkTranscriptDto {
    pub detected_industry: String,
    pub segments: Vec<MeetingTranscriptSegmentDto>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct MeetingActionItemDto {
    pub title: String,
    pub owner: String,
    pub due_date: String,
    pub priority: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct MeetingTopicDetailDto {
    pub time_range: String,
    pub heading: String,
    pub details: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct MeetingMinutesDto {
    pub title: String,
    pub detected_industry: String,
    pub note_summary: String,
    pub key_decisions: Vec<String>,
    pub action_items: Vec<MeetingActionItemDto>,
    pub detailed_topics: Vec<MeetingTopicDetailDto>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiMilestonePlanDto {
    pub milestone_title: String,
    pub created_tasks: Vec<WorkItemDto>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiReclassifyResultDto {
    pub task: WorkItemDto,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiTaskBreakdownDto {
    pub parent_task_id: String,
    pub created_tasks: Vec<WorkItemDto>,
    pub provider_used: String,
    pub used_fallback: bool,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct AiTokenUsageDto {
    pub total_tokens_today: i64,
    pub prompt_tokens_today: i64,
    pub completion_tokens_today: i64,
    pub daily_token_limit: i64,
    pub estimated_usd_today: f64,
    pub calls_today: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct AiLearningExampleDto {
    pub id: String,
    pub kind: String,
    pub input_text: String,
    pub ai_output: String,
    pub user_output: String,
    pub created_at_utc: i64,
}

impl From<&AiLearningExampleRecord> for AiLearningExampleDto {
    fn from(r: &AiLearningExampleRecord) -> Self {
        Self {
            id: r.id.clone(),
            kind: r.kind.clone(),
            input_text: r.input_text.clone(),
            ai_output: r.ai_output.clone(),
            user_output: r.user_output.clone(),
            created_at_utc: r.created_at_utc,
        }
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct CreateLearningExampleRequest {
    pub kind: String,
    pub input_text: String,
    pub ai_output: String,
    pub user_output: String,
}

fn deserialize_nullable<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Ok(Some(Option::deserialize(deserializer)?))
}

#[derive(Debug, Deserialize)]
struct SuggestionPayload {
    priority: Option<String>,
    quadrant: Option<String>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    planned_date: Option<Option<String>>,
}

#[derive(Debug, Deserialize)]
struct LlmReviewJson {
    score_0_100: i32,
    summary_md: String,
    #[serde(default)]
    suggestions: Vec<LlmSuggestionJson>,
}

#[derive(Debug, Deserialize)]
struct LlmSuggestionJson {
    target_work_item_id: String,
    action_kind: String,
    title: String,
    reason: String,
    priority: Option<String>,
    quadrant: Option<String>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    planned_date: Option<Option<String>>,
}

#[derive(Debug, Deserialize)]
struct LlmBrainChatActionJson {
    #[serde(default)]
    kind: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    planned_date: Option<String>,
    #[serde(default)]
    timebox_start_min: Option<i32>,
    #[serde(default)]
    category: Option<String>,
    #[serde(default)]
    priority: Option<String>,
    #[serde(default)]
    target_id: Option<String>,
    #[serde(default)]
    target_tab: Option<String>,
}

#[derive(Debug, Deserialize)]
struct LlmBrainChatJson {
    #[serde(default)]
    reply_md: String,
    #[serde(default)]
    actions: Vec<LlmBrainChatActionJson>,
    #[serde(default)]
    follow_ups: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct NoteContextItem {
    id: String,
    title: String,
    kind: String,
    date: String,
    snippet: String,
    is_active: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct MeetingContextItem {
    id: String,
    title: String,
    created_at: String,
    summary: String,
    decisions: Vec<String>,
    actions: Vec<String>,
    is_active: bool,
}

#[derive(Debug, Deserialize)]
struct LlmNoteRewriteJson {
    html: String,
    #[serde(default)]
    tasks: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct LlmAudioJson {
    transcript: String,
    html: String,
    #[serde(default)]
    tasks: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct LlmMeetingSegmentJson {
    #[serde(default)]
    offset_sec: u64,
    #[serde(default)]
    speaker: String,
    #[serde(default)]
    text: String,
}

#[derive(Debug, Deserialize)]
struct LlmMeetingChunkJson {
    #[serde(default)]
    detected_industry: String,
    #[serde(default)]
    segments: Vec<LlmMeetingSegmentJson>,
}

#[derive(Debug, Deserialize)]
struct LlmMeetingActionJson {
    #[serde(default)]
    title: String,
    #[serde(default)]
    owner: String,
    #[serde(default)]
    due_date: String,
    #[serde(default)]
    priority: String,
}

#[derive(Debug, Deserialize)]
struct LlmMeetingTopicJson {
    #[serde(default)]
    time_range: String,
    #[serde(default)]
    heading: String,
    #[serde(default)]
    details: String,
}

#[derive(Debug, Deserialize)]
struct LlmMeetingMinutesJson {
    #[serde(default)]
    title: String,
    #[serde(default)]
    detected_industry: String,
    #[serde(default)]
    note_summary: String,
    #[serde(default)]
    key_decisions: Vec<String>,
    #[serde(default)]
    action_items: Vec<LlmMeetingActionJson>,
    #[serde(default)]
    detailed_topics: Vec<LlmMeetingTopicJson>,
}

#[derive(Debug, Deserialize)]
struct LlmMilestonePlanJson {
    steps: Vec<LlmMilestoneStepJson>,
}

#[derive(Debug, Deserialize)]
struct LlmMilestoneStepJson {
    title: String,
    priority: Option<String>,
    quadrant: Option<String>,
    estimate_minutes: Option<i32>,
}

#[derive(Debug, Deserialize)]
struct LlmReclassifyJson {
    category: String,
    priority: String,
    quadrant: String,
    estimate_minutes: i32,
}

pub trait AiReviewModuleApi: Send + Sync {
    fn test_connection(&self) -> DomainResult<AiConnectionTestDto>;
    fn run_daily_review(&self, date: &str) -> DomainResult<AiReviewDto>;
    fn get_latest_review(&self, date: &str) -> DomainResult<Option<AiReviewDto>>;
    fn apply_suggestion(&self, suggestion_id: &str) -> DomainResult<WorkItemDto>;
    fn chat_with_context(
        &self,
        date: &str,
        message: &str,
        history: Vec<AiChatTurn>,
        page_context: Option<AiPageContext>,
    ) -> DomainResult<AiChatReplyDto>;
    fn rewrite_note(&self, raw_text: &str, mode: &str) -> DomainResult<AiNoteRewriteDto>;
    fn transcribe_audio(
        &self,
        file_name: &str,
        mime_type: &str,
        base64_audio: &str,
        mode: &str,
    ) -> DomainResult<AiAudioTranscribeDto>;
    fn transcribe_meeting_chunk(
        &self,
        chunk_index: u32,
        offset_secs: u64,
        mime_type: &str,
        base64_audio: &str,
        industry_context: Option<&str>,
        custom_instructions: Option<&str>,
    ) -> DomainResult<MeetingChunkTranscriptDto>;
    #[allow(clippy::too_many_arguments)]
    fn synthesize_meeting_minutes(
        &self,
        title: &str,
        detected_industry: &str,
        duration_secs: u64,
        source_label: &str,
        segments: &[MeetingTranscriptSegmentDto],
        industry_context: Option<&str>,
        custom_instructions: Option<&str>,
    ) -> DomainResult<MeetingMinutesDto>;
    fn plan_milestone_steps(&self, milestone_id: &str) -> DomainResult<AiMilestonePlanDto>;
    fn break_down_task(&self, task_id: &str) -> DomainResult<AiTaskBreakdownDto>;
    fn reclassify_task(&self, task_id: &str) -> DomainResult<AiReclassifyResultDto>;
    fn get_token_usage_today(&self) -> DomainResult<AiTokenUsageDto>;
    fn list_learning_examples(&self) -> DomainResult<Vec<AiLearningExampleDto>>;
    fn add_learning_example(
        &self,
        request: CreateLearningExampleRequest,
    ) -> DomainResult<AiLearningExampleDto>;
    fn delete_learning_example(&self, id: &str) -> DomainResult<()>;
}

pub struct AiReviewService {
    repository: Arc<dyn AiReviewRepository>,
    tasks_api: Arc<dyn TasksModuleApi>,
    milestones_api: Arc<dyn MilestonesModuleApi>,
    settings_api: Arc<dyn SettingsModuleApi>,
    provider: Arc<dyn AiCompletionProvider>,
    clock: Arc<dyn Clock>,
    id_generator: Arc<dyn AiReviewIdGenerator>,
}

impl std::fmt::Debug for AiReviewService {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AiReviewService").finish_non_exhaustive()
    }
}

impl AiReviewService {
    pub fn new(
        repository: Arc<dyn AiReviewRepository>,
        tasks_api: Arc<dyn TasksModuleApi>,
        milestones_api: Arc<dyn MilestonesModuleApi>,
        settings_api: Arc<dyn SettingsModuleApi>,
        provider: Arc<dyn AiCompletionProvider>,
        clock: Arc<dyn Clock>,
        id_generator: Arc<dyn AiReviewIdGenerator>,
    ) -> Self {
        Self {
            repository,
            tasks_api,
            milestones_api,
            settings_api,
            provider,
            clock,
            id_generator,
        }
    }

    fn start_of_today_vn_utc_ms(&self) -> i64 {
        let now = self.clock.now_utc_ms();
        let vn_day = (now + VN_OFFSET_MS).div_euclid(MS_PER_DAY);
        vn_day * MS_PER_DAY - VN_OFFSET_MS
    }

    fn today_vn_iso(&self) -> String {
        let now = self.clock.now_utc_ms();
        let vn_day = (now + VN_OFFSET_MS).div_euclid(MS_PER_DAY);
        format_unix_days_iso(vn_day)
    }

    fn today_vn_context(&self) -> String {
        let now = self.clock.now_utc_ms();
        let vn_day = (now + VN_OFFSET_MS).div_euclid(MS_PER_DAY);
        let iso = format_unix_days_iso(vn_day);
        let dow = vn_weekday_label(vn_day);
        let mut parts = iso.split('-');
        let y = parts.next().unwrap_or("2027");
        let m = parts
            .next()
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(1);
        let d = parts
            .next()
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(1);
        format!("{dow} ngày {d}/{m}/{y} ({iso})")
    }

    fn estimate_cost_usd(provider: &str, prompt_tokens: i64, completion_tokens: i64) -> f64 {
        if provider == "ollama" || provider == "offline" {
            return 0.0;
        }
        // Uoc tinh bao thu theo muc gia pho thong Flash / 4o-mini (~$0.15/1M in, ~$0.60/1M out)
        #[allow(clippy::cast_precision_loss)]
        let p = prompt_tokens.max(0) as f64;
        #[allow(clippy::cast_precision_loss)]
        let c = completion_tokens.max(0) as f64;
        (p * 0.15 + c * 0.60) / 1_000_000.0
    }

    fn build_personalized_system_prompt(&self, cfg: &AiConfigDto) -> DomainResult<String> {
        let tone_desc = match cfg.persona_tone.as_str() {
            "gentle" => "Nhẹ nhàng, khích lệ, gần gũi, thực tế, không gây áp lực.",
            "concise" => "Chuyên nghiệp, cực kỳ ngắn gọn, súc tích, ưu tiên gạch đầu dòng hành động rõ ràng.",
            "strict_mentor" => "Kỷ luật & thẳng thắn: phân tích trực diện nút thắt, ưu tiên bảo vệ việc quan trọng nhất, nhưng vẫn tôn trọng và mang tính xây dựng.",
            _ => "Người bạn & Người thầy: ấm áp, tôn trọng, chuyên nghiệp và sắc sảo. Trả lời thẳng vào câu hỏi rồi diễn giải bản chất ('vì sao'), gợi mở góc nhìn sâu hơn và đề xuất bước hành động thực tế; ghi nhận điểm làm tốt trước khi góp ý điều chỉnh.",
        };

        let mut prompt = format!(
            "Bạn là Bộ não trung tâm, Người bạn đồng hành & Người thầy chuyên nghiệp trong ứng dụng PlanFlow.\nPhong cách: {tone_desc}\n\n[Kiến trúc hiện tại của PlanFlow]\n- Tổng quan: nhịp độ hôm nay và cân bằng 5 mảng (Công việc, Tài chính, Sức khỏe, Gia đình, Cá nhân).\n- Kế hoạch: Hôm nay (trục giờ Timebox 08:00–22:00), Tuần, Lịch.\n- Ghi chú: kho ghi chú, nhật ký ngày, liên kết tham khảo.\n- Họp & Bóc băng: ghi âm/video One Tab, Cửa sổ hoặc Toàn màn hình; lưu trữ biên bản họp và đầu việc.\n- Đổi file: chuyển đổi định dạng tài liệu, ảnh, âm thanh.\n\n[Nguyên tắc trả lời]\n1. Trả lời bằng tiếng Việt tự nhiên, chuyên nghiệp, dùng Markdown rõ ràng (**in đậm**, gạch đầu dòng, chia ý mạch lạc).\n2. Với câu hỏi kiến thức, kỹ năng, viết lách, học tập hay gỡ rối: trả lời sâu sắc, giải thích rõ bản chất ('vì sao') kèm ví dụ hoặc hướng mở rộng; liên hệ với lịch/ghi chú/biên bản thật của người dùng khi thấy hữu ích.\n3. Với câu hỏi về dữ liệu PlanFlow: chỉ trích dẫn đúng dữ liệu thật có trong ngữ cảnh; tuyệt đối không bịa việc, không bịa ID, không nhắc lại khái niệm cũ đã bỏ (như cảnh báo quá tải cứng hay ép 3 MIT).\n4. Không bao giờ gợi ý ghi đè tự động lên trường đang khóa Manual (BR-002)."
        );

        if !cfg.user_profile_md.trim().is_empty() {
            prompt.push_str("\n\n[Hồ sơ người dùng]\n");
            prompt.push_str(cfg.user_profile_md.trim());
        }

        if !cfg.custom_rules.is_empty() {
            prompt.push_str("\n\n[Luật cá nhân người dùng đã dạy]");
            for (idx, rule) in cfg.custom_rules.iter().enumerate() {
                prompt.push_str(&format!("\n{}. {rule}", idx + 1));
            }
        }

        let examples = self.repository.list_learning_examples(8)?;
        if !examples.is_empty() {
            prompt.push_str("\n\n[Các bài học AI đã học từ lần người dùng sửa tay gần nhất]");
            for ex in &examples {
                prompt.push_str(&format!(
                    "\n- [{}] Đầu vào: \"{}\" | Trước đó: {} -> Người dùng chọn đúng: {}",
                    ex.kind, ex.input_text, ex.ai_output, ex.user_output
                ));
            }
        }

        Ok(prompt)
    }

    // Kiem tra dieu kien goi AI that (provider != offline, co key neu can, chua vuot Token Guard CS1)
    fn try_call_llm(
        &self,
        operation: &str,
        user_prompt: String,
        expect_json: bool,
        audio_attachment: Option<AiAudioAttachment>,
    ) -> DomainResult<Option<(AiCompletionResponse, String)>> {
        let cfg = self.settings_api.get_ai_config()?;
        if cfg.provider == "offline" {
            return Ok(None);
        }

        let usage = self
            .repository
            .summarize_token_usage_since(self.start_of_today_vn_utc_ms())?;
        if usage.total_tokens_today >= cfg.daily_token_limit {
            return Ok(None);
        }

        let api_key = self.settings_api.get_ai_api_key(&cfg.provider)?;
        if matches!(cfg.provider.as_str(), "gemini" | "openai_compatible") && api_key.is_none() {
            return Ok(None);
        }

        let system_prompt = self.build_personalized_system_prompt(&cfg)?;
        let req = AiCompletionRequest {
            provider: cfg.provider.clone(),
            model: cfg.model.clone(),
            base_url: cfg.base_url.clone(),
            api_key,
            system_prompt,
            user_prompt,
            expect_json,
            audio_attachment,
        };

        let response = self.provider.complete(&req)?;
        let est_usd = Self::estimate_cost_usd(
            &cfg.provider,
            response.prompt_tokens,
            response.completion_tokens,
        );
        self.repository.record_token_usage(&AiTokenUsageRecord {
            id: self.id_generator.next_id(),
            provider: cfg.provider.clone(),
            model: cfg.model.clone(),
            operation: operation.to_string(),
            prompt_tokens: response.prompt_tokens,
            completion_tokens: response.completion_tokens,
            estimated_usd: est_usd,
            created_at_utc: self.clock.now_utc_ms(),
        })?;

        let label = format!("{}:{}", cfg.provider, cfg.model);
        Ok(Some((response, label)))
    }
}

fn strip_code_fences(raw: &str) -> &str {
    let trimmed = raw.trim();
    let unfenced = if let Some(rest) = trimmed.strip_prefix("```json") {
        rest.trim().trim_end_matches("```").trim()
    } else if let Some(rest) = trimmed.strip_prefix("```") {
        rest.trim().trim_end_matches("```").trim()
    } else {
        trimmed
    };
    // Trich xuat khoi JSON {...} ngoai cung neu model co kem loi dan truoc/sau
    if let (Some(start), Some(end)) = (unfenced.find('{'), unfenced.rfind('}')) {
        if start < end {
            return &unfenced[start..=end];
        }
    }
    unfenced
}

impl AiReviewModuleApi for AiReviewService {
    fn test_connection(&self) -> DomainResult<AiConnectionTestDto> {
        let cfg = self.settings_api.get_ai_config()?;
        if cfg.provider == "offline" {
            return Ok(AiConnectionTestDto {
                ok: true,
                provider: "offline".to_string(),
                model: "rust-heuristic".to_string(),
                latency_ms: 0,
                message: "Đang dùng chế độ Offline Heuristic (không cần mạng hay API Key)."
                    .to_string(),
            });
        }

        let api_key = self.settings_api.get_ai_api_key(&cfg.provider)?;
        if matches!(cfg.provider.as_str(), "gemini" | "openai_compatible") && api_key.is_none() {
            return Ok(AiConnectionTestDto {
                ok: false,
                provider: cfg.provider,
                model: cfg.model,
                latency_ms: 0,
                message: "Chưa lưu API Key cho nhà cung cấp này. Hãy dán khóa và bấm Lưu Key."
                    .to_string(),
            });
        }

        let req = AiCompletionRequest {
            provider: cfg.provider.clone(),
            model: cfg.model.clone(),
            base_url: cfg.base_url,
            api_key,
            system_prompt: "Trả lời ngắn gọn đúng 1 câu tiếng Việt.".to_string(),
            user_prompt: "Xác nhận kết nối PlanFlow thành công.".to_string(),
            expect_json: false,
            audio_attachment: None,
        };

        match self.provider.complete(&req) {
            Ok(resp) => {
                let _ = self.repository.record_token_usage(&AiTokenUsageRecord {
                    id: self.id_generator.next_id(),
                    provider: cfg.provider.clone(),
                    model: cfg.model.clone(),
                    operation: "test_connection".to_string(),
                    prompt_tokens: resp.prompt_tokens,
                    completion_tokens: resp.completion_tokens,
                    estimated_usd: Self::estimate_cost_usd(
                        &cfg.provider,
                        resp.prompt_tokens,
                        resp.completion_tokens,
                    ),
                    created_at_utc: self.clock.now_utc_ms(),
                });
                Ok(AiConnectionTestDto {
                    ok: true,
                    provider: cfg.provider,
                    model: cfg.model,
                    latency_ms: resp.latency_ms,
                    message: format!(
                        "Kết nối thành công ({}ms): {}",
                        resp.latency_ms,
                        resp.content.trim()
                    ),
                })
            }
            Err(err) => Ok(AiConnectionTestDto {
                ok: false,
                provider: cfg.provider,
                model: cfg.model,
                latency_ms: 0,
                message: err.message().to_string(),
            }),
        }
    }

    fn run_daily_review(&self, date: &str) -> DomainResult<AiReviewDto> {
        let tasks = self.tasks_api.list_by_day(date)?;
        let week_tasks = self.tasks_api.list_week().unwrap_or_default();
        let milestones = self.milestones_api.list_milestones()?;
        let settings = self.settings_api.get_settings()?;

        let free_slots = compute_free_timebox_slots(&tasks, WORK_DAY_START_MIN, WORK_DAY_END_MIN);
        let free_slots_str = format_free_slots(&free_slots);
        let five_areas = summarize_five_areas(&week_tasks);

        let task_lines: Vec<String> = tasks
            .iter()
            .map(|t| {
                let slot = format_task_timebox(t);
                format!(
                    "- id={} | {} | title=\"{}\" | status={} | cat={} | P={} | quad={} | est={}m | locked={:?}",
                    t.id,
                    slot,
                    t.title,
                    t.status,
                    t.category,
                    t.priority,
                    t.quadrant,
                    t.estimate_minutes.unwrap_or(30),
                    t.locked_fields
                )
            })
            .collect();
        let ms_lines: Vec<String> = milestones
            .iter()
            .map(|m| {
                format!(
                    "- \"{}\" (đích {}, tiến độ {}%, {}/{})",
                    m.title, m.target_date, m.progress_pct, m.completed_tasks, m.total_tasks
                )
            })
            .collect();

        let user_prompt = format!(
            "Nhìn lại kế hoạch ngày {date} với giọng điệu ấm áp, chuyên nghiệp, mang tính đồng hành (không phán xét, không nhắc cảnh báo quá tải cứng hay MIT).\n\nKhoảng giờ trống hôm nay (08:00–22:00): {free_slots_str}\nCân bằng 5 mảng tuần này: {five_areas}\n\nCông việc trong ngày:\n{}\n\nCác Mốc đang theo dõi:\n{}\n\nHãy trả về JSON đúng cấu trúc:\n{{\"score_0_100\": 85, \"summary_md\": \"Nhận xét ấm áp, rõ ràng 2-3 câu về nhịp độ thực tế, khung giờ trống nổi bật và gợi ý cân bằng 5 mảng\", \"suggestions\": [{{\"target_work_item_id\": \"<id thật từ danh sách>\", \"action_kind\": \"reprioritize|defer|schedule\", \"title\": \"Tiêu đề ngắn\", \"reason\": \"Lý do\", \"priority\": \"P1|P2|P3|P4 hoặc null\", \"quadrant\": \"do_now|schedule|delegate|eliminate|someday hoặc null\", \"planned_date\": \"YYYY-MM-DD hoặc null\"}}]}}\nChỉ tạo tối đa 3 gợi ý có target_work_item_id khớp đúng id thật ở trên.",
            if task_lines.is_empty() {
                "(Trống)".to_string()
            } else {
                task_lines.join("\n")
            },
            if ms_lines.is_empty() {
                "(Chưa có mốc)".to_string()
            } else {
                ms_lines.join("\n")
            }
        );

        // Thu goi AI that truoc; bat ky loi mang/parse nao deu fallback em ve RustHeuristicEngine
        if let Ok(Some((resp, provider_label))) =
            self.try_call_llm("daily_review", user_prompt, true, None)
        {
            if let Ok(parsed) =
                serde_json::from_str::<LlmReviewJson>(strip_code_fences(&resp.content))
            {
                let review_id = self.id_generator.next_id();
                let mut suggestions = Vec::new();
                for s in parsed.suggestions.into_iter().take(3) {
                    if let Some(target) = tasks.iter().find(|t| t.id == s.target_work_item_id) {
                        let blocked = (s.priority.is_some()
                            && target.locked_fields.iter().any(|f| f == "priority"))
                            || (s.quadrant.is_some()
                                && target.locked_fields.iter().any(|f| f == "quadrant"))
                            || (s.planned_date.is_some()
                                && target.locked_fields.iter().any(|f| f == "planned_date"));
                        let payload_json = serde_json::json!({
                            "priority": s.priority,
                            "quadrant": s.quadrant,
                            "planned_date": s.planned_date.flatten(),
                        })
                        .to_string();
                        suggestions.push(AiSuggestionRecord {
                            id: self.id_generator.next_id(),
                            review_id: review_id.clone(),
                            target_work_item_id: s.target_work_item_id,
                            action_kind: s.action_kind,
                            title: s.title,
                            reason: s.reason,
                            payload_json,
                            respects_manual_lock: true,
                            blocked_by_manual_lock: blocked,
                            applied_at_utc: None,
                        });
                    }
                }
                let record = AiReviewRecord {
                    id: review_id,
                    scope_kind: "day".to_string(),
                    scope_key: date.to_string(),
                    provider: provider_label,
                    score_0_100: parsed.score_0_100.clamp(0, 100),
                    summary_md: parsed.summary_md,
                    created_at_utc: self.clock.now_utc_ms(),
                    suggestions,
                };
                self.repository.save_review(&record)?;
                return Ok(AiReviewDto::from(&record));
            }
        }

        let eval_input = DailyEvalInput {
            date: date.to_string(),
            language: settings.language,
            daily_capacity_minutes: settings.daily_capacity_minutes,
            tasks: tasks
                .into_iter()
                .map(|t| TaskEvalSnapshot {
                    id: t.id,
                    title: t.title,
                    status: t.status,
                    priority: t.priority,
                    quadrant: t.quadrant,
                    is_mit: t.is_mit,
                    estimate_minutes: t.estimate_minutes.unwrap_or(30),
                    milestone_id: t.milestone_id,
                    priority_locked: t.locked_fields.iter().any(|f| f == "priority"),
                    quadrant_locked: t.locked_fields.iter().any(|f| f == "quadrant"),
                    schedule_locked: t.locked_fields.iter().any(|f| f == "planned_date"),
                })
                .collect(),
            milestones: milestones
                .into_iter()
                .map(|m| MilestoneEvalSnapshot {
                    id: m.id,
                    title: m.title,
                    target_date: m.target_date,
                    status: m.status,
                    progress_pct: m.progress_pct,
                })
                .collect(),
        };

        let review = evaluate_day(
            self.id_generator.next_id(),
            || self.id_generator.next_id(),
            &eval_input,
            self.clock.now_utc_ms(),
        );
        self.repository.save_review(&review)?;
        Ok(AiReviewDto::from(&review))
    }

    fn get_latest_review(&self, date: &str) -> DomainResult<Option<AiReviewDto>> {
        let found = self.repository.find_latest_for_day(date)?;
        Ok(found.as_ref().map(AiReviewDto::from))
    }

    fn apply_suggestion(&self, suggestion_id: &str) -> DomainResult<WorkItemDto> {
        let suggestion = self
            .repository
            .find_suggestion_by_id(suggestion_id)?
            .ok_or_else(|| {
                DomainError::not_found(
                    "AI_SUGGESTION_NOT_FOUND",
                    format!("AI suggestion '{suggestion_id}' was not found."),
                )
            })?;

        if suggestion.applied_at_utc.is_some() {
            return Err(DomainError::conflict(
                "AI_SUGGESTION_ALREADY_APPLIED",
                "This AI suggestion has already been applied.",
            ));
        }

        let payload: SuggestionPayload =
            serde_json::from_str(&suggestion.payload_json).map_err(|err| {
                DomainError::unexpected(
                    "AI_SUGGESTION_PAYLOAD_INVALID",
                    format!("Invalid suggestion payload: {err}"),
                )
            })?;

        let updated = self
            .tasks_api
            .apply_confirmed_ai_change(ConfirmedAiChange {
                target_work_item_id: suggestion.target_work_item_id,
                priority: payload.priority,
                quadrant: payload.quadrant,
                planned_date: payload.planned_date,
            })?;

        self.repository
            .mark_suggestion_applied(suggestion_id, self.clock.now_utc_ms())?;
        Ok(updated)
    }

    fn chat_with_context(
        &self,
        date: &str,
        message: &str,
        history: Vec<AiChatTurn>,
        page_context: Option<AiPageContext>,
    ) -> DomainResult<AiChatReplyDto> {
        let cleaned = message.trim();
        if cleaned.is_empty() {
            return Err(DomainError::validation(
                "AI_EMPTY_CHAT",
                "Chat message cannot be empty.",
            ));
        }

        let day_tasks = self.tasks_api.list_by_day(date)?;
        let week_tasks = self.tasks_api.list_week()?;
        let milestones = self.milestones_api.list_milestones()?;
        let extras_blob = self
            .settings_api
            .get_workspace_blob(EXTRAS_BLOB_KEY)
            .ok()
            .flatten();
        let meetings_blob = self
            .settings_api
            .get_workspace_blob(MEETINGS_BLOB_KEY)
            .ok()
            .flatten();

        let ctx = page_context.unwrap_or_default();
        let free_slots =
            compute_free_timebox_slots(&day_tasks, WORK_DAY_START_MIN, WORK_DAY_END_MIN);
        let free_slots_str = format_free_slots(&free_slots);
        let five_areas_str = summarize_five_areas(&week_tasks);
        let notes_ctx = extract_relevant_notes(
            extras_blob.as_deref(),
            cleaned,
            ctx.active_note_id.as_deref(),
        );
        let meetings_ctx = extract_relevant_meetings(
            meetings_blob.as_deref(),
            cleaned,
            ctx.active_meeting_id.as_deref(),
        );
        let valid_note_ids: Vec<String> = notes_ctx.iter().map(|n| n.id.clone()).collect();
        let valid_meeting_ids: Vec<String> = meetings_ctx.iter().map(|m| m.id.clone()).collect();

        let done_today = day_tasks.iter().filter(|t| t.status == "done").count();
        let pending_today = day_tasks
            .iter()
            .filter(|t| t.status != "done" && t.status != "archived")
            .count();
        let done_week = week_tasks.iter().filter(|t| t.status == "done").count();

        let page_summary = format_page_context(&ctx);
        let today_summary: String = day_tasks
            .iter()
            .map(|t| {
                format!(
                    "- [{}] {} | {} ({}, {}, {}p)",
                    t.status,
                    format_task_timebox(t),
                    t.title,
                    area_label(&t.category),
                    t.priority,
                    t.estimate_minutes.unwrap_or(30)
                )
            })
            .collect::<Vec<_>>()
            .join("\n");

        let ms_summary: String = milestones
            .iter()
            .take(6)
            .map(|m| {
                format!(
                    "- {} (đích {}, {}%)",
                    m.title, m.target_date, m.progress_pct
                )
            })
            .collect::<Vec<_>>()
            .join("\n");

        let notes_summary = format_notes_context(&notes_ctx);
        let meetings_summary = format_meetings_context(&meetings_ctx);

        let recent_history: String = history
            .iter()
            .rev()
            .take(6)
            .rev()
            .map(|h| format!("{}: {}", h.role, truncate_utf8(&h.text, 400)))
            .collect::<Vec<_>>()
            .join("\n");

        let today_vn = self.today_vn_context();
        let user_prompt = format!(
            "[Thời điểm hiện tại]\n- Hôm nay: {today_vn} | Ngày đang xem: {date}\n\n[Màn hình người dùng đang mở]\n{page_summary}\n\n[Lịch hôm nay & Timebox]\n- Hoàn thành: {done_today} xong, {pending_today} còn lại | Tuần: {done_week}/{} việc xong\n- Khoảng giờ trống (08:00–22:00): {free_slots_str}\n- Danh sách hôm nay:\n{}\n\n[Cân bằng 5 mảng tuần này]\n{five_areas_str}\n\n[Ghi chú liên quan / đang mở]\n{notes_summary}\n\n[Biên bản họp gần đây / đang mở]\n{meetings_summary}\n\n[Mốc quan trọng]\n{}\n\n[Hội thoại gần đây]\n{}\n\n[Câu hỏi người dùng]\n{cleaned}\n\n[Định dạng trả lời bắt buộc]\nTrả về JSON đúng mẫu sau:\n{{\"reply_md\": \"Câu trả lời Markdown chuyên nghiệp, ấm áp, có diễn giải bản chất & ví dụ khi cần\", \"actions\": [{{\"kind\": \"add_task|open_note|open_meeting|open_tab\", \"label\": \"Nhãn nút ngắn\", \"title\": \"(cho add_task)\", \"planned_date\": \"YYYY-MM-DD (tùy chọn)\", \"timebox_start_min\": 840, \"category\": \"work|finance|health|family|personal\", \"priority\": \"P1|P2|P3|P4\", \"target_id\": \"(id thật cho open_note/open_meeting)\", \"target_tab\": \"dashboard|daily|weekly|calendar|notes|meetings|converter\"}}], \"follow_ups\": [\"Câu hỏi gợi mở tiếp 1?\", \"Câu hỏi gợi mở tiếp 2?\"]}}\nChỉ tạo tối đa 3 actions khi thật sự hữu ích (để [] nếu chỉ là câu hỏi kiến thức/tư vấn), không bịa target_id. Luôn gợi ý 2-3 follow_ups ngắn gọn (<65 ký tự).",
            week_tasks.len(),
            if today_summary.is_empty() {
                "(Trống)"
            } else {
                &today_summary
            },
            if ms_summary.is_empty() {
                "(Chưa có)"
            } else {
                &ms_summary
            },
            if recent_history.is_empty() {
                "(Bắt đầu hội thoại mới)"
            } else {
                &recent_history
            }
        );

        if let Some((resp, provider_label)) = self.try_call_llm("chat", user_prompt, true, None)? {
            let (reply, actions, follow_ups) =
                parse_brain_chat_reply(&resp.content, &valid_note_ids, &valid_meeting_ids);
            return Ok(AiChatReplyDto {
                reply,
                actions,
                follow_ups,
                provider_used: provider_label,
                used_fallback: false,
            });
        }

        // Fallback offline dua tren gio trong Timebox, 5 mang va so luong ghi chu/bien ban that
        let next_slot_hint = free_slots
            .first()
            .map(|(s, e)| {
                format!(
                    "{}–{} ({}p)",
                    format_min_hhmm(*s),
                    format_min_hhmm(*e),
                    e - s
                )
            })
            .unwrap_or_else(|| "chưa còn khoảng trống >= 15p trong 08:00–22:00".to_string());
        let fallback_reply = format!(
            "**Tóm tắt nhanh (Chế độ Offline)**\n- Hôm nay bạn còn **{pending_today} việc** chưa xong ({done_today} đã hoàn thành); khung giờ trống tiếp theo: **{next_slot_hint}**.\n- Cân bằng tuần: {five_areas_str}\n- Đang có **{note_count} ghi chú** và **{mtg_count} biên bản họp** sẵn sàng làm ngữ cảnh.\n\n*Mẹo:* Vào **Cài đặt → Kết nối AI** để gắn Gemini / OpenAI / Ollama — khi đó Bộ não AI có thể diễn giải sâu, đọc chi tiết ghi chú/biên bản và tạo hành động 1-click.",
            note_count = notes_ctx.len(),
            mtg_count = meetings_ctx.len()
        );
        Ok(AiChatReplyDto {
            reply: fallback_reply,
            actions: Vec::new(),
            follow_ups: vec![
                "Hôm nay nên ưu tiên việc nào trước?".to_string(),
                "Xem cân bằng 5 mảng tuần này".to_string(),
            ],
            provider_used: "offline:heuristic".to_string(),
            used_fallback: true,
        })
    }

    fn rewrite_note(&self, raw_text: &str, mode: &str) -> DomainResult<AiNoteRewriteDto> {
        let cleaned = raw_text.trim();
        if cleaned.is_empty() {
            return Err(DomainError::validation(
                "AI_EMPTY_NOTE",
                "Note content cannot be empty.",
            ));
        }

        let mode_desc = match mode {
            "bullets" => "gạch đầu dòng ý chính sắc nét, loại bỏ câu trùng lặp, ngắn gọn dễ quét (dùng <h4>, <ul>, <li>, <b>)",
            "meeting" => "biên bản họp / thông báo chuẩn hành chính Việt Nam cực kỳ rõ ràng: mở đầu bằng <h3>BIÊN BẢN HỌP</h3> và dòng trích yếu <p><i>(V/v. ...)</i></p>, tiếp theo chia đúng 3 mục La Mã in đậm gồm <h4>I. THỜI GIAN, ĐỊA ĐIỂM VÀ THÀNH PHẦN</h4> (dùng <ol><li><b>Thời gian:</b> ...</li><li><b>Địa điểm:</b> ...</li><li><b>Thành phần:</b> ...</li></ol> — mục nào chưa nêu rõ ghi 'Đang cập nhật'), <h4>II. NỘI DUNG VÀ CHƯƠNG TRÌNH</h4> (chia ý lớn bằng <p><b>1. ...</b></p>, <p><b>2. ...</b></p> kèm danh sách mốc giờ/chi tiết bằng <ul><li>...</li></ul>), và <h4>III. PHÂN CÔNG VÀ MỘT SỐ VIỆC LIÊN QUAN</h4> (chia nhóm công việc bằng <p><b>1. ...</b></p>, <p><b>2. ...</b></p> kèm <ul><li>...</li></ul> ghi rõ người phụ trách, hạn chót và lưu ý)",
            _ => "biên tập lại thành các đoạn văn mạch lạc, tự chia xuống dòng hợp lý, loại bỏ lặp từ/câu thừa và in đậm mốc giờ/người phụ trách (dùng <p>, <b>)",
        };

        let today_ctx = self.today_vn_context();
        let user_prompt = format!(
            "Hôm nay là {today_ctx}. Biên tập ghi chú dưới đây bằng tiếng Việt tự nhiên theo kiểu {mode_desc}. KHÔNG copy nguyên xi câu lặp lại, KHÔNG đưa tiêu đề mục vào danh sách tasks. Nếu nội dung nhắc đến thứ hoặc ngày (VD: Thứ 7, Chủ nhật, ngày mai, 5/1...), BẮT BUỘC tính đúng ngày tương ứng và gắn vào đầu từng phần tử trong mảng tasks (VD: \"T7 (02/01): Chạy bền 5km\", \"CN (03/01): Nộp bản thảo\"). Chỉ dùng thẻ HTML cơ bản (<p>, <h3>, <h4>, <ol>, <ul>, <li>, <b>, <i>), tuyệt đối không dùng script hay style.\nTrả về JSON đúng mẫu:\n{{\"html\": \"<h3>...</h3>...\", \"tasks\": [\"Đầu việc hành động ngắn gọn 1\", \"Đầu việc 2\"]}}\n\nNội dung gốc:\n{cleaned}"
        );

        match self.try_call_llm("rewrite_note", user_prompt, true, None)? {
            Some((resp, provider_label)) => {
                let parsed =
                    serde_json::from_str::<LlmNoteRewriteJson>(strip_code_fences(&resp.content))
                        .map_err(|err| {
                            DomainError::unexpected(
                                "AI_NOTE_JSON_PARSE",
                                format!("AI trả về định dạng chưa hợp lệ: {err}"),
                            )
                        })?;
                Ok(AiNoteRewriteDto {
                    html: parsed.html,
                    tasks: parsed.tasks.into_iter().take(5).collect(),
                    provider_used: provider_label,
                    used_fallback: false,
                })
            }
            None => Ok(AiNoteRewriteDto {
                html: String::new(),
                tasks: Vec::new(),
                provider_used: "offline:heuristic".to_string(),
                used_fallback: true,
            }),
        }
    }

    fn transcribe_audio(
        &self,
        file_name: &str,
        mime_type: &str,
        base64_audio: &str,
        mode: &str,
    ) -> DomainResult<AiAudioTranscribeDto> {
        let cfg = self.settings_api.get_ai_config()?;
        if cfg.provider != "gemini" || base64_audio.trim().is_empty() {
            return Ok(AiAudioTranscribeDto {
                transcript: String::new(),
                html: String::new(),
                tasks: Vec::new(),
                provider_used: "offline:heuristic".to_string(),
                used_fallback: true,
            });
        }

        let today_ctx = self.today_vn_context();
        let user_prompt = format!(
            "Hôm nay là {today_ctx}. Hãy nghe kỹ đoạn ghi âm đính kèm (tệp \"{file_name}\"). Nếu trong đoạn âm thanh có giọng nói, hãy xuất lời tiếng Việt chính xác (transcript). Nếu chỉ là tiếng nhạc/không có lời nói, hãy ghi rõ trong transcript là \"(Đoạn âm thanh chỉ có nhạc/âm nền, không có lời nói)\". Sau đó biên tập thành HTML sạch theo kiểu '{mode}' (chỉ dùng <p>, <h4>, <ul>, <li>, <b>) và trích xuất tối đa 4 đầu việc cụ thể (để mảng rỗng nếu không có lời nói). Nếu nội dung nhắc đến thứ hoặc ngày (VD: Thứ 7, Chủ nhật, ngày mai, 5/1...), BẮT BUỘC tính đúng ngày tương ứng và gắn vào đầu từng phần tử trong mảng tasks (VD: \"T7 (02/01): Chạy bền 5km\", \"CN (03/01): Nộp bản thảo\").\nTrả về JSON:\n{{\"transcript\": \"...\", \"html\": \"...\", \"tasks\": [\"...\"]}}"
        );

        let audio = Some(AiAudioAttachment {
            mime_type: mime_type.to_string(),
            base64_data: base64_audio.to_string(),
        });

        match self.try_call_llm("transcribe_audio", user_prompt, true, audio)? {
            Some((resp, provider_label)) => {
                let parsed = serde_json::from_str::<LlmAudioJson>(strip_code_fences(&resp.content))
                    .map_err(|err| {
                        DomainError::unexpected(
                            "AI_AUDIO_JSON_PARSE",
                            format!("Gemini trả về JSON âm thanh chưa hợp lệ: {err}"),
                        )
                    })?;
                Ok(AiAudioTranscribeDto {
                    transcript: parsed.transcript,
                    html: parsed.html,
                    tasks: parsed.tasks.into_iter().take(4).collect(),
                    provider_used: provider_label,
                    used_fallback: false,
                })
            }
            None => Ok(AiAudioTranscribeDto {
                transcript: String::new(),
                html: String::new(),
                tasks: Vec::new(),
                provider_used: "offline:heuristic".to_string(),
                used_fallback: true,
            }),
        }
    }

    fn transcribe_meeting_chunk(
        &self,
        chunk_index: u32,
        offset_secs: u64,
        mime_type: &str,
        base64_audio: &str,
        industry_context: Option<&str>,
        custom_instructions: Option<&str>,
    ) -> DomainResult<MeetingChunkTranscriptDto> {
        let cfg = self.settings_api.get_ai_config()?;
        let explicit_ind = industry_context
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);
        let extra_inst = custom_instructions
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);

        if cfg.provider != "gemini" || base64_audio.trim().is_empty() {
            return Ok(MeetingChunkTranscriptDto {
                detected_industry: explicit_ind
                    .unwrap_or_else(|| "Tu dong (chua ket noi Gemini)".to_string()),
                segments: Vec::new(),
                provider_used: "offline:heuristic".to_string(),
                used_fallback: true,
            });
        }

        let ind_rule = match &explicit_ind {
            Some(ind) => format!(
                "Lĩnh vực/loại cuộc họp do người dùng chỉ định: \"{ind}\". Ưu tiên nghe chuẩn thuật ngữ và tên riêng của lĩnh vực này."
            ),
            None => "Người dùng KHÔNG chỉ định ngành nghề: hãy TỰ ĐỘNG phân loại lĩnh vực và loại cuộc họp ngắn gọn trong trường detected_industry (VD: \"CNTT / Họp đồ án\", \"Kinh doanh\", \"Học tập\").".to_string(),
        };
        let extra_rule = match &extra_inst {
            Some(inst) => format!("\nChỉ dẫn riêng của người dùng: {inst}"),
            None => String::new(),
        };

        let chunk_no = chunk_index + 1;
        let user_prompt = format!(
            "Đây là đoạn ghi âm số {chunk_no} của một cuộc họp (tính mốc offset_sec bắt đầu từ 0 cho riêng đoạn này).\n{ind_rule}{extra_rule}\nHãy bóc băng chính xác tiếng Việt (giữ thuật ngữ tiếng Anh chuyên ngành nếu có), chia thành các đoạn phát biểu tự nhiên kèm người nói (VD: \"Người nói 1\", \"Người nói 2\" hoặc tên thật nếu nghe được). Nếu hoàn toàn chỉ có im lặng/nhạc nền, trả mảng segments rỗng.\nTrả về JSON đúng mẫu:\n{{\"detected_industry\": \"...\", \"segments\": [{{\"offset_sec\": 0, \"speaker\": \"Người nói 1\", \"text\": \"...\"}}]}}"
        );

        let audio = Some(AiAudioAttachment {
            mime_type: mime_type.to_string(),
            base64_data: base64_audio.to_string(),
        });

        match self.try_call_llm("transcribe_meeting_chunk", user_prompt, true, audio)? {
            Some((resp, provider_label)) => {
                let parsed =
                    serde_json::from_str::<LlmMeetingChunkJson>(strip_code_fences(&resp.content))
                        .map_err(|err| {
                        DomainError::unexpected(
                            "AI_MEETING_CHUNK_JSON_PARSE",
                            format!(
                                "Gemini trả về JSON bóc băng đoạn {chunk_no} chưa hợp lệ: {err}"
                            ),
                        )
                    })?;
                let segments = parsed
                    .segments
                    .into_iter()
                    .filter(|s| !s.text.trim().is_empty())
                    .map(|s| MeetingTranscriptSegmentDto {
                        timestamp: format_timestamp_secs(offset_secs.saturating_add(s.offset_sec)),
                        speaker: if s.speaker.trim().is_empty() {
                            "Người nói".to_string()
                        } else {
                            s.speaker.trim().to_string()
                        },
                        text: s.text.trim().to_string(),
                    })
                    .collect();
                let final_ind = explicit_ind.unwrap_or_else(|| {
                    let auto = parsed.detected_industry.trim();
                    if auto.is_empty() {
                        "Cuộc họp chung".to_string()
                    } else {
                        auto.to_string()
                    }
                });
                Ok(MeetingChunkTranscriptDto {
                    detected_industry: final_ind,
                    segments,
                    provider_used: provider_label,
                    used_fallback: false,
                })
            }
            None => Ok(MeetingChunkTranscriptDto {
                detected_industry: explicit_ind.unwrap_or_else(|| "Cuộc họp chung".to_string()),
                segments: Vec::new(),
                provider_used: "offline:heuristic".to_string(),
                used_fallback: true,
            }),
        }
    }

    fn synthesize_meeting_minutes(
        &self,
        title: &str,
        detected_industry: &str,
        duration_secs: u64,
        source_label: &str,
        segments: &[MeetingTranscriptSegmentDto],
        industry_context: Option<&str>,
        custom_instructions: Option<&str>,
    ) -> DomainResult<MeetingMinutesDto> {
        let explicit_ind = industry_context
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);
        let extra_inst = custom_instructions
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);
        let effective_ind = explicit_ind
            .clone()
            .unwrap_or_else(|| detected_industry.trim().to_string());
        let final_ind_fallback = if effective_ind.is_empty() {
            "Cuộc họp chung".to_string()
        } else {
            effective_ind.clone()
        };

        if segments.is_empty() {
            return Ok(MeetingMinutesDto {
                title: title.trim().to_string(),
                detected_industry: final_ind_fallback,
                note_summary: "Không phát hiện lời nói rõ ràng trong bản ghi âm (hoặc chưa kết nối Gemini AI). Bạn có thể kiểm tra cấu hình Gemini trong Cài đặt rồi thử bóc băng lại.".to_string(),
                key_decisions: Vec::new(),
                action_items: Vec::new(),
                detailed_topics: Vec::new(),
                provider_used: "offline:heuristic".to_string(),
                used_fallback: true,
            });
        }

        let transcript_text: String = segments
            .iter()
            .map(|s| format!("[{}] {}: {}", s.timestamp, s.speaker, s.text))
            .collect::<Vec<_>>()
            .join("\n");
        let clipped_transcript = if transcript_text.len() > 28_000 {
            transcript_text.chars().take(28_000).collect::<String>()
        } else {
            transcript_text
        };

        let ind_rule = match &explicit_ind {
            Some(ind) => format!("Bối cảnh/ngành do người dùng chỉ định: \"{ind}\"."),
            None => format!("Hãy tự phân loại chính xác ngành/loại cuộc họp vào detected_industry (gợi ý hiện tại: \"{final_ind_fallback}\")."),
        };
        let extra_rule = match &extra_inst {
            Some(inst) => format!("\nChỉ dẫn riêng của người dùng: {inst}"),
            None => String::new(),
        };
        let today_ctx = self.today_vn_context();
        let dur_label = format_timestamp_secs(duration_secs);
        let user_prompt = format!(
            "Hôm nay là {today_ctx}. Tổng hợp biên bản cuộc họp \"{title}\" (thời lượng {dur_label}, nguồn: {source_label}).\n{ind_rule}{extra_rule}\n\nYêu cầu tạo 2 mức nội dung rõ ràng:\n1. Mức gọn cho Ghi chú trong app:\n   - note_summary: 3–4 câu súc tích nắm trọn nội dung chính.\n   - key_decisions: 3–6 gạch đầu dòng ngắn gọn các ý chính/quyết định đã chốt.\n   - action_items: tối đa 8 đầu việc cụ thể (title ngắn gọn hành động, owner ai phụ trách, due_date YYYY-MM-DD hoặc mô tả ngắn, priority P1|P2|P3).\n2. Mức chi tiết đầy đủ cho file Word .docx:\n   - detailed_topics: chia toàn bộ diễn biến theo từng chủ đề (time_range vd \"00:00 - 11:35\", heading tên chủ đề, details viết đầy đủ chi tiết nhiều câu giữ nguyên luận điểm, con số, yêu cầu sửa và thống nhất).\n\nTrả về JSON đúng mẫu:\n{{\"title\":\"...\",\"detected_industry\":\"...\",\"note_summary\":\"...\",\"key_decisions\":[\"...\"],\"action_items\":[{{\"title\":\"...\",\"owner\":\"...\",\"due_date\":\"...\",\"priority\":\"P2\"}}],\"detailed_topics\":[{{\"time_range\":\"00:00 - 05:00\",\"heading\":\"...\",\"details\":\"...\"}}]}}\n\nBản bóc băng có mốc thời gian:\n{clipped_transcript}"
        );

        match self.try_call_llm("synthesize_meeting_minutes", user_prompt, true, None)? {
            Some((resp, provider_label)) => {
                let parsed =
                    serde_json::from_str::<LlmMeetingMinutesJson>(strip_code_fences(&resp.content))
                        .map_err(|err| {
                            DomainError::unexpected(
                                "AI_MEETING_MINUTES_JSON_PARSE",
                                format!("Gemini trả về JSON biên bản chưa hợp lệ: {err}"),
                            )
                        })?;
                Ok(MeetingMinutesDto {
                    title: if parsed.title.trim().is_empty() {
                        title.trim().to_string()
                    } else {
                        parsed.title.trim().to_string()
                    },
                    detected_industry: explicit_ind.unwrap_or_else(|| {
                        if parsed.detected_industry.trim().is_empty() {
                            final_ind_fallback
                        } else {
                            parsed.detected_industry.trim().to_string()
                        }
                    }),
                    note_summary: parsed.note_summary.trim().to_string(),
                    key_decisions: parsed
                        .key_decisions
                        .into_iter()
                        .map(|d| d.trim().to_string())
                        .filter(|d| !d.is_empty())
                        .take(8)
                        .collect(),
                    action_items: parsed
                        .action_items
                        .into_iter()
                        .filter(|a| !a.title.trim().is_empty())
                        .take(10)
                        .map(|a| MeetingActionItemDto {
                            title: a.title.trim().to_string(),
                            owner: if a.owner.trim().is_empty() {
                                "Chưa phân công".to_string()
                            } else {
                                a.owner.trim().to_string()
                            },
                            due_date: a.due_date.trim().to_string(),
                            priority: match a.priority.trim().to_uppercase().as_str() {
                                "P1" => "P1".to_string(),
                                "P3" => "P3".to_string(),
                                "P4" => "P4".to_string(),
                                _ => "P2".to_string(),
                            },
                        })
                        .collect(),
                    detailed_topics: parsed
                        .detailed_topics
                        .into_iter()
                        .filter(|t| !t.heading.trim().is_empty())
                        .map(|t| MeetingTopicDetailDto {
                            time_range: t.time_range.trim().to_string(),
                            heading: t.heading.trim().to_string(),
                            details: t.details.trim().to_string(),
                        })
                        .collect(),
                    provider_used: provider_label,
                    used_fallback: false,
                })
            }
            None => {
                // Fallback offline: gom noi dung chinh tu cac doan boc bang san co
                let first_lines: Vec<String> = segments
                    .iter()
                    .take(4)
                    .map(|s| format!("[{}] {}", s.timestamp, s.text))
                    .collect();
                Ok(MeetingMinutesDto {
                    title: title.trim().to_string(),
                    detected_industry: final_ind_fallback,
                    note_summary: format!(
                        "Bản nháp offline từ {} đoạn phát biểu ({dur_label}). Kết nối Gemini để tổng hợp thông minh hơn.",
                        segments.len()
                    ),
                    key_decisions: first_lines,
                    action_items: Vec::new(),
                    detailed_topics: vec![MeetingTopicDetailDto {
                        time_range: format!("00:00 - {dur_label}"),
                        heading: "Nội dung ghi nhận".to_string(),
                        details: segments
                            .iter()
                            .map(|s| format!("{} ({}): {}", s.speaker, s.timestamp, s.text))
                            .collect::<Vec<_>>()
                            .join("\n"),
                    }],
                    provider_used: "offline:heuristic".to_string(),
                    used_fallback: true,
                })
            }
        }
    }

    fn plan_milestone_steps(&self, milestone_id: &str) -> DomainResult<AiMilestonePlanDto> {
        let milestones = self.milestones_api.list_milestones()?;
        let ms = milestones
            .into_iter()
            .find(|m| m.id == milestone_id)
            .ok_or_else(|| {
                DomainError::not_found(
                    "MILESTONE_NOT_FOUND",
                    format!("Milestone '{milestone_id}' was not found."),
                )
            })?;

        let user_prompt = format!(
            "Chia lộ trình ngược cho Mốc quan trọng \"{}\" (loại: {}, ngày đích: {}). Hãy tạo 3 đến 4 bước công việc cụ thể, ngắn gọn, có thể thực hiện ngay.\nTrả về JSON:\n{{\"steps\": [{{\"title\": \"Tên bước\", \"priority\": \"P1|P2|P3\", \"quadrant\": \"do_now|schedule\", \"estimate_minutes\": 60}}]}}",
            ms.title, ms.kind, ms.target_date
        );

        let today = self.today_vn_iso();
        let mut created_tasks = Vec::new();
        if let Some((resp, provider_label)) =
            self.try_call_llm("plan_milestone", user_prompt, true, None)?
        {
            let parsed =
                serde_json::from_str::<LlmMilestonePlanJson>(strip_code_fences(&resp.content))
                    .map_err(|err| {
                        DomainError::unexpected(
                            "AI_MILESTONE_JSON_PARSE",
                            format!(
                                "AI ({provider_label}) trả về JSON chia chặng chưa hợp lệ: {err}"
                            ),
                        )
                    })?;
            let steps: Vec<_> = parsed.steps.into_iter().take(5).collect();
            let dates = distribute_milestone_dates(&today, &ms.target_date, steps.len());
            for (idx, step) in steps.into_iter().enumerate() {
                let prio = step.priority.as_deref().unwrap_or("P2");
                let est = step.estimate_minutes.unwrap_or(60).clamp(15, 240);
                let planned = dates.get(idx).cloned().unwrap_or_else(|| today.clone());
                let raw = format!("[{}] {} !{prio} ~{est}m", ms.title, step.title.trim());
                let task = self.tasks_api.quick_capture(QuickCaptureRequest {
                    raw_input: raw,
                    planned_date: Some(planned),
                    default_quadrant: step.quadrant.or_else(|| Some("schedule".to_string())),
                    auto_classify: Some(true),
                })?;
                let linked = self.tasks_api.manual_update(ManualUpdateTaskRequest {
                    id: task.id,
                    milestone_id: Some(Some(ms.id.clone())),
                    ..ManualUpdateTaskRequest::default()
                })?;
                created_tasks.push(linked);
            }
            if !created_tasks.is_empty() {
                return Ok(AiMilestonePlanDto {
                    milestone_title: ms.title,
                    created_tasks,
                    provider_used: provider_label,
                    used_fallback: false,
                });
            }
        }

        // Fallback offline 3 chang lo trinh nguoc (rai ngay hop ly tu hom nay toi ngay dich)
        let fallback_steps = [
            "Chặng 1: Chốt phạm vi & tài liệu đầu vào !P1 ~60m",
            "Chặng 2: Triển khai phần nội dung trọng tâm !P1 ~90m",
            "Chặng 3: Rà soát, hoàn thiện & bàn giao trước hạn !P2 ~45m",
        ];
        let fallback_dates =
            distribute_milestone_dates(&today, &ms.target_date, fallback_steps.len());
        for (idx, step_title) in fallback_steps.iter().enumerate() {
            let planned = fallback_dates
                .get(idx)
                .cloned()
                .unwrap_or_else(|| today.clone());
            let task = self.tasks_api.quick_capture(QuickCaptureRequest {
                raw_input: format!("[{}] {step_title}", ms.title),
                planned_date: Some(planned),
                default_quadrant: Some(if idx == 0 { "do_now" } else { "schedule" }.to_string()),
                auto_classify: Some(true),
            })?;
            let linked = self.tasks_api.manual_update(ManualUpdateTaskRequest {
                id: task.id,
                milestone_id: Some(Some(ms.id.clone())),
                ..ManualUpdateTaskRequest::default()
            })?;
            created_tasks.push(linked);
        }

        Ok(AiMilestonePlanDto {
            milestone_title: ms.title,
            created_tasks,
            provider_used: "offline:heuristic".to_string(),
            used_fallback: true,
        })
    }

    fn break_down_task(&self, task_id: &str) -> DomainResult<AiTaskBreakdownDto> {
        let week_tasks = self.tasks_api.list_week()?;
        let Some(parent) = week_tasks.into_iter().find(|t| t.id == task_id) else {
            return Err(DomainError::not_found(
                "TASK_NOT_FOUND",
                format!("Work item '{task_id}' was not found."),
            ));
        };

        let total_est = parent.estimate_minutes.unwrap_or(60).clamp(45, 480);
        let fallback_est = (total_est / 3).clamp(15, 120);
        let short_title: String = parent.title.chars().take(60).collect();

        let user_prompt = format!(
            "Chia nhỏ công việc \"{}\" (thời lượng ước tính: {}m, ưu tiên: {}) thành đúng 3 bước hành động cụ thể, ngắn gọn để làm xong ngay.\nTrả về JSON đúng mẫu:\n{{\"steps\": [{{\"title\": \"Tên bước ngắn gọn\", \"estimate_minutes\": 20, \"priority\": \"P1|P2|P3\"}}]}}",
            parent.title, total_est, parent.priority
        );

        let mut created_tasks = Vec::new();
        if let Some((resp, provider_label)) =
            self.try_call_llm("break_down_task", user_prompt, true, None)?
        {
            if let Ok(parsed) =
                serde_json::from_str::<LlmMilestonePlanJson>(strip_code_fences(&resp.content))
            {
                for step in parsed.steps.into_iter().take(3) {
                    let title = step.title.trim();
                    if title.is_empty() {
                        continue;
                    }
                    let prio = step.priority.as_deref().unwrap_or(&parent.priority);
                    let est = step.estimate_minutes.unwrap_or(fallback_est).clamp(15, 180);
                    let raw = format!("[Bước nhỏ] {title} !{prio} ~{est}m");
                    let created = self.tasks_api.quick_capture(QuickCaptureRequest {
                        raw_input: raw,
                        planned_date: parent.planned_date.clone(),
                        default_quadrant: Some(parent.quadrant.clone()),
                        auto_classify: Some(false),
                    })?;
                    let linked = self.tasks_api.manual_update(ManualUpdateTaskRequest {
                        id: created.id,
                        category: Some(parent.category.clone()),
                        milestone_id: parent.milestone_id.clone().map(Some),
                        ..ManualUpdateTaskRequest::default()
                    })?;
                    created_tasks.push(linked);
                }
                if !created_tasks.is_empty() {
                    return Ok(AiTaskBreakdownDto {
                        parent_task_id: parent.id,
                        created_tasks,
                        provider_used: provider_label,
                        used_fallback: false,
                    });
                }
            }
        }

        // Fallback offline 3 buoc nho khi mat mang, vuot Token Guard hoac JSON LLM khong hop le
        for label in [
            format!("Chuẩn bị tài liệu & phạm vi: {short_title}"),
            format!("Thực hiện phần lõi: {short_title}"),
            format!("Rà soát & hoàn thiện: {short_title}"),
        ] {
            let raw = format!("{label} !{} ~{fallback_est}m", parent.priority);
            let created = self.tasks_api.quick_capture(QuickCaptureRequest {
                raw_input: raw,
                planned_date: parent.planned_date.clone(),
                default_quadrant: Some(parent.quadrant.clone()),
                auto_classify: Some(false),
            })?;
            let linked = self.tasks_api.manual_update(ManualUpdateTaskRequest {
                id: created.id,
                category: Some(parent.category.clone()),
                milestone_id: parent.milestone_id.clone().map(Some),
                ..ManualUpdateTaskRequest::default()
            })?;
            created_tasks.push(linked);
        }

        Ok(AiTaskBreakdownDto {
            parent_task_id: parent.id,
            created_tasks,
            provider_used: "offline:heuristic".to_string(),
            used_fallback: true,
        })
    }

    fn reclassify_task(&self, task_id: &str) -> DomainResult<AiReclassifyResultDto> {
        let week_tasks = self.tasks_api.list_week()?;
        let Some(target) = week_tasks.into_iter().find(|t| t.id == task_id) else {
            return Err(DomainError::not_found(
                "TASK_NOT_FOUND",
                format!("Work item '{task_id}' was not found."),
            ));
        };

        let user_prompt = format!(
            "Phân loại công việc sau theo hồ sơ và luật cá nhân của người dùng.\nCông việc: \"{}\"\nThẻ hiện có: {:?}\nCác trường đang khóa Manual (không ghi đè): {:?}\n\nTrả về JSON đúng mẫu:\n{{\"category\": \"work|finance|health|family|personal\", \"priority\": \"P1|P2|P3|P4\", \"quadrant\": \"do_now|schedule|delegate|eliminate|someday\", \"estimate_minutes\": 45}}",
            target.title, target.tags, target.locked_fields
        );

        if let Some((resp, provider_label)) =
            self.try_call_llm("reclassify_task", user_prompt, true, None)?
        {
            let parsed =
                serde_json::from_str::<LlmReclassifyJson>(strip_code_fences(&resp.content))
                    .map_err(|err| {
                        DomainError::unexpected(
                            "AI_RECLASSIFY_JSON_PARSE",
                            format!(
                                "AI ({provider_label}) trả về JSON phân loại chưa hợp lệ: {err}"
                            ),
                        )
                    })?;
            let updated =
                self.tasks_api
                    .apply_ai_classification_unlocked(AiClassificationUpdate {
                        id: task_id.to_string(),
                        category: parsed.category,
                        priority: parsed.priority,
                        quadrant: parsed.quadrant,
                        estimate_minutes: parsed.estimate_minutes,
                    })?;
            return Ok(AiReclassifyResultDto {
                task: updated,
                provider_used: provider_label,
                used_fallback: false,
            });
        }

        let updated = self.tasks_api.reclassify_unlocked(task_id)?;
        Ok(AiReclassifyResultDto {
            task: updated,
            provider_used: "offline:heuristic".to_string(),
            used_fallback: true,
        })
    }

    fn get_token_usage_today(&self) -> DomainResult<AiTokenUsageDto> {
        let cfg = self.settings_api.get_ai_config()?;
        let sum = self
            .repository
            .summarize_token_usage_since(self.start_of_today_vn_utc_ms())?;
        Ok(AiTokenUsageDto {
            total_tokens_today: sum.total_tokens_today,
            prompt_tokens_today: sum.prompt_tokens_today,
            completion_tokens_today: sum.completion_tokens_today,
            daily_token_limit: cfg.daily_token_limit,
            estimated_usd_today: sum.estimated_usd_today,
            calls_today: sum.calls_today,
        })
    }

    fn list_learning_examples(&self) -> DomainResult<Vec<AiLearningExampleDto>> {
        let rows = self.repository.list_learning_examples(50)?;
        Ok(rows.iter().map(AiLearningExampleDto::from).collect())
    }

    fn add_learning_example(
        &self,
        request: CreateLearningExampleRequest,
    ) -> DomainResult<AiLearningExampleDto> {
        let input_text = request.input_text.trim().to_string();
        let user_output = request.user_output.trim().to_string();
        if input_text.is_empty() || user_output.is_empty() {
            return Err(DomainError::validation(
                "AI_LEARNING_EMPTY",
                "Learning example input and preferred output cannot be empty.",
            ));
        }
        let rec = AiLearningExampleRecord {
            id: self.id_generator.next_id(),
            kind: if request.kind.trim().is_empty() {
                "classification".to_string()
            } else {
                request.kind.trim().to_string()
            },
            input_text,
            ai_output: request.ai_output.trim().to_string(),
            user_output,
            created_at_utc: self.clock.now_utc_ms(),
        };
        self.repository.save_learning_example(&rec)?;
        Ok(AiLearningExampleDto::from(&rec))
    }

    fn delete_learning_example(&self, id: &str) -> DomainResult<()> {
        self.repository.delete_learning_example(id)
    }
}

fn parse_iso_to_unix_days(iso: &str) -> Option<i64> {
    let mut parts = iso.split('-');
    let y: i64 = parts.next()?.parse().ok()?;
    let m: u32 = parts.next()?.parse().ok()?;
    let d: u32 = parts.next()?.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y_adj = if m <= 2 { y - 1 } else { y };
    let era = if y_adj >= 0 { y_adj } else { y_adj - 399 } / 400;
    let yoe = y_adj - era * 400;
    let mp = i64::from(if m > 2 { m - 3 } else { m + 9 });
    let doy = (153 * mp + 2) / 5 + i64::from(d) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + doe - 719_468)
}

fn format_unix_days_iso(days: i64) -> String {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y_final = if m <= 2 { y + 1 } else { y };
    format!("{y_final:04}-{m:02}-{d:02}")
}

// Rai deu ngay du kien cho cac buoc lo trinh nguoc tu hom nay den truoc/bang ngay dich
pub fn distribute_milestone_dates(today_iso: &str, target_iso: &str, count: usize) -> Vec<String> {
    if count == 0 {
        return Vec::new();
    }
    let (Some(start), Some(end)) = (
        parse_iso_to_unix_days(today_iso),
        parse_iso_to_unix_days(target_iso),
    ) else {
        return vec![today_iso.to_string(); count];
    };
    let span = end - start;
    if span <= 0 {
        return vec![today_iso.to_string(); count];
    }
    let count_i = i64::try_from(count).unwrap_or(1);
    (0..count_i)
        .map(|i| {
            let offset = if span >= count_i {
                (((i + 1) * span) / count_i - 1).clamp(0, span)
            } else {
                (((i + 1) * span) / count_i).clamp(0, span)
            };
            format_unix_days_iso(start + offset)
        })
        .collect()
}

fn vn_weekday_label(unix_days: i64) -> &'static str {
    match (unix_days + 4).rem_euclid(7) {
        0 => "Chủ nhật",
        1 => "Thứ 2",
        2 => "Thứ 3",
        3 => "Thứ 4",
        4 => "Thứ 5",
        5 => "Thứ 6",
        _ => "Thứ 7",
    }
}

pub fn format_timestamp_secs(total_secs: u64) -> String {
    let h = total_secs / 3600;
    let m = (total_secs % 3600) / 60;
    let s = total_secs % 60;
    if h > 0 {
        format!("{h}:{m:02}:{s:02}")
    } else {
        format!("{m:02}:{s:02}")
    }
}

// Cat chuoi theo so ky tu UTF-8 an toan de khong panic tren tieng Viet
fn truncate_utf8(raw: &str, max_chars: usize) -> String {
    let cleaned = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    let total = cleaned.chars().count();
    if total <= max_chars {
        return cleaned;
    }
    let mut out: String = cleaned.chars().take(max_chars).collect();
    out.push_str("...");
    out
}

// Bo the HTML co ban khi ghi chu chi co truong html
fn strip_basic_html(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut in_tag = false;
    for ch in raw.chars() {
        match ch {
            '<' => {
                in_tag = true;
                out.push(' ');
            }
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

fn format_min_hhmm(min: i32) -> String {
    let clamped = min.clamp(0, 1440);
    format!("{:02}:{:02}", clamped / 60, clamped % 60)
}

fn area_label(category: &str) -> &'static str {
    match category {
        "work" => "Công việc",
        "finance" => "Tài chính",
        "health" => "Sức khỏe",
        "family" => "Gia đình",
        _ => "Cá nhân",
    }
}

fn format_task_timebox(t: &WorkItemDto) -> String {
    match t.timebox_start_min {
        Some(start) => {
            let dur = t.estimate_minutes.unwrap_or(30).max(15);
            format!(
                "{}–{}",
                format_min_hhmm(start),
                format_min_hhmm(start + dur)
            )
        }
        None => "Chưa xếp giờ".to_string(),
    }
}

// Tinh cac khoang gio trong thuc te >= 15 phut trong khung [work_start, work_end]
fn compute_free_timebox_slots(
    tasks: &[WorkItemDto],
    work_start: i32,
    work_end: i32,
) -> Vec<(i32, i32)> {
    if work_end <= work_start {
        return Vec::new();
    }
    let mut busy: Vec<(i32, i32)> = tasks
        .iter()
        .filter(|t| t.status != "done" && t.status != "archived")
        .filter_map(|t| {
            let start = t.timebox_start_min?;
            let dur = t.estimate_minutes.unwrap_or(30).max(15);
            let s = start.clamp(work_start, work_end);
            let e = (start + dur).clamp(work_start, work_end);
            (e > s).then_some((s, e))
        })
        .collect();
    busy.sort_by_key(|(s, _)| *s);

    let mut merged: Vec<(i32, i32)> = Vec::new();
    for (s, e) in busy {
        if let Some(last) = merged.last_mut() {
            if s <= last.1 {
                last.1 = last.1.max(e);
                continue;
            }
        }
        merged.push((s, e));
    }

    let mut free = Vec::new();
    let mut cursor = work_start;
    for (s, e) in merged {
        if s - cursor >= 15 {
            free.push((cursor, s));
        }
        cursor = cursor.max(e);
    }
    if work_end - cursor >= 15 {
        free.push((cursor, work_end));
    }
    free
}

fn format_free_slots(slots: &[(i32, i32)]) -> String {
    if slots.is_empty() {
        return "Đã kín lịch 08:00–22:00".to_string();
    }
    slots
        .iter()
        .map(|(s, e)| {
            format!(
                "{}–{} ({}p)",
                format_min_hhmm(*s),
                format_min_hhmm(*e),
                e - s
            )
        })
        .collect::<Vec<_>>()
        .join(", ")
}

fn summarize_five_areas(week_tasks: &[WorkItemDto]) -> String {
    const AREAS: [(&str, &str); 5] = [
        ("work", "Công việc"),
        ("finance", "Tài chính"),
        ("health", "Sức khỏe"),
        ("family", "Gia đình"),
        ("personal", "Cá nhân"),
    ];
    let mut parts = Vec::with_capacity(5);
    let mut empty_areas = Vec::new();
    for (key, label) in AREAS {
        let mut total = 0usize;
        let mut done = 0usize;
        for t in week_tasks {
            if t.status == "archived" {
                continue;
            }
            if t.category == key {
                total += 1;
                if t.status == "done" {
                    done += 1;
                }
            }
        }
        if total == 0 {
            empty_areas.push(label);
        }
        parts.push(format!("{label}: {done}/{total}"));
    }
    let base = parts.join(" | ");
    if empty_areas.is_empty() {
        base
    } else {
        format!(
            "{base} (mảng chưa có việc tuần này: {})",
            empty_areas.join(", ")
        )
    }
}

fn tokenize_query(query: &str) -> Vec<String> {
    query
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.chars().count() >= 2)
        .take(12)
        .map(ToString::to_string)
        .collect()
}

fn extract_relevant_notes(
    extras_json: Option<&str>,
    query: &str,
    active_note_id: Option<&str>,
) -> Vec<NoteContextItem> {
    let Some(raw) = extras_json else {
        return Vec::new();
    };
    let Ok(val) = serde_json::from_str::<serde_json::Value>(raw) else {
        return Vec::new();
    };
    let Some(notes_arr) = val.get("notes").and_then(serde_json::Value::as_array) else {
        return Vec::new();
    };
    let tokens = tokenize_query(query);

    let mut scored: Vec<(i32, usize, NoteContextItem)> = notes_arr
        .iter()
        .enumerate()
        .filter_map(|(idx, n)| {
            let id = n.get("id")?.as_str()?.trim().to_string();
            if id.is_empty() {
                return None;
            }
            let title = n
                .get("title")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Không tiêu đề")
                .trim()
                .to_string();
            let kind = n
                .get("kind")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("note")
                .to_string();
            let date = n
                .get("date")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("")
                .to_string();
            let body_raw = n
                .get("body")
                .and_then(serde_json::Value::as_str)
                .filter(|s| !s.trim().is_empty())
                .map(ToString::to_string)
                .or_else(|| {
                    n.get("html")
                        .and_then(serde_json::Value::as_str)
                        .map(strip_basic_html)
                })
                .unwrap_or_default();

            let is_active = active_note_id.is_some_and(|aid| aid == id);
            let title_lc = title.to_lowercase();
            let body_lc = body_raw.to_lowercase();
            let mut score = if is_active { 1000 } else { 0 };
            for tok in &tokens {
                if title_lc.contains(tok) {
                    score += 10;
                }
                if body_lc.contains(tok) {
                    score += 3;
                }
            }
            let snippet_limit = if is_active { 900 } else { 220 };
            Some((
                score,
                idx,
                NoteContextItem {
                    id,
                    title,
                    kind,
                    date,
                    snippet: truncate_utf8(&body_raw, snippet_limit),
                    is_active,
                },
            ))
        })
        .collect();

    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    scored
        .into_iter()
        .take(5)
        .map(|(_, _, item)| item)
        .collect()
}

fn extract_relevant_meetings(
    meetings_json: Option<&str>,
    query: &str,
    active_meeting_id: Option<&str>,
) -> Vec<MeetingContextItem> {
    let Some(raw) = meetings_json else {
        return Vec::new();
    };
    let Ok(arr) = serde_json::from_str::<Vec<serde_json::Value>>(raw) else {
        return Vec::new();
    };
    let tokens = tokenize_query(query);

    let mut scored: Vec<(i32, usize, MeetingContextItem)> = arr
        .iter()
        .enumerate()
        .filter_map(|(idx, m)| {
            let id = m.get("id")?.as_str()?.trim().to_string();
            if id.is_empty() {
                return None;
            }
            let title = m
                .get("title")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Biên bản họp")
                .trim()
                .to_string();
            let created_at = m
                .get("created_at_iso")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("")
                .to_string();
            let summary_raw = m
                .get("note_summary")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            let is_active = active_meeting_id.is_some_and(|aid| aid == id);

            let max_decisions = if is_active { 5 } else { 2 };
            let max_actions = if is_active { 6 } else { 3 };
            let decisions: Vec<String> = m
                .get("key_decisions")
                .and_then(serde_json::Value::as_array)
                .map(|list| {
                    list.iter()
                        .filter_map(serde_json::Value::as_str)
                        .take(max_decisions)
                        .map(|s| truncate_utf8(s, 140))
                        .collect()
                })
                .unwrap_or_default();
            let actions: Vec<String> = m
                .get("action_items")
                .and_then(serde_json::Value::as_array)
                .map(|list| {
                    list.iter()
                        .take(max_actions)
                        .filter_map(|a| {
                            let t = a.get("title")?.as_str()?.trim();
                            if t.is_empty() {
                                return None;
                            }
                            let owner = a
                                .get("owner")
                                .and_then(serde_json::Value::as_str)
                                .unwrap_or("");
                            let due = a
                                .get("due_date")
                                .and_then(serde_json::Value::as_str)
                                .unwrap_or("");
                            let mut line = truncate_utf8(t, 120);
                            if !owner.is_empty() {
                                line.push_str(&format!(" ({owner})"));
                            }
                            if !due.is_empty() {
                                line.push_str(&format!(" [{due}]"));
                            }
                            Some(line)
                        })
                        .collect()
                })
                .unwrap_or_default();

            let title_lc = title.to_lowercase();
            let summary_lc = summary_raw.to_lowercase();
            let mut score = if is_active { 1000 } else { 0 };
            for tok in &tokens {
                if title_lc.contains(tok) {
                    score += 10;
                }
                if summary_lc.contains(tok) {
                    score += 3;
                }
            }
            let summary_limit = if is_active { 600 } else { 200 };
            Some((
                score,
                idx,
                MeetingContextItem {
                    id,
                    title,
                    created_at,
                    summary: truncate_utf8(summary_raw, summary_limit),
                    decisions,
                    actions,
                    is_active,
                },
            ))
        })
        .collect();

    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    scored
        .into_iter()
        .take(5)
        .map(|(_, _, item)| item)
        .collect()
}

fn format_page_context(ctx: &AiPageContext) -> String {
    let tab_label = match ctx.active_tab.as_str() {
        "dashboard" => "Tổng quan",
        "daily" => "Kế hoạch — Hôm nay",
        "weekly" => "Kế hoạch — Tuần",
        "calendar" => "Kế hoạch — Lịch",
        "notes" => "Ghi chú",
        "meetings" => "Họp & Bóc băng",
        "converter" => "Đổi file",
        _ => "Không rõ",
    };
    let mut parts = vec![format!("- Trang hiện tại: {tab_label}")];
    if let Some(title) = ctx
        .active_note_title
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        let id = ctx.active_note_id.as_deref().unwrap_or("");
        parts.push(format!("- Ghi chú đang mở: \"{title}\" (id={id})"));
    }
    if let Some(title) = ctx
        .active_meeting_title
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        let id = ctx.active_meeting_id.as_deref().unwrap_or("");
        parts.push(format!("- Biên bản họp đang mở: \"{title}\" (id={id})"));
    }
    parts.join("\n")
}

fn format_notes_context(notes: &[NoteContextItem]) -> String {
    if notes.is_empty() {
        return "(Chưa có ghi chú)".to_string();
    }
    notes
        .iter()
        .map(|n| {
            let tag = if n.is_active { " [ĐANG MỞ]" } else { "" };
            let meta = if n.date.is_empty() {
                n.kind.clone()
            } else {
                format!("{}, {}", n.kind, n.date)
            };
            format!(
                "- id={}{tag} | \"{}\" ({meta}): {}",
                n.id, n.title, n.snippet
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn format_meetings_context(meetings: &[MeetingContextItem]) -> String {
    if meetings.is_empty() {
        return "(Chưa có biên bản họp)".to_string();
    }
    meetings
        .iter()
        .map(|m| {
            let tag = if m.is_active { " [ĐANG MỞ]" } else { "" };
            let mut block = format!(
                "- id={}{tag} | \"{}\" ({}): {}",
                m.id, m.title, m.created_at, m.summary
            );
            if !m.decisions.is_empty() {
                block.push_str(&format!("\n  Kết luận: {}", m.decisions.join("; ")));
            }
            if !m.actions.is_empty() {
                block.push_str(&format!("\n  Đầu việc: {}", m.actions.join("; ")));
            }
            block
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn is_valid_iso_date(raw: &str) -> bool {
    raw.len() == 10 && parse_iso_to_unix_days(raw).is_some()
}

fn parse_brain_chat_reply(
    raw_content: &str,
    valid_note_ids: &[String],
    valid_meeting_ids: &[String],
) -> (String, Vec<AiChatActionDto>, Vec<String>) {
    const VALID_TABS: [&str; 7] = [
        "dashboard",
        "daily",
        "weekly",
        "calendar",
        "notes",
        "meetings",
        "converter",
    ];
    const VALID_CATEGORIES: [&str; 5] = ["work", "finance", "health", "family", "personal"];
    const VALID_PRIORITIES: [&str; 4] = ["P1", "P2", "P3", "P4"];

    let cleaned = strip_code_fences(raw_content);
    let Ok(parsed) = serde_json::from_str::<LlmBrainChatJson>(cleaned) else {
        return (raw_content.trim().to_string(), Vec::new(), Vec::new());
    };
    let reply_md = parsed.reply_md.trim().to_string();
    if reply_md.is_empty() {
        return (raw_content.trim().to_string(), Vec::new(), Vec::new());
    }

    let mut actions = Vec::new();
    for a in parsed.actions {
        if actions.len() >= 3 {
            break;
        }
        let kind = a.kind.trim().to_ascii_lowercase();
        let label = a.label.trim().to_string();
        if label.is_empty() {
            continue;
        }
        match kind.as_str() {
            "add_task" => {
                let Some(title) = a
                    .title
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                else {
                    continue;
                };
                let planned_date = a
                    .planned_date
                    .map(|s| s.trim().to_string())
                    .filter(|s| is_valid_iso_date(s));
                let timebox_start_min = a.timebox_start_min.filter(|m| (0..=1410).contains(m));
                let category = a
                    .category
                    .map(|s| s.trim().to_ascii_lowercase())
                    .filter(|s| VALID_CATEGORIES.contains(&s.as_str()));
                let priority = a
                    .priority
                    .map(|s| s.trim().to_ascii_uppercase())
                    .filter(|s| VALID_PRIORITIES.contains(&s.as_str()));
                actions.push(AiChatActionDto {
                    kind,
                    label,
                    title: Some(title),
                    planned_date,
                    timebox_start_min,
                    category,
                    priority,
                    target_id: None,
                    target_tab: None,
                });
            }
            "open_note" => {
                let Some(target_id) = a
                    .target_id
                    .map(|s| s.trim().to_string())
                    .filter(|id| valid_note_ids.iter().any(|v| v == id))
                else {
                    continue;
                };
                actions.push(AiChatActionDto {
                    kind,
                    label,
                    title: a.title,
                    planned_date: None,
                    timebox_start_min: None,
                    category: None,
                    priority: None,
                    target_id: Some(target_id),
                    target_tab: None,
                });
            }
            "open_meeting" => {
                let Some(target_id) = a
                    .target_id
                    .map(|s| s.trim().to_string())
                    .filter(|id| valid_meeting_ids.iter().any(|v| v == id))
                else {
                    continue;
                };
                actions.push(AiChatActionDto {
                    kind,
                    label,
                    title: a.title,
                    planned_date: None,
                    timebox_start_min: None,
                    category: None,
                    priority: None,
                    target_id: Some(target_id),
                    target_tab: None,
                });
            }
            "open_tab" => {
                let Some(target_tab) = a
                    .target_tab
                    .map(|s| s.trim().to_ascii_lowercase())
                    .filter(|t| VALID_TABS.contains(&t.as_str()))
                else {
                    continue;
                };
                actions.push(AiChatActionDto {
                    kind,
                    label,
                    title: None,
                    planned_date: None,
                    timebox_start_min: None,
                    category: None,
                    priority: None,
                    target_id: None,
                    target_tab: Some(target_tab),
                });
            }
            _ => {}
        }
    }

    let follow_ups: Vec<String> = parsed
        .follow_ups
        .into_iter()
        .map(|q| q.trim().to_string())
        .filter(|q| !q.is_empty())
        .take(3)
        .collect();

    (reply_md, actions, follow_ups)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn vn_weekday_label_matches_known_calendar_dates() {
        let jan_1_2027 = parse_iso_to_unix_days("2027-01-01").unwrap();
        assert_eq!(vn_weekday_label(jan_1_2027), "Thứ 6");
        assert_eq!(vn_weekday_label(jan_1_2027 + 1), "Thứ 7");
        assert_eq!(vn_weekday_label(jan_1_2027 + 2), "Chủ nhật");
    }

    #[test]
    fn distribute_milestone_dates_spreads_steps_across_available_days() {
        assert_eq!(
            distribute_milestone_dates("2026-12-31", "2027-01-09", 3),
            vec!["2027-01-02", "2027-01-05", "2027-01-08"]
        );
        assert_eq!(
            distribute_milestone_dates("2026-12-31", "2027-01-02", 3),
            vec!["2026-12-31", "2027-01-01", "2027-01-02"]
        );
        assert_eq!(
            distribute_milestone_dates("2026-12-31", "2026-12-29", 3),
            vec!["2026-12-31", "2026-12-31", "2026-12-31"]
        );
        assert!(distribute_milestone_dates("2026-12-31", "2027-01-10", 0).is_empty());
    }

    // Regression test cho loi serde Option<Option<String>>: null phai thanh Some(None) de xoa planned_date
    #[test]
    fn defer_suggestion_payload_deserializes_explicit_null_as_some_none() {
        let parsed: SuggestionPayload =
            serde_json::from_str(r#"{"quadrant":"someday","planned_date":null}"#).unwrap();
        assert_eq!(parsed.quadrant.as_deref(), Some("someday"));
        assert_eq!(parsed.planned_date, Some(None));

        let omitted: SuggestionPayload =
            serde_json::from_str(r#"{"priority":"P1","quadrant":"do_now"}"#).unwrap();
        assert_eq!(omitted.planned_date, None);
    }

    #[test]
    fn strip_code_fences_extracts_clean_json() {
        let fenced = "```json\n{\"score_0_100\":90}\n```";
        assert_eq!(strip_code_fences(fenced), r#"{"score_0_100":90}"#);
    }

    #[test]
    fn format_timestamp_secs_handles_minutes_and_hours() {
        assert_eq!(format_timestamp_secs(0), "00:00");
        assert_eq!(format_timestamp_secs(252), "04:12");
        assert_eq!(format_timestamp_secs(3665), "1:01:05");
    }

    fn sample_task(
        id: &str,
        category: &str,
        status: &str,
        start: Option<i32>,
        est: i32,
    ) -> WorkItemDto {
        WorkItemDto {
            id: id.to_string(),
            milestone_id: None,
            title: format!("Task {id}"),
            description_md: String::new(),
            status: status.to_string(),
            category: category.to_string(),
            classified_by: "manual".to_string(),
            priority: "P2".to_string(),
            quadrant: "schedule".to_string(),
            is_mit: false,
            estimate_minutes: Some(est),
            planned_date: Some("2027-01-02".to_string()),
            timebox_start_min: start,
            waiting_for_person: None,
            waiting_since_utc: None,
            waiting_days: None,
            tags: Vec::new(),
            manual_override_mask: 0,
            locked_fields: Vec::new(),
            created_at_utc: 0,
            updated_at_utc: 0,
        }
    }

    #[test]
    fn compute_free_timebox_slots_handles_empty_busy_and_overlaps() {
        assert_eq!(
            compute_free_timebox_slots(&[], 480, 1320),
            vec![(480, 1320)]
        );
        let tasks = vec![
            sample_task("1", "work", "todo", Some(540), 90), // 09:00-10:30
            sample_task("2", "work", "todo", Some(600), 90), // 10:00-11:30 (overlap)
            sample_task("3", "health", "done", Some(720), 60), // da xong -> bo qua
            sample_task("4", "personal", "todo", Some(1260), 60), // 21:00-22:00
        ];
        assert_eq!(
            compute_free_timebox_slots(&tasks, 480, 1320),
            vec![(480, 540), (690, 1260)]
        );
    }

    #[test]
    fn summarize_five_areas_counts_all_categories_and_highlights_gap() {
        let tasks = vec![
            sample_task("1", "work", "done", None, 30),
            sample_task("2", "work", "todo", None, 30),
            sample_task("3", "health", "todo", None, 30),
            sample_task("4", "family", "archived", None, 30),
        ];
        let summary = summarize_five_areas(&tasks);
        assert!(summary.contains("Công việc: 1/2"));
        assert!(summary.contains("Sức khỏe: 0/1"));
        assert!(summary.contains("Tài chính"));
        assert!(summary.contains("Gia đình"));
        assert!(summary.contains("Cá nhân"));
    }

    #[test]
    fn extract_relevant_notes_and_meetings_prioritize_active_and_keywords() {
        let extras = r#"{"notes":[
            {"id":"n-1","title":"Nhật ký","kind":"daily","date":"2027-01-02","body":"Hôm nay chạy bộ"},
            {"id":"n-2","title":"Đồ án tốt nghiệp","kind":"note","date":"2027-01-01","body":"Báo cáo chương 2 tiếng Việt rất dài"}
        ]}"#;
        let notes = extract_relevant_notes(Some(extras), "đồ án chương", Some("n-1"));
        assert_eq!(notes[0].id, "n-1");
        assert!(notes[0].is_active);
        assert_eq!(notes[1].id, "n-2");

        let meetings = r#"[
            {"id":"m-1","title":"Họp nội bộ","created_at_iso":"2027-01-01","note_summary":"Chốt lịch tuần","key_decisions":["Duyệt kế hoạch"],"action_items":[{"title":"Gửi email","owner":"Nam","due_date":"2027-01-03"}]},
            {"id":"m-2","title":"Họp đồ án","created_at_iso":"2027-01-02","note_summary":"Sửa slide báo cáo","key_decisions":[],"action_items":[]}
        ]"#;
        let mtgs = extract_relevant_meetings(Some(meetings), "báo cáo slide", Some("m-1"));
        assert_eq!(mtgs[0].id, "m-1");
        assert_eq!(mtgs[1].id, "m-2");
        assert_eq!(truncate_utf8("Xin chào tiếng Việt", 8), "Xin chào...");
    }

    #[test]
    fn parse_brain_chat_reply_validates_ids_and_falls_back_to_markdown() {
        let json = r#"```json
        {
          "reply_md": "Bạn có **60p** trống.",
          "actions": [
            {"kind":"add_task","label":"Thêm 14:00","title":"Đọc tài liệu","planned_date":"2027-01-02","timebox_start_min":840,"category":"work","priority":"P2"},
            {"kind":"open_note","label":"Mở note thật","target_id":"n-1"},
            {"kind":"open_note","label":"ID giả","target_id":"n-fake"}
          ],
          "follow_ups": ["Gợi ý 1?", "Gợi ý 2?"]
        }
        ```"#;
        let (reply, actions, follow_ups) =
            parse_brain_chat_reply(json, &["n-1".to_string()], &["m-1".to_string()]);
        assert_eq!(reply, "Bạn có **60p** trống.");
        assert_eq!(actions.len(), 2);
        assert_eq!(actions[0].kind, "add_task");
        assert_eq!(actions[1].target_id.as_deref(), Some("n-1"));
        assert_eq!(follow_ups.len(), 2);

        let (plain_reply, plain_actions, plain_follow_ups) =
            parse_brain_chat_reply("Đây là **Markdown thuần**.", &[], &[]);
        assert_eq!(plain_reply, "Đây là **Markdown thuần**.");
        assert!(plain_actions.is_empty());
        assert!(plain_follow_ups.is_empty());
    }
}

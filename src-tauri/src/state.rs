use std::path::Path;
use std::sync::Arc;

use planflow_ai_review_application::{AiCompletionProvider, AiReviewModuleApi, AiReviewService};
use planflow_ai_review_infrastructure::{
    AiReviewUuidGenerator, MultiProviderAiClient, SqliteAiReviewRepository,
};
use planflow_building_blocks_domain::{Clock, DomainResult, SystemClock};
use planflow_building_blocks_sqlite::SharedSqliteDb;
use planflow_milestones_application::{MilestonesModuleApi, MilestonesService};
use planflow_milestones_infrastructure::{MilestoneUuidGenerator, SqliteMilestoneRepository};
use planflow_settings_backup_application::{SettingsModuleApi, SettingsService};
use planflow_settings_backup_domain::SecretStore;
use planflow_settings_backup_infrastructure::{
    InMemorySecretStore, SqliteSettingsRepository, WindowsKeyringSecretStore,
};
use planflow_tasks_application::{TasksModuleApi, TasksService};
use planflow_tasks_infrastructure::{SqliteTaskRepository, UuidV4Generator};

// Trang thai ung dung giu cac Public ModuleApi (khong chua logic nghiep vu)
pub struct AppState {
    pub tasks: Arc<dyn TasksModuleApi>,
    pub milestones: Arc<dyn MilestonesModuleApi>,
    pub ai_review: Arc<dyn AiReviewModuleApi>,
    pub settings: Arc<dyn SettingsModuleApi>,
}

impl std::fmt::Debug for AppState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AppState").finish_non_exhaustive()
    }
}

impl AppState {
    pub fn open_file(path: impl AsRef<Path>) -> DomainResult<Self> {
        let db = SharedSqliteDb::open_file(path)?;
        Ok(Self::build(
            db,
            Arc::new(WindowsKeyringSecretStore),
            Arc::new(MultiProviderAiClient),
        ))
    }

    // Dung trong unit test (kho key trong RAM, khong dung vao Windows Credential Manager cua may)
    #[allow(dead_code)]
    pub fn from_db(db: SharedSqliteDb) -> Self {
        Self::build(
            db,
            Arc::new(InMemorySecretStore::default()),
            Arc::new(MultiProviderAiClient),
        )
    }

    pub fn build(
        db: SharedSqliteDb,
        secrets: Arc<dyn SecretStore>,
        ai_provider: Arc<dyn AiCompletionProvider>,
    ) -> Self {
        let clock: Arc<dyn Clock> = Arc::new(SystemClock);

        let tasks: Arc<dyn TasksModuleApi> = Arc::new(TasksService::new(
            Arc::new(SqliteTaskRepository::new(db.clone())),
            Arc::clone(&clock),
            Arc::new(UuidV4Generator),
        ));

        let milestones: Arc<dyn MilestonesModuleApi> = Arc::new(MilestonesService::new(
            Arc::new(SqliteMilestoneRepository::new(db.clone())),
            Arc::clone(&clock),
            Arc::new(MilestoneUuidGenerator),
        ));

        let settings: Arc<dyn SettingsModuleApi> = Arc::new(SettingsService::new(
            Arc::new(SqliteSettingsRepository::new(db.clone())),
            secrets,
            Arc::clone(&clock),
        ));

        let ai_review: Arc<dyn AiReviewModuleApi> = Arc::new(AiReviewService::new(
            Arc::new(SqliteAiReviewRepository::new(db)),
            Arc::clone(&tasks),
            Arc::clone(&milestones),
            Arc::clone(&settings),
            ai_provider,
            clock,
            Arc::new(AiReviewUuidGenerator),
        ));

        Self {
            tasks,
            milestones,
            ai_review,
            settings,
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use std::sync::Mutex;

    use super::*;
    use planflow_ai_review_application::{
        AiCompletionRequest, AiCompletionResponse, CreateLearningExampleRequest,
    };
    use planflow_settings_backup_application::UpdateAiConfigRequest;
    use planflow_tasks_application::QuickCaptureRequest;

    #[derive(Debug)]
    struct FakeAiProvider {
        response_content: String,
        prompt_tokens: i64,
        completion_tokens: i64,
        captured_system_prompts: Mutex<Vec<String>>,
    }

    impl FakeAiProvider {
        fn new(content: &str, prompt_tokens: i64, completion_tokens: i64) -> Self {
            Self {
                response_content: content.to_string(),
                prompt_tokens,
                completion_tokens,
                captured_system_prompts: Mutex::new(Vec::new()),
            }
        }
    }

    impl AiCompletionProvider for FakeAiProvider {
        fn complete(&self, request: &AiCompletionRequest) -> DomainResult<AiCompletionResponse> {
            self.captured_system_prompts
                .lock()
                .unwrap()
                .push(request.system_prompt.clone());
            Ok(AiCompletionResponse {
                content: self.response_content.clone(),
                prompt_tokens: self.prompt_tokens,
                completion_tokens: self.completion_tokens,
                latency_ms: 42,
            })
        }
    }

    // Traceability: ADR-0003, TC-013, TC-020
    #[test]
    fn llm_injects_persona_rules_and_learning_and_respects_token_guard() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let fake = Arc::new(FakeAiProvider::new(
            r#"{"score_0_100":92,"summary_md":"Kế hoạch sáng rất rõ ràng.","suggestions":[]}"#,
            800,
            400,
        ));
        let state = AppState::build(db, Arc::new(InMemorySecretStore::default()), fake.clone());

        state
            .settings
            .set_ai_api_key("gemini", "AIza-fake-key-for-test")
            .unwrap();
        let cfg = state
            .settings
            .update_ai_config(UpdateAiConfigRequest {
                provider: Some("gemini".to_string()),
                model: Some("gemini-2.5-flash".to_string()),
                daily_token_limit: Some(1_000),
                user_profile_md: Some("Quản lý dự án, giờ vàng 08:30-11:30".to_string()),
                custom_rules: Some(vec!["Việc có tên anh Minh luôn P1".to_string()]),
                ..UpdateAiConfigRequest::default()
            })
            .unwrap();
        assert!(cfg.has_api_key);

        state
            .ai_review
            .add_learning_example(CreateLearningExampleRequest {
                kind: "classification".to_string(),
                input_text: "Gửi báo cáo cho anh Minh".to_string(),
                ai_output: "Cá nhân / P2".to_string(),
                user_output: "Công việc / P1".to_string(),
            })
            .unwrap();

        state
            .tasks
            .quick_capture(QuickCaptureRequest {
                raw_input: "Gửi báo cáo tháng cho anh Minh ~60m".to_string(),
                planned_date: Some("2026-12-31".to_string()),
                default_quadrant: None,
                auto_classify: Some(true),
            })
            .unwrap();

        // Luot 1: dung LLM that (chua vuot han muc 1000 token -> sau luot nay dung 1200 token)
        let rev1 = state.ai_review.run_daily_review("2026-12-31").unwrap();
        assert_eq!(rev1.provider, "gemini:gemini-2.5-flash");
        assert_eq!(rev1.score_0_100, 92);

        let sys_prompts = fake.captured_system_prompts.lock().unwrap();
        assert_eq!(sys_prompts.len(), 1);
        assert!(sys_prompts[0].contains("Quản lý dự án, giờ vàng 08:30-11:30"));
        assert!(sys_prompts[0].contains("Việc có tên anh Minh luôn P1"));
        assert!(sys_prompts[0].contains("Gửi báo cáo cho anh Minh"));
        drop(sys_prompts);

        let usage = state.ai_review.get_token_usage_today().unwrap();
        assert_eq!(usage.total_tokens_today, 1_200);

        // Luot 2: da vuot Token Guard (1200 >= 1000) -> tu dong fallback ve Heuristic, khong goi LLM
        let rev2 = state.ai_review.run_daily_review("2026-12-31").unwrap();
        assert_eq!(rev2.provider, "heuristic");
        assert_eq!(fake.captured_system_prompts.lock().unwrap().len(), 1);
    }

    #[test]
    fn malformed_llm_json_falls_back_gracefully_to_heuristic() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let broken = Arc::new(FakeAiProvider::new("khong phai json hop le", 100, 50));
        let state = AppState::build(db, Arc::new(InMemorySecretStore::default()), broken);
        state
            .settings
            .update_ai_config(UpdateAiConfigRequest {
                provider: Some("ollama".to_string()),
                model: Some("qwen2.5:7b".to_string()),
                ..UpdateAiConfigRequest::default()
            })
            .unwrap();

        let rev = state.ai_review.run_daily_review("2026-12-31").unwrap();
        assert_eq!(rev.provider, "heuristic");
    }
}

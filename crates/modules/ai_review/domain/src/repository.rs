use planflow_building_blocks_domain::DomainResult;

use crate::{AiReviewRecord, AiSuggestionRecord};

#[derive(Debug, Clone, PartialEq)]
pub struct AiTokenUsageRecord {
    pub id: String,
    pub provider: String,
    pub model: String,
    pub operation: String,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub estimated_usd: f64,
    pub created_at_utc: i64,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct AiTokenUsageSummary {
    pub total_tokens_today: i64,
    pub prompt_tokens_today: i64,
    pub completion_tokens_today: i64,
    pub estimated_usd_today: f64,
    pub calls_today: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiLearningExampleRecord {
    pub id: String,
    pub kind: String,
    pub input_text: String,
    pub ai_output: String,
    pub user_output: String,
    pub created_at_utc: i64,
}

pub trait AiReviewRepository: Send + Sync {
    fn save_review(&self, review: &AiReviewRecord) -> DomainResult<()>;
    fn find_latest_for_day(&self, date: &str) -> DomainResult<Option<AiReviewRecord>>;
    fn find_suggestion_by_id(&self, id: &str) -> DomainResult<Option<AiSuggestionRecord>>;
    fn mark_suggestion_applied(&self, id: &str, applied_at_utc: i64) -> DomainResult<()>;

    fn record_token_usage(&self, usage: &AiTokenUsageRecord) -> DomainResult<()>;
    fn summarize_token_usage_since(&self, since_utc_ms: i64) -> DomainResult<AiTokenUsageSummary>;

    fn save_learning_example(&self, example: &AiLearningExampleRecord) -> DomainResult<()>;
    fn list_learning_examples(&self, limit: usize) -> DomainResult<Vec<AiLearningExampleRecord>>;
    fn delete_learning_example(&self, id: &str) -> DomainResult<()>;
}

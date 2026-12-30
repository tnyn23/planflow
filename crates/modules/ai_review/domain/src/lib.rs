// Lop Domain module AiReview: RustHeuristicEngine offline (TN3 Strict Mentor + BR-002)
pub mod heuristic;
pub mod repository;

pub use heuristic::{
    evaluate_day, AiReviewRecord, AiSuggestionRecord, DailyEvalInput, MilestoneEvalSnapshot,
    TaskEvalSnapshot,
};
pub use repository::{
    AiLearningExampleRecord, AiReviewRepository, AiTokenUsageRecord, AiTokenUsageSummary,
};

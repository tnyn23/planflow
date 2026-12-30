// Lop Infrastructure module AiReview: SQLite cho reviews/token_usage/learning_examples + MultiProviderAiClient
pub mod provider;

use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use planflow_ai_review_application::AiReviewIdGenerator;
use planflow_ai_review_domain::{
    AiLearningExampleRecord, AiReviewRecord, AiReviewRepository, AiSuggestionRecord,
    AiTokenUsageRecord, AiTokenUsageSummary,
};
use planflow_building_blocks_domain::{DomainError, DomainResult};
use planflow_building_blocks_sqlite::SharedSqliteDb;

pub use provider::MultiProviderAiClient;

#[derive(Debug, Default, Clone, Copy)]
pub struct AiReviewUuidGenerator;

impl AiReviewIdGenerator for AiReviewUuidGenerator {
    fn next_id(&self) -> String {
        Uuid::new_v4().to_string()
    }
}

#[derive(Debug, Clone)]
pub struct SqliteAiReviewRepository {
    db: SharedSqliteDb,
}

impl SqliteAiReviewRepository {
    pub fn new(db: SharedSqliteDb) -> Self {
        Self { db }
    }
}

impl AiReviewRepository for SqliteAiReviewRepository {
    fn save_review(&self, review: &AiReviewRecord) -> DomainResult<()> {
        let mut conn = self.db.lock()?;
        let tx = conn.transaction().map_err(|err| {
            DomainError::unexpected("DB_AI_REVIEW_TX", format!("Begin review tx: {err}"))
        })?;
        tx.execute(
            "INSERT INTO ai_reviews (id, scope_kind, scope_key, provider, score_0_100, summary_md, created_at_utc)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                review.id,
                review.scope_kind,
                review.scope_key,
                review.provider,
                review.score_0_100,
                review.summary_md,
                review.created_at_utc,
            ],
        )
        .map_err(|err| DomainError::unexpected("DB_AI_REVIEW_SAVE", format!("Save review: {err}")))?;

        for s in &review.suggestions {
            tx.execute(
                "INSERT INTO ai_suggestions (
                    id, review_id, target_work_item_id, action_kind, title, reason,
                    payload_json, respects_manual_lock, blocked_by_manual_lock, applied_at_utc
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    s.id,
                    s.review_id,
                    s.target_work_item_id,
                    s.action_kind,
                    s.title,
                    s.reason,
                    s.payload_json,
                    i64::from(s.respects_manual_lock),
                    i64::from(s.blocked_by_manual_lock),
                    s.applied_at_utc,
                ],
            )
            .map_err(|err| {
                DomainError::unexpected("DB_AI_SUGGESTION_SAVE", format!("Save suggestion: {err}"))
            })?;
        }

        tx.commit().map_err(|err| {
            DomainError::unexpected("DB_AI_REVIEW_COMMIT", format!("Commit review: {err}"))
        })?;
        Ok(())
    }

    fn find_latest_for_day(&self, date: &str) -> DomainResult<Option<AiReviewRecord>> {
        let conn = self.db.lock()?;
        let row = conn
            .query_row(
                "SELECT id, scope_kind, scope_key, provider, score_0_100, summary_md, created_at_utc
                 FROM ai_reviews
                 WHERE scope_kind = 'day' AND scope_key = ?1
                 ORDER BY created_at_utc DESC
                 LIMIT 1",
                [date],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, String>(3)?,
                        r.get::<_, i32>(4)?,
                        r.get::<_, String>(5)?,
                        r.get::<_, i64>(6)?,
                    ))
                },
            )
            .optional()
            .map_err(|err| {
                DomainError::unexpected("DB_AI_REVIEW_FIND", format!("Find latest review: {err}"))
            })?;

        let Some((id, scope_kind, scope_key, provider, score, summary_md, created_at_utc)) = row
        else {
            return Ok(None);
        };

        let mut stmt = conn
            .prepare(
                "SELECT id, review_id, target_work_item_id, action_kind, title, reason,
                        payload_json, respects_manual_lock, blocked_by_manual_lock, applied_at_utc
                 FROM ai_suggestions
                 WHERE review_id = ?1
                 ORDER BY rowid ASC",
            )
            .map_err(|err| {
                DomainError::unexpected("DB_AI_SUG_PREP", format!("Prepare suggestions: {err}"))
            })?;

        let rows = stmt
            .query_map([&id], |r| {
                Ok(AiSuggestionRecord {
                    id: r.get(0)?,
                    review_id: r.get(1)?,
                    target_work_item_id: r.get(2)?,
                    action_kind: r.get(3)?,
                    title: r.get(4)?,
                    reason: r.get(5)?,
                    payload_json: r.get(6)?,
                    respects_manual_lock: r.get::<_, i64>(7)? != 0,
                    blocked_by_manual_lock: r.get::<_, i64>(8)? != 0,
                    applied_at_utc: r.get(9)?,
                })
            })
            .map_err(|err| {
                DomainError::unexpected("DB_AI_SUG_QUERY", format!("Query suggestions: {err}"))
            })?;

        let mut suggestions = Vec::new();
        for item in rows {
            suggestions.push(item.map_err(|err| {
                DomainError::unexpected("DB_AI_SUG_ROW", format!("Read suggestion row: {err}"))
            })?);
        }

        Ok(Some(AiReviewRecord {
            id,
            scope_kind,
            scope_key,
            provider,
            score_0_100: score,
            summary_md,
            created_at_utc,
            suggestions,
        }))
    }

    fn find_suggestion_by_id(&self, id: &str) -> DomainResult<Option<AiSuggestionRecord>> {
        let conn = self.db.lock()?;
        conn.query_row(
            "SELECT id, review_id, target_work_item_id, action_kind, title, reason,
                    payload_json, respects_manual_lock, blocked_by_manual_lock, applied_at_utc
             FROM ai_suggestions WHERE id = ?1",
            [id],
            |r| {
                Ok(AiSuggestionRecord {
                    id: r.get(0)?,
                    review_id: r.get(1)?,
                    target_work_item_id: r.get(2)?,
                    action_kind: r.get(3)?,
                    title: r.get(4)?,
                    reason: r.get(5)?,
                    payload_json: r.get(6)?,
                    respects_manual_lock: r.get::<_, i64>(7)? != 0,
                    blocked_by_manual_lock: r.get::<_, i64>(8)? != 0,
                    applied_at_utc: r.get(9)?,
                })
            },
        )
        .optional()
        .map_err(|err| DomainError::unexpected("DB_AI_SUG_FIND", format!("Find suggestion: {err}")))
    }

    fn mark_suggestion_applied(&self, id: &str, applied_at_utc: i64) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "UPDATE ai_suggestions SET applied_at_utc = ?1 WHERE id = ?2",
            params![applied_at_utc, id],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_AI_SUG_MARK", format!("Mark suggestion applied: {err}"))
        })?;
        Ok(())
    }

    fn record_token_usage(&self, usage: &AiTokenUsageRecord) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "INSERT INTO ai_token_usage (
                id, provider, model, operation, prompt_tokens, completion_tokens, estimated_usd, created_at_utc
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                usage.id,
                usage.provider,
                usage.model,
                usage.operation,
                usage.prompt_tokens,
                usage.completion_tokens,
                usage.estimated_usd,
                usage.created_at_utc,
            ],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_AI_TOKEN_SAVE", format!("Save token usage: {err}"))
        })?;
        Ok(())
    }

    fn summarize_token_usage_since(&self, since_utc_ms: i64) -> DomainResult<AiTokenUsageSummary> {
        let conn = self.db.lock()?;
        conn.query_row(
            "SELECT
                COALESCE(SUM(prompt_tokens), 0),
                COALESCE(SUM(completion_tokens), 0),
                COALESCE(SUM(estimated_usd), 0.0),
                COUNT(*)
             FROM ai_token_usage
             WHERE created_at_utc >= ?1",
            [since_utc_ms],
            |r| {
                let prompt: i64 = r.get(0)?;
                let completion: i64 = r.get(1)?;
                Ok(AiTokenUsageSummary {
                    total_tokens_today: prompt + completion,
                    prompt_tokens_today: prompt,
                    completion_tokens_today: completion,
                    estimated_usd_today: r.get(2)?,
                    calls_today: r.get(3)?,
                })
            },
        )
        .map_err(|err| {
            DomainError::unexpected("DB_AI_TOKEN_SUM", format!("Summarize token usage: {err}"))
        })
    }

    fn save_learning_example(&self, example: &AiLearningExampleRecord) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "INSERT INTO ai_learning_examples (
                id, kind, input_text, ai_output, user_output, created_at_utc
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                example.id,
                example.kind,
                example.input_text,
                example.ai_output,
                example.user_output,
                example.created_at_utc,
            ],
        )
        .map_err(|err| {
            DomainError::unexpected(
                "DB_AI_LEARNING_SAVE",
                format!("Save learning example: {err}"),
            )
        })?;
        Ok(())
    }

    fn list_learning_examples(&self, limit: usize) -> DomainResult<Vec<AiLearningExampleRecord>> {
        let conn = self.db.lock()?;
        let cap = i64::try_from(limit).unwrap_or(50);
        let mut stmt = conn
            .prepare(
                "SELECT id, kind, input_text, ai_output, user_output, created_at_utc
                 FROM ai_learning_examples
                 ORDER BY created_at_utc DESC
                 LIMIT ?1",
            )
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_AI_LEARNING_PREP",
                    format!("Prepare learning query: {err}"),
                )
            })?;

        let rows = stmt
            .query_map([cap], |r| {
                Ok(AiLearningExampleRecord {
                    id: r.get(0)?,
                    kind: r.get(1)?,
                    input_text: r.get(2)?,
                    ai_output: r.get(3)?,
                    user_output: r.get(4)?,
                    created_at_utc: r.get(5)?,
                })
            })
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_AI_LEARNING_QUERY",
                    format!("Query learning examples: {err}"),
                )
            })?;

        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|err| {
                DomainError::unexpected(
                    "DB_AI_LEARNING_ROW",
                    format!("Read learning example row: {err}"),
                )
            })?);
        }
        Ok(out)
    }

    fn delete_learning_example(&self, id: &str) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute("DELETE FROM ai_learning_examples WHERE id = ?1", [id])
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_AI_LEARNING_DELETE",
                    format!("Delete learning example: {err}"),
                )
            })?;
        Ok(())
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn sqlite_persists_token_usage_and_learning_examples() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let repo = SqliteAiReviewRepository::new(db);

        repo.record_token_usage(&AiTokenUsageRecord {
            id: "u-1".to_string(),
            provider: "gemini".to_string(),
            model: "gemini-2.5-flash".to_string(),
            operation: "chat".to_string(),
            prompt_tokens: 300,
            completion_tokens: 150,
            estimated_usd: 0.0001,
            created_at_utc: 10_000,
        })
        .unwrap();

        let sum = repo.summarize_token_usage_since(5_000).unwrap();
        assert_eq!(sum.total_tokens_today, 450);
        assert_eq!(sum.calls_today, 1);

        repo.save_learning_example(&AiLearningExampleRecord {
            id: "l-1".to_string(),
            kind: "classification".to_string(),
            input_text: "Gửi báo cáo anh Minh".to_string(),
            ai_output: "personal / P2".to_string(),
            user_output: "work / P1".to_string(),
            created_at_utc: 20_000,
        })
        .unwrap();

        let list = repo.list_learning_examples(10).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].user_output, "work / P1");

        repo.delete_learning_example("l-1").unwrap();
        assert!(repo.list_learning_examples(10).unwrap().is_empty());
    }
}

use rusqlite::{params, OptionalExtension, Row};

use planflow_building_blocks_domain::{DomainError, DomainResult};
use planflow_building_blocks_sqlite::SharedSqliteDb;
use planflow_tasks_domain::{
    ManualOverrideMask, Priority, Quadrant, TaskCategory, TaskRepository, WorkItem,
    WorkItemSnapshot, WorkStatus,
};

const SELECT_COLUMNS: &str = "id, milestone_id, title, description_md, status, category,
    classified_by, priority, quadrant, is_mit, estimate_minutes, planned_date,
    timebox_start_min, waiting_for_person, waiting_since_utc, tags_json,
    manual_override_mask, created_at_utc, updated_at_utc, deleted_at_utc";

#[derive(Debug, Clone)]
pub struct SqliteTaskRepository {
    db: SharedSqliteDb,
}

impl SqliteTaskRepository {
    pub fn new(db: SharedSqliteDb) -> Self {
        Self { db }
    }

    fn map_row(row: &Row<'_>) -> rusqlite::Result<RawRow> {
        Ok(RawRow {
            id: row.get(0)?,
            milestone_id: row.get(1)?,
            title: row.get(2)?,
            description_md: row.get(3)?,
            status: row.get(4)?,
            category: row.get(5)?,
            classified_by: row.get(6)?,
            priority: row.get(7)?,
            quadrant: row.get(8)?,
            is_mit: row.get::<_, i64>(9)? != 0,
            estimate_minutes: row.get(10)?,
            planned_date: row.get(11)?,
            timebox_start_min: row.get(12)?,
            waiting_for_person: row.get(13)?,
            waiting_since_utc: row.get(14)?,
            tags_json: row.get(15)?,
            manual_override_mask: row.get(16)?,
            created_at_utc: row.get(17)?,
            updated_at_utc: row.get(18)?,
            deleted_at_utc: row.get(19)?,
        })
    }

    fn to_entity(raw: RawRow) -> DomainResult<WorkItem> {
        let tags: Vec<String> = serde_json::from_str(&raw.tags_json).unwrap_or_default();
        let mask_u32 = u32::try_from(raw.manual_override_mask.max(0)).unwrap_or(0);
        Ok(WorkItem::rehydrate(WorkItemSnapshot {
            id: raw.id,
            milestone_id: raw.milestone_id,
            title: raw.title,
            description_md: raw.description_md,
            status: WorkStatus::parse(&raw.status)?,
            category: TaskCategory::parse(&raw.category).unwrap_or(TaskCategory::Work),
            classified_by: raw.classified_by,
            priority: Priority::parse(&raw.priority)?,
            quadrant: Quadrant::parse(&raw.quadrant)?,
            is_mit: raw.is_mit,
            estimate_minutes: raw.estimate_minutes,
            planned_date: raw.planned_date,
            timebox_start_min: raw.timebox_start_min,
            waiting_for_person: raw.waiting_for_person,
            waiting_since_utc: raw.waiting_since_utc,
            tags,
            manual_override_mask: ManualOverrideMask::from_bits(mask_u32),
            created_at_utc: raw.created_at_utc,
            updated_at_utc: raw.updated_at_utc,
            deleted_at_utc: raw.deleted_at_utc,
        }))
    }
}

struct RawRow {
    id: String,
    milestone_id: Option<String>,
    title: String,
    description_md: String,
    status: String,
    category: String,
    classified_by: String,
    priority: String,
    quadrant: String,
    is_mit: bool,
    estimate_minutes: Option<i32>,
    planned_date: Option<String>,
    timebox_start_min: Option<i32>,
    waiting_for_person: Option<String>,
    waiting_since_utc: Option<i64>,
    tags_json: String,
    manual_override_mask: i64,
    created_at_utc: i64,
    updated_at_utc: i64,
    deleted_at_utc: Option<i64>,
}

impl TaskRepository for SqliteTaskRepository {
    fn save(&self, item: &WorkItem) -> DomainResult<()> {
        let conn = self.db.lock()?;
        let tags_json = serde_json::to_string(item.tags()).map_err(|err| {
            DomainError::unexpected("DB_TAGS_SERIALIZE_FAILED", format!("Serialize tags: {err}"))
        })?;
        conn.execute(
            "INSERT INTO work_items (
                id, milestone_id, title, description_md, status, category, classified_by,
                priority, quadrant, is_mit, estimate_minutes, planned_date, timebox_start_min,
                waiting_for_person, waiting_since_utc, tags_json, manual_override_mask,
                created_at_utc, updated_at_utc, deleted_at_utc
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)
             ON CONFLICT(id) DO UPDATE SET
                milestone_id = excluded.milestone_id,
                title = excluded.title,
                description_md = excluded.description_md,
                status = excluded.status,
                category = excluded.category,
                classified_by = excluded.classified_by,
                priority = excluded.priority,
                quadrant = excluded.quadrant,
                is_mit = excluded.is_mit,
                estimate_minutes = excluded.estimate_minutes,
                planned_date = excluded.planned_date,
                timebox_start_min = excluded.timebox_start_min,
                waiting_for_person = excluded.waiting_for_person,
                waiting_since_utc = excluded.waiting_since_utc,
                tags_json = excluded.tags_json,
                manual_override_mask = excluded.manual_override_mask,
                updated_at_utc = excluded.updated_at_utc,
                deleted_at_utc = excluded.deleted_at_utc",
            params![
                item.id(),
                item.milestone_id(),
                item.title(),
                item.description_md(),
                item.status().as_str(),
                item.category().as_str(),
                item.classified_by(),
                item.priority().as_str(),
                item.quadrant().as_str(),
                i64::from(item.is_mit()),
                item.estimate_minutes(),
                item.planned_date(),
                item.timebox_start_min(),
                item.waiting_for_person(),
                item.waiting_since_utc(),
                tags_json,
                i64::from(item.manual_override_mask().bits()),
                item.created_at_utc(),
                item.updated_at_utc(),
                item.deleted_at_utc(),
            ],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_SAVE_TASK_FAILED", format!("Failed to save work item: {err}"))
        })?;
        Ok(())
    }

    fn find_by_id(&self, id: &str) -> DomainResult<Option<WorkItem>> {
        let conn = self.db.lock()?;
        let sql = format!(
            "SELECT {SELECT_COLUMNS} FROM work_items WHERE id = ?1 AND deleted_at_utc IS NULL"
        );
        let raw = conn
            .query_row(&sql, [id], Self::map_row)
            .optional()
            .map_err(|err| {
                DomainError::unexpected("DB_FIND_TASK_FAILED", format!("Find work item: {err}"))
            })?;
        raw.map(Self::to_entity).transpose()
    }

    fn find_by_id_including_deleted(&self, id: &str) -> DomainResult<Option<WorkItem>> {
        let conn = self.db.lock()?;
        let sql = format!("SELECT {SELECT_COLUMNS} FROM work_items WHERE id = ?1");
        let raw = conn
            .query_row(&sql, [id], Self::map_row)
            .optional()
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_FIND_TASK_ANY_FAILED",
                    format!("Find work item including deleted: {err}"),
                )
            })?;
        raw.map(Self::to_entity).transpose()
    }

    fn list_by_planned_date(&self, date: &str) -> DomainResult<Vec<WorkItem>> {
        let conn = self.db.lock()?;
        let sql = format!(
            "SELECT {SELECT_COLUMNS} FROM work_items
             WHERE planned_date = ?1 AND deleted_at_utc IS NULL
             ORDER BY is_mit DESC,
                      CASE priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END ASC,
                      created_at_utc ASC"
        );
        let mut stmt = conn.prepare(&sql).map_err(|err| {
            DomainError::unexpected("DB_LIST_DAY_PREPARE", format!("Prepare day query: {err}"))
        })?;
        let rows = stmt.query_map([date], Self::map_row).map_err(|err| {
            DomainError::unexpected("DB_LIST_DAY_QUERY", format!("Run day query: {err}"))
        })?;

        let mut items = Vec::new();
        for row in rows {
            let raw = row.map_err(|err| {
                DomainError::unexpected("DB_LIST_DAY_ROW", format!("Read day row: {err}"))
            })?;
            items.push(Self::to_entity(raw)?);
        }
        Ok(items)
    }

    fn list_active_all(&self) -> DomainResult<Vec<WorkItem>> {
        let conn = self.db.lock()?;
        let sql = format!(
            "SELECT {SELECT_COLUMNS} FROM work_items
             WHERE deleted_at_utc IS NULL
             ORDER BY is_mit DESC,
                      CASE priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END ASC,
                      created_at_utc ASC"
        );
        let mut stmt = conn.prepare(&sql).map_err(|err| {
            DomainError::unexpected("DB_LIST_ALL_PREPARE", format!("Prepare week query: {err}"))
        })?;
        let rows = stmt.query_map([], Self::map_row).map_err(|err| {
            DomainError::unexpected("DB_LIST_ALL_QUERY", format!("Run week query: {err}"))
        })?;

        let mut items = Vec::new();
        for row in rows {
            let raw = row.map_err(|err| {
                DomainError::unexpected("DB_LIST_ALL_ROW", format!("Read week row: {err}"))
            })?;
            items.push(Self::to_entity(raw)?);
        }
        Ok(items)
    }

    fn list_unfinished_before_date(&self, date: &str) -> DomainResult<Vec<WorkItem>> {
        let conn = self.db.lock()?;
        let sql = format!(
            "SELECT {SELECT_COLUMNS} FROM work_items
             WHERE deleted_at_utc IS NULL
               AND planned_date IS NOT NULL
               AND planned_date < ?1
               AND status NOT IN ('done', 'archived')
             ORDER BY planned_date ASC"
        );
        let mut stmt = conn.prepare(&sql).map_err(|err| {
            DomainError::unexpected(
                "DB_ROLLOVER_PREPARE",
                format!("Prepare rollover query: {err}"),
            )
        })?;
        let rows = stmt.query_map([date], Self::map_row).map_err(|err| {
            DomainError::unexpected("DB_ROLLOVER_QUERY", format!("Run rollover query: {err}"))
        })?;

        let mut items = Vec::new();
        for row in rows {
            let raw = row.map_err(|err| {
                DomainError::unexpected("DB_ROLLOVER_ROW", format!("Read rollover row: {err}"))
            })?;
            items.push(Self::to_entity(raw)?);
        }
        Ok(items)
    }

    fn count_mit_for_date(&self, date: &str, exclude_id: Option<&str>) -> DomainResult<usize> {
        let conn = self.db.lock()?;
        let count: i64 = match exclude_id {
            Some(ex_id) => conn.query_row(
                "SELECT COUNT(*) FROM work_items
                 WHERE planned_date = ?1 AND is_mit = 1 AND deleted_at_utc IS NULL AND id != ?2",
                params![date, ex_id],
                |r| r.get(0),
            ),
            None => conn.query_row(
                "SELECT COUNT(*) FROM work_items
                 WHERE planned_date = ?1 AND is_mit = 1 AND deleted_at_utc IS NULL",
                params![date],
                |r| r.get(0),
            ),
        }
        .map_err(|err| {
            DomainError::unexpected("DB_COUNT_MIT_FAILED", format!("Count MITs: {err}"))
        })?;
        Ok(usize::try_from(count.max(0)).unwrap_or(0))
    }

    fn find_milestone_id_by_hint(&self, hint: &str) -> DomainResult<Option<String>> {
        let conn = self.db.lock()?;
        let pattern = format!("%{}%", hint.trim());
        conn.query_row(
            "SELECT id FROM milestones
             WHERE deleted_at_utc IS NULL AND lower(title) LIKE lower(?1)
             ORDER BY target_date ASC LIMIT 1",
            [pattern],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(|err| {
            DomainError::unexpected(
                "DB_FIND_MILESTONE_HINT",
                format!("Find milestone hint: {err}"),
            )
        })
    }

    fn list_deleted(&self) -> DomainResult<Vec<WorkItem>> {
        let conn = self.db.lock()?;
        let sql = format!(
            "SELECT {SELECT_COLUMNS} FROM work_items
             WHERE deleted_at_utc IS NOT NULL
             ORDER BY deleted_at_utc DESC"
        );
        let mut stmt = conn.prepare(&sql).map_err(|err| {
            DomainError::unexpected(
                "DB_LIST_DELETED_PREPARE",
                format!("Prepare deleted tasks query: {err}"),
            )
        })?;
        let rows = stmt.query_map([], Self::map_row).map_err(|err| {
            DomainError::unexpected(
                "DB_LIST_DELETED_QUERY",
                format!("Run deleted tasks query: {err}"),
            )
        })?;
        let mut items = Vec::new();
        for row in rows {
            let raw = row.map_err(|err| {
                DomainError::unexpected(
                    "DB_LIST_DELETED_ROW",
                    format!("Read deleted task row: {err}"),
                )
            })?;
            items.push(Self::to_entity(raw)?);
        }
        Ok(items)
    }

    fn purge_by_id(&self, id: &str) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "DELETE FROM work_items WHERE id = ?1 AND deleted_at_utc IS NOT NULL",
            [id],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_PURGE_TASK_FAILED", format!("Purge work item: {err}"))
        })?;
        Ok(())
    }

    fn purge_deleted_older_than(&self, cutoff_utc_ms: i64) -> DomainResult<usize> {
        let conn = self.db.lock()?;
        let removed = conn
            .execute(
                "DELETE FROM work_items WHERE deleted_at_utc IS NOT NULL AND deleted_at_utc < ?1",
                [cutoff_utc_ms],
            )
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_PURGE_OLD_TASKS_FAILED",
                    format!("Purge expired work items: {err}"),
                )
            })?;
        Ok(removed)
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use std::sync::Arc;

    use planflow_building_blocks_domain::FixedClock;
    use planflow_tasks_application::{
        ManualUpdateTaskRequest, QuickCaptureRequest, TasksModuleApi, TasksService,
    };

    use crate::UuidV4Generator;

    use super::*;

    // Traceability: FR-001, NFR-004, TC-006
    #[test]
    fn sqlite_persists_quick_capture_manual_lock_and_soft_delete() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let repo = Arc::new(SqliteTaskRepository::new(db));
        let svc = TasksService::new(
            repo,
            Arc::new(FixedClock::new(1_767_100_000_000)),
            Arc::new(UuidV4Generator),
        );

        let created = svc
            .quick_capture(QuickCaptureRequest {
                raw_input: "Hoàn thiện báo cáo tháng 12 !P1 ~90m #baocao".to_string(),
                planned_date: Some("2026-12-30".to_string()),
                default_quadrant: None,
                auto_classify: Some(true),
            })
            .unwrap();
        assert_eq!(created.priority, "P1");
        assert_eq!(created.category, "work");
        assert_eq!(created.estimate_minutes, Some(90));
        assert!(created.locked_fields.contains(&"priority".to_string()));

        let updated = svc
            .manual_update(ManualUpdateTaskRequest {
                id: created.id.clone(),
                estimate_minutes: Some(Some(120)),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(updated.estimate_minutes, Some(120));
        assert!(updated
            .locked_fields
            .contains(&"estimate_minutes".to_string()));

        let day_items = svc.list_by_day("2026-12-30").unwrap();
        assert_eq!(day_items.len(), 1);

        svc.soft_delete(&created.id).unwrap();
        assert!(svc.list_by_day("2026-12-30").unwrap().is_empty());

        let restored = svc.restore_soft_deleted(&created.id).unwrap();
        assert_eq!(restored.id, created.id);
        assert_eq!(svc.list_by_day("2026-12-30").unwrap().len(), 1);
    }
}

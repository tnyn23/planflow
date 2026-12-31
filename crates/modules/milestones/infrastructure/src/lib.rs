// Lop Infrastructure module Milestones: SQLite adapter + UUID v4 generator
use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use planflow_building_blocks_domain::{DomainError, DomainResult};
use planflow_building_blocks_sqlite::SharedSqliteDb;
use planflow_milestones_application::MilestoneIdGenerator;
use planflow_milestones_domain::{
    Milestone, MilestoneKind, MilestoneRepository, MilestoneStatus, MilestoneWithStats,
};

#[derive(Debug, Default, Clone, Copy)]
pub struct MilestoneUuidGenerator;

impl MilestoneIdGenerator for MilestoneUuidGenerator {
    fn next_id(&self) -> String {
        Uuid::new_v4().to_string()
    }
}

#[derive(Debug, Clone)]
pub struct SqliteMilestoneRepository {
    db: SharedSqliteDb,
}

impl SqliteMilestoneRepository {
    pub fn new(db: SharedSqliteDb) -> Self {
        Self { db }
    }
}

impl MilestoneRepository for SqliteMilestoneRepository {
    fn save(&self, m: &Milestone) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "INSERT INTO milestones (
                id, title, kind, target_date, is_lunar, color_hex, status,
                created_at_utc, updated_at_utc, deleted_at_utc
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                kind = excluded.kind,
                target_date = excluded.target_date,
                is_lunar = excluded.is_lunar,
                color_hex = excluded.color_hex,
                status = excluded.status,
                updated_at_utc = excluded.updated_at_utc,
                deleted_at_utc = excluded.deleted_at_utc",
            params![
                m.id(),
                m.title(),
                m.kind().as_str(),
                m.target_date(),
                i64::from(m.is_lunar()),
                m.color_hex(),
                m.status().as_str(),
                m.created_at_utc(),
                m.updated_at_utc(),
                m.deleted_at_utc(),
            ],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_SAVE_MILESTONE", format!("Save milestone: {err}"))
        })?;
        Ok(())
    }

    fn find_by_id(&self, id: &str) -> DomainResult<Option<Milestone>> {
        let conn = self.db.lock()?;
        let row = conn
            .query_row(
                "SELECT id, title, kind, target_date, is_lunar, color_hex, status,
                        created_at_utc, updated_at_utc, deleted_at_utc
                 FROM milestones WHERE id = ?1 AND deleted_at_utc IS NULL",
                [id],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, String>(3)?,
                        r.get::<_, i64>(4)? != 0,
                        r.get::<_, String>(5)?,
                        r.get::<_, String>(6)?,
                        r.get::<_, i64>(7)?,
                        r.get::<_, i64>(8)?,
                        r.get::<_, Option<i64>>(9)?,
                    ))
                },
            )
            .optional()
            .map_err(|err| {
                DomainError::unexpected("DB_FIND_MILESTONE", format!("Find milestone: {err}"))
            })?;

        match row {
            Some((
                id,
                title,
                kind,
                target_date,
                is_lunar,
                color,
                status,
                created,
                updated,
                del,
            )) => Ok(Some(Milestone::rehydrate(
                id,
                title,
                MilestoneKind::parse(&kind)?,
                target_date,
                is_lunar,
                color,
                MilestoneStatus::parse(&status)?,
                created,
                updated,
                del,
            ))),
            None => Ok(None),
        }
    }

    fn find_by_id_including_deleted(&self, id: &str) -> DomainResult<Option<Milestone>> {
        let conn = self.db.lock()?;
        let row = conn
            .query_row(
                "SELECT id, title, kind, target_date, is_lunar, color_hex, status,
                        created_at_utc, updated_at_utc, deleted_at_utc
                 FROM milestones WHERE id = ?1",
                [id],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, String>(3)?,
                        r.get::<_, i64>(4)? != 0,
                        r.get::<_, String>(5)?,
                        r.get::<_, String>(6)?,
                        r.get::<_, i64>(7)?,
                        r.get::<_, i64>(8)?,
                        r.get::<_, Option<i64>>(9)?,
                    ))
                },
            )
            .optional()
            .map_err(|err| {
                DomainError::unexpected("DB_FIND_MILESTONE_ANY", format!("Find milestone: {err}"))
            })?;

        match row {
            Some((
                id,
                title,
                kind,
                target_date,
                is_lunar,
                color,
                status,
                created,
                updated,
                del,
            )) => Ok(Some(Milestone::rehydrate(
                id,
                title,
                MilestoneKind::parse(&kind)?,
                target_date,
                is_lunar,
                color,
                MilestoneStatus::parse(&status)?,
                created,
                updated,
                del,
            ))),
            None => Ok(None),
        }
    }

    fn list_active_with_stats(&self) -> DomainResult<Vec<MilestoneWithStats>> {
        let conn = self.db.lock()?;
        let mut stmt = conn
            .prepare(
                "SELECT m.id, m.title, m.kind, m.target_date, m.is_lunar, m.color_hex, m.status,
                        m.created_at_utc, m.updated_at_utc, m.deleted_at_utc,
                        COUNT(w.id) AS total_tasks,
                        COALESCE(SUM(CASE WHEN w.status = 'done' THEN 1 ELSE 0 END), 0) AS completed_tasks
                 FROM milestones m
                 LEFT JOIN work_items w ON w.milestone_id = m.id AND w.deleted_at_utc IS NULL
                 WHERE m.deleted_at_utc IS NULL
                 GROUP BY m.id
                 ORDER BY m.target_date ASC, m.created_at_utc ASC",
            )
            .map_err(|err| {
                DomainError::unexpected("DB_LIST_MILESTONES_PREP", format!("Prepare query: {err}"))
            })?;

        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, i64>(4)? != 0,
                    r.get::<_, String>(5)?,
                    r.get::<_, String>(6)?,
                    r.get::<_, i64>(7)?,
                    r.get::<_, i64>(8)?,
                    r.get::<_, Option<i64>>(9)?,
                    r.get::<_, i64>(10)?,
                    r.get::<_, i64>(11)?,
                ))
            })
            .map_err(|err| {
                DomainError::unexpected("DB_LIST_MILESTONES", format!("Run query: {err}"))
            })?;

        let mut out = Vec::new();
        for item in rows {
            let (id, title, kind, date, is_lunar, color, status, created, updated, del, tot, done) =
                item.map_err(|err| {
                    DomainError::unexpected("DB_LIST_MILESTONES_ROW", format!("Read row: {err}"))
                })?;
            out.push(MilestoneWithStats {
                milestone: Milestone::rehydrate(
                    id,
                    title,
                    MilestoneKind::parse(&kind)?,
                    date,
                    is_lunar,
                    color,
                    MilestoneStatus::parse(&status)?,
                    created,
                    updated,
                    del,
                ),
                total_tasks: usize::try_from(tot.max(0)).unwrap_or(0),
                completed_tasks: usize::try_from(done.max(0)).unwrap_or(0),
            });
        }
        Ok(out)
    }

    fn list_deleted(&self) -> DomainResult<Vec<Milestone>> {
        let conn = self.db.lock()?;
        let mut stmt = conn
            .prepare(
                "SELECT id, title, kind, target_date, is_lunar, color_hex, status,
                        created_at_utc, updated_at_utc, deleted_at_utc
                 FROM milestones
                 WHERE deleted_at_utc IS NOT NULL
                 ORDER BY deleted_at_utc DESC",
            )
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_LIST_DELETED_MILESTONES_PREP",
                    format!("Prepare deleted milestones: {err}"),
                )
            })?;

        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, i64>(4)? != 0,
                    r.get::<_, String>(5)?,
                    r.get::<_, String>(6)?,
                    r.get::<_, i64>(7)?,
                    r.get::<_, i64>(8)?,
                    r.get::<_, Option<i64>>(9)?,
                ))
            })
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_LIST_DELETED_MILESTONES",
                    format!("Run deleted milestones query: {err}"),
                )
            })?;

        let mut out = Vec::new();
        for item in rows {
            let (id, title, kind, date, is_lunar, color, status, created, updated, del) = item
                .map_err(|err| {
                    DomainError::unexpected(
                        "DB_LIST_DELETED_MILESTONES_ROW",
                        format!("Read deleted milestone row: {err}"),
                    )
                })?;
            out.push(Milestone::rehydrate(
                id,
                title,
                MilestoneKind::parse(&kind)?,
                date,
                is_lunar,
                color,
                MilestoneStatus::parse(&status)?,
                created,
                updated,
                del,
            ));
        }
        Ok(out)
    }

    fn purge_by_id(&self, id: &str) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "DELETE FROM milestones WHERE id = ?1 AND deleted_at_utc IS NOT NULL",
            [id],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_PURGE_MILESTONE", format!("Purge milestone: {err}"))
        })?;
        Ok(())
    }

    fn purge_deleted_older_than(&self, cutoff_utc_ms: i64) -> DomainResult<usize> {
        let conn = self.db.lock()?;
        let removed = conn
            .execute(
                "DELETE FROM milestones WHERE deleted_at_utc IS NOT NULL AND deleted_at_utc < ?1",
                [cutoff_utc_ms],
            )
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_PURGE_OLD_MILESTONES",
                    format!("Purge expired milestones: {err}"),
                )
            })?;
        Ok(removed)
    }
}

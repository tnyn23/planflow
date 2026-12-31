// Shared SQLite Infrastructure: mo ket noi don WAL va chay forward-only migration trong transaction
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};

use rusqlite::Connection;

use planflow_building_blocks_domain::{DomainError, DomainResult};

const MIGRATIONS: &[(i64, &str)] = &[
    (
        1,
        r"
    CREATE TABLE IF NOT EXISTS milestones (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        kind TEXT NOT NULL,
        target_date TEXT NOT NULL,
        is_lunar INTEGER NOT NULL DEFAULT 0,
        color_hex TEXT NOT NULL DEFAULT '#c96442',
        status TEXT NOT NULL DEFAULT 'active',
        created_at_utc INTEGER NOT NULL,
        updated_at_utc INTEGER NOT NULL,
        deleted_at_utc INTEGER NULL
    );

    CREATE TABLE IF NOT EXISTS work_items (
        id TEXT PRIMARY KEY NOT NULL,
        milestone_id TEXT NULL REFERENCES milestones(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        description_md TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo',
        priority TEXT NOT NULL DEFAULT 'P2',
        quadrant TEXT NOT NULL DEFAULT 'do_now',
        is_mit INTEGER NOT NULL DEFAULT 0,
        estimate_minutes INTEGER NULL,
        planned_date TEXT NULL,
        timebox_start_min INTEGER NULL,
        waiting_for_person TEXT NULL,
        waiting_since_utc INTEGER NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        manual_override_mask INTEGER NOT NULL DEFAULT 0,
        created_at_utc INTEGER NOT NULL,
        updated_at_utc INTEGER NOT NULL,
        deleted_at_utc INTEGER NULL
    );

    CREATE INDEX IF NOT EXISTS idx_work_items_planned_date
        ON work_items(planned_date, deleted_at_utc);
    CREATE INDEX IF NOT EXISTS idx_work_items_quadrant
        ON work_items(quadrant, deleted_at_utc);
    CREATE INDEX IF NOT EXISTS idx_work_items_milestone
        ON work_items(milestone_id, deleted_at_utc);

    CREATE TABLE IF NOT EXISTS ai_reviews (
        id TEXT PRIMARY KEY NOT NULL,
        scope_kind TEXT NOT NULL,
        scope_key TEXT NOT NULL,
        provider TEXT NOT NULL,
        score_0_100 INTEGER NOT NULL,
        summary_md TEXT NOT NULL,
        created_at_utc INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_suggestions (
        id TEXT PRIMARY KEY NOT NULL,
        review_id TEXT NOT NULL REFERENCES ai_reviews(id) ON DELETE CASCADE,
        target_work_item_id TEXT NOT NULL,
        action_kind TEXT NOT NULL,
        title TEXT NOT NULL,
        reason TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        respects_manual_lock INTEGER NOT NULL DEFAULT 1,
        blocked_by_manual_lock INTEGER NOT NULL DEFAULT 0,
        applied_at_utc INTEGER NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value_json TEXT NOT NULL,
        updated_at_utc INTEGER NOT NULL
    );
    ",
    ),
    (
        2,
        r"
    ALTER TABLE work_items ADD COLUMN category TEXT NOT NULL DEFAULT 'work';
    ALTER TABLE work_items ADD COLUMN classified_by TEXT NOT NULL DEFAULT 'ai';

    CREATE TABLE IF NOT EXISTS workspace_blobs (
        key TEXT PRIMARY KEY NOT NULL,
        value_json TEXT NOT NULL,
        updated_at_utc INTEGER NOT NULL
    );
    ",
    ),
    (
        3,
        r"
    CREATE TABLE IF NOT EXISTS ai_token_usage (
        id TEXT PRIMARY KEY NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        operation TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        estimated_usd REAL NOT NULL DEFAULT 0.0,
        created_at_utc INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_token_usage_created
        ON ai_token_usage(created_at_utc);

    CREATE TABLE IF NOT EXISTS ai_learning_examples (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        input_text TEXT NOT NULL,
        ai_output TEXT NOT NULL,
        user_output TEXT NOT NULL,
        created_at_utc INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_learning_examples_kind_created
        ON ai_learning_examples(kind, created_at_utc DESC);
    ",
    ),
];

// Ket noi SQLite dung chung giua cac module desktop de tranh xung dot ghi WAL
// shortcut: dung Mutex<Connection> don ket noi cho ung dung desktop local, nang cap pool khi co dong bo da luong
#[derive(Clone)]
pub struct SharedSqliteDb {
    conn: Arc<Mutex<Connection>>,
}

impl std::fmt::Debug for SharedSqliteDb {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SharedSqliteDb").finish_non_exhaustive()
    }
}

impl SharedSqliteDb {
    pub fn open_file(path: impl AsRef<Path>) -> DomainResult<Self> {
        let path_ref = path.as_ref();
        if let Some(parent) = path_ref.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent).map_err(|err| {
                    DomainError::unexpected(
                        "DB_DIR_CREATE_FAILED",
                        format!("Failed to create database directory: {err}"),
                    )
                })?;
            }
        }
        let mut conn = Connection::open(path_ref).map_err(|err| {
            DomainError::unexpected(
                "DB_OPEN_FAILED",
                format!("Failed to open SQLite database: {err}"),
            )
        })?;
        apply_migrations(&mut conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn open_in_memory() -> DomainResult<Self> {
        let mut conn = Connection::open_in_memory().map_err(|err| {
            DomainError::unexpected(
                "DB_OPEN_MEMORY_FAILED",
                format!("Failed to open in-memory SQLite database: {err}"),
            )
        })?;
        apply_migrations(&mut conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn lock(&self) -> DomainResult<MutexGuard<'_, Connection>> {
        self.conn.lock().map_err(|_| {
            DomainError::unexpected(
                "DB_LOCK_POISONED",
                "SQLite connection lock was poisoned by a prior panic.",
            )
        })
    }

    // Tao ban sao luu online nhat quan (an toan voi che do WAL) bang VACUUM INTO
    pub fn vacuum_into(&self, target_path: &Path) -> DomainResult<()> {
        if let Some(parent) = target_path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent).map_err(|err| {
                    DomainError::unexpected(
                        "BACKUP_DIR_CREATE_FAILED",
                        format!("Failed to create backup directory: {err}"),
                    )
                })?;
            }
        }
        if target_path.exists() {
            std::fs::remove_file(target_path).map_err(|err| {
                DomainError::unexpected(
                    "BACKUP_REPLACE_FAILED",
                    format!("Failed to replace existing snapshot file: {err}"),
                )
            })?;
        }
        let target_str = target_path.to_str().ok_or_else(|| {
            DomainError::validation(
                "BACKUP_INVALID_PATH",
                "Snapshot target path must be valid UTF-8.",
            )
        })?;
        let conn = self.lock()?;
        conn.execute("VACUUM INTO ?1", [target_str])
            .map_err(|err| {
                DomainError::unexpected(
                    "BACKUP_VACUUM_FAILED",
                    format!("Failed to create SQLite snapshot: {err}"),
                )
            })?;
        Ok(())
    }
}

pub fn apply_migrations(conn: &mut Connection) -> DomainResult<()> {
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
         PRAGMA journal_mode = WAL;
         PRAGMA busy_timeout = 5000;
         CREATE TABLE IF NOT EXISTS schema_migrations (
             version INTEGER PRIMARY KEY NOT NULL,
             applied_at_utc INTEGER NOT NULL
         );",
    )
    .map_err(|err| {
        DomainError::unexpected(
            "DB_INIT_FAILED",
            format!("Failed to initialize SQLite metadata: {err}"),
        )
    })?;

    for &(version, sql) in MIGRATIONS {
        let already_applied: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
                [version],
                |row| row.get(0),
            )
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_MIGRATION_CHECK_FAILED",
                    format!("Failed to inspect migration {version}: {err}"),
                )
            })?;

        if !already_applied {
            let tx = conn.transaction().map_err(|err| {
                DomainError::unexpected(
                    "DB_MIGRATION_TX_FAILED",
                    format!("Failed to begin transaction for migration {version}: {err}"),
                )
            })?;
            tx.execute_batch(sql).map_err(|err| {
                DomainError::unexpected(
                    "DB_MIGRATION_APPLY_FAILED",
                    format!("Failed to apply migration {version}: {err}"),
                )
            })?;
            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at_utc) VALUES (?1, strftime('%s','now') * 1000)",
                [version],
            )
            .map_err(|err| {
                DomainError::unexpected(
                    "DB_MIGRATION_RECORD_FAILED",
                    format!("Failed to record migration {version}: {err}"),
                )
            })?;
            tx.commit().map_err(|err| {
                DomainError::unexpected(
                    "DB_MIGRATION_COMMIT_FAILED",
                    format!("Failed to commit migration {version}: {err}"),
                )
            })?;
        }
    }

    Ok(())
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    // Traceability: NFR-004, TC-006
    #[test]
    fn migrations_are_idempotent_on_repeated_runs() {
        let mut conn = Connection::open_in_memory().unwrap();
        apply_migrations(&mut conn).unwrap();
        apply_migrations(&mut conn).unwrap();

        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM schema_migrations", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, i64::try_from(MIGRATIONS.len()).unwrap());
    }
}

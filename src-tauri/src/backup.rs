// Quan ly snapshot SQLite tu dong 14 ngay (VACUUM INTO) va nhap/khoi phuc goi sao luu JSON an toan (khong dung vao API key)
use std::collections::HashMap;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use planflow_building_blocks_domain::{DomainError, DomainResult};
use planflow_building_blocks_sqlite::SharedSqliteDb;
use planflow_milestones_application::CreateMilestoneRequest;
use planflow_settings_backup_application::UpdateSettingsRequest;
use planflow_tasks_application::{ManualUpdateTaskRequest, QuickCaptureRequest};

use crate::state::AppState;

pub const MAX_SNAPSHOTS_KEPT: usize = 14;
const WORKSPACE_EXTRAS_BLOB_KEY: &str = "planflow_workspace_extras_v2";
const VN_UTC_OFFSET_SECS: i64 = 7 * 3600;
const SECS_PER_DAY: i64 = 86_400;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupSnapshotInfo {
    pub file_name: String,
    pub size_bytes: u64,
    pub created_date: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ImportBackupResult {
    pub settings_restored: bool,
    pub milestones_imported: usize,
    pub tasks_imported: usize,
    pub extras_restored: bool,
}

#[derive(Debug, Deserialize)]
struct BackupPayload {
    settings: Option<BackupSettings>,
    #[serde(default)]
    milestones: Vec<BackupMilestone>,
    #[serde(default)]
    #[serde(alias = "weekTasks")]
    week_tasks: Vec<BackupTask>,
    #[serde(default)]
    #[serde(alias = "dayTasks")]
    day_tasks: Vec<BackupTask>,
    extras: Option<Value>,
}

#[derive(Debug, Deserialize)]
struct BackupSettings {
    theme_mode: Option<String>,
    language: Option<String>,
    daily_capacity_minutes: Option<i32>,
    accent_hex: Option<String>,
    auto_classify_on_add: Option<bool>,
    sound_enabled: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct BackupMilestone {
    id: Option<String>,
    title: String,
    kind: String,
    target_date: String,
    is_lunar: Option<bool>,
    color_hex: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BackupTask {
    id: Option<String>,
    milestone_id: Option<String>,
    title: String,
    description_md: Option<String>,
    status: Option<String>,
    category: Option<String>,
    priority: Option<String>,
    quadrant: Option<String>,
    is_mit: Option<bool>,
    estimate_minutes: Option<i32>,
    planned_date: Option<String>,
    timebox_start_min: Option<i32>,
    waiting_for_person: Option<String>,
    #[serde(default)]
    tags: Vec<String>,
}

pub fn today_vn_iso() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| i64::try_from(d.as_secs()).ok())
        .unwrap_or(0);
    let unix_days = (secs + VN_UTC_OFFSET_SECS).div_euclid(SECS_PER_DAY);
    let z = unix_days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + i64::from(m <= 2);
    format!("{year:04}-{m:02}-{d:02}")
}

pub fn now_vn_stamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| i64::try_from(d.as_secs()).ok())
        .unwrap_or(0)
        + VN_UTC_OFFSET_SECS;
    let day_secs = secs.rem_euclid(SECS_PER_DAY);
    let hh = day_secs / 3600;
    let mm = (day_secs % 3600) / 60;
    let ss = day_secs % 60;
    format!("{}-{hh:02}{mm:02}{ss:02}", today_vn_iso())
}

// Chay 1 lan/ngay khi mo ung dung: neu chua co planflow-YYYY-MM-DD.db thi chup snapshot va xoay vong giu toi da 14 ban
pub fn ensure_daily_snapshot(
    db: &SharedSqliteDb,
    backup_dir: &Path,
    today_iso: &str,
) -> DomainResult<Option<BackupSnapshotInfo>> {
    let file_name = format!("planflow-{today_iso}.db");
    let target = backup_dir.join(&file_name);
    if target.exists() {
        return Ok(None);
    }
    let info = create_snapshot_file(db, backup_dir, today_iso)?;
    Ok(Some(info))
}

pub fn create_snapshot_now(
    db: &SharedSqliteDb,
    backup_dir: &Path,
    stamp: &str,
) -> DomainResult<BackupSnapshotInfo> {
    let clean: String = stamp
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if clean.is_empty() {
        return Err(DomainError::validation(
            "BACKUP_INVALID_STAMP",
            "Snapshot label cannot be empty.",
        ));
    }
    create_snapshot_file(db, backup_dir, &clean)
}

fn create_snapshot_file(
    db: &SharedSqliteDb,
    backup_dir: &Path,
    label: &str,
) -> DomainResult<BackupSnapshotInfo> {
    let file_name = format!("planflow-{label}.db");
    let target = backup_dir.join(&file_name);
    db.vacuum_into(&target)?;
    let size_bytes = std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
    prune_old_snapshots(backup_dir, MAX_SNAPSHOTS_KEPT);
    Ok(BackupSnapshotInfo {
        created_date: label.chars().take(10).collect(),
        file_name,
        size_bytes,
    })
}

pub fn list_snapshots(backup_dir: &Path) -> DomainResult<Vec<BackupSnapshotInfo>> {
    if !backup_dir.exists() {
        return Ok(Vec::new());
    }
    let entries = std::fs::read_dir(backup_dir).map_err(|err| {
        DomainError::unexpected(
            "BACKUP_LIST_FAILED",
            format!("Failed to list backup directory: {err}"),
        )
    })?;
    let mut items = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with("planflow-") || !name.ends_with(".db") {
            continue;
        }
        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        let label = name
            .trim_start_matches("planflow-")
            .trim_end_matches(".db")
            .to_string();
        let created_date = label.chars().take(10).collect();
        items.push(BackupSnapshotInfo {
            file_name: name,
            size_bytes,
            created_date,
        });
    }
    items.sort_by(|a, b| b.file_name.cmp(&a.file_name));
    Ok(items)
}

fn prune_old_snapshots(backup_dir: &Path, max_keep: usize) {
    let Ok(list) = list_snapshots(backup_dir) else {
        return;
    };
    for old in list.into_iter().skip(max_keep) {
        let _ = std::fs::remove_file(backup_dir.join(old.file_name));
    }
}

// Khoi phuc du lieu tu goi sao luu JSON vao SQLite qua ModuleApi — khong cham toi SecretStore/API Key
pub fn import_backup_json(
    state: &AppState,
    payload_json: &str,
) -> DomainResult<ImportBackupResult> {
    if payload_json.len() > 20 * 1024 * 1024 {
        return Err(DomainError::validation(
            "BACKUP_FILE_TOO_LARGE",
            "Gói sao lưu JSON vượt quá giới hạn 20 MB.",
        ));
    }

    let parsed: BackupPayload = serde_json::from_str(payload_json).map_err(|err| {
        DomainError::validation(
            "BACKUP_INVALID_JSON",
            format!("Tệp sao lưu JSON không hợp lệ: {err}"),
        )
    })?;

    let mut settings_restored = false;
    if let Some(s) = parsed.settings {
        state.settings.update_settings(UpdateSettingsRequest {
            theme_mode: s.theme_mode,
            language: s.language,
            daily_capacity_minutes: s.daily_capacity_minutes,
            accent_hex: s.accent_hex,
            auto_classify_on_add: s.auto_classify_on_add,
            sound_enabled: s.sound_enabled,
        })?;
        settings_restored = true;
    }

    let mut milestone_id_map: HashMap<String, String> = HashMap::new();
    let existing_milestones = state.milestones.list_milestones()?;
    let mut milestones_imported = 0usize;

    for ms in parsed.milestones {
        if ms.title.trim().is_empty() {
            continue;
        }
        if let Some(found) = existing_milestones.iter().find(|x| {
            x.title.trim().to_lowercase() == ms.title.trim().to_lowercase()
                && x.target_date == ms.target_date
        }) {
            if let Some(old_id) = ms.id {
                milestone_id_map.insert(old_id, found.id.clone());
            }
            continue;
        }
        let created = state.milestones.create_milestone(CreateMilestoneRequest {
            title: ms.title,
            kind: ms.kind,
            target_date: ms.target_date,
            is_lunar: ms.is_lunar,
            color_hex: ms.color_hex,
        })?;
        if let Some(old_id) = ms.id {
            milestone_id_map.insert(old_id, created.id);
        }
        milestones_imported += 1;
    }

    // Gop week_tasks + day_tasks va loai trung theo id hoac (title, planned_date)
    let existing_tasks = state.tasks.list_week()?;
    let mut seen_keys = std::collections::HashSet::new();
    let mut tasks_imported = 0usize;

    for task in parsed.week_tasks.into_iter().chain(parsed.day_tasks) {
        let title_trimmed = task.title.trim();
        if title_trimmed.is_empty() {
            continue;
        }
        let dedup_key = task
            .id
            .clone()
            .unwrap_or_else(|| format!("{}|{:?}", title_trimmed.to_lowercase(), task.planned_date));
        if !seen_keys.insert(dedup_key) {
            continue;
        }
        let already_exists = existing_tasks.iter().any(|x| {
            x.title.trim().to_lowercase() == title_trimmed.to_lowercase()
                && x.planned_date == task.planned_date
        });
        if already_exists {
            continue;
        }

        let created = state.tasks.quick_capture(QuickCaptureRequest {
            raw_input: title_trimmed.to_string(),
            planned_date: task.planned_date.clone(),
            default_quadrant: task.quadrant.clone(),
            auto_classify: Some(false),
        })?;

        let mapped_milestone = task
            .milestone_id
            .as_deref()
            .and_then(|old_id| milestone_id_map.get(old_id).cloned())
            .map(Some);

        let safe_mit = if task.is_mit == Some(true) {
            if let Some(ref day) = task.planned_date {
                let count = state
                    .tasks
                    .list_by_day(day)?
                    .iter()
                    .filter(|t| t.is_mit)
                    .count();
                (count < 3).then_some(true)
            } else {
                None
            }
        } else {
            None
        };

        if let Err(err) = state.tasks.manual_update(ManualUpdateTaskRequest {
            id: created.id,
            title: Some(title_trimmed.to_string()),
            description_md: task.description_md,
            status: task.status,
            category: task.category,
            priority: task.priority,
            quadrant: task.quadrant,
            is_mit: safe_mit,
            estimate_minutes: task.estimate_minutes.map(|m| Some(m.clamp(1, 1440))),
            planned_date: task.planned_date.map(Some),
            timebox_start_min: task.timebox_start_min.map(Some),
            waiting_for_person: task.waiting_for_person.map(Some),
            tags: if task.tags.is_empty() {
                None
            } else {
                Some(task.tags)
            },
            milestone_id: mapped_milestone,
        }) {
            eprintln!(
                "Import task metadata skipped for '{}': {err}",
                title_trimmed
            );
        }
        tasks_imported += 1;
    }

    let mut extras_restored = false;
    if let Some(extras_val) = parsed.extras {
        if extras_val.is_object() {
            state
                .settings
                .set_workspace_blob(WORKSPACE_EXTRAS_BLOB_KEY, &extras_val.to_string())?;
            extras_restored = true;
        }
    }

    Ok(ImportBackupResult {
        settings_restored,
        milestones_imported,
        tasks_imported,
        extras_restored,
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use planflow_settings_backup_infrastructure::InMemorySecretStore;

    #[test]
    fn snapshot_vacuum_into_creates_valid_db_and_rotates_to_14_files() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "planflow_snap_test_{}_{}",
            std::process::id(),
            nanos
        ));
        let backup_dir = dir.join("backups");
        let db = SharedSqliteDb::open_in_memory().unwrap();

        for day in 1..=16 {
            let stamp = format!("2026-12-{day:02}");
            create_snapshot_now(&db, &backup_dir, &stamp).unwrap();
        }

        let listed = list_snapshots(&backup_dir).unwrap();
        assert_eq!(listed.len(), MAX_SNAPSHOTS_KEPT);
        assert_eq!(listed[0].file_name, "planflow-2026-12-16.db");
        assert!(listed[0].size_bytes > 0);
        assert!(!listed
            .iter()
            .any(|s| s.file_name == "planflow-2026-12-01.db"));

        // Mo lai file snapshot va xac nhan doc duoc schema that
        let reopened = SharedSqliteDb::open_file(backup_dir.join(&listed[0].file_name)).unwrap();
        let conn = reopened.lock().unwrap();
        let mig_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM schema_migrations", [], |r| r.get(0))
            .unwrap();
        assert_eq!(mig_count, 3);
        drop(conn);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn import_backup_json_restores_data_without_touching_api_key() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let secrets = Arc::new(InMemorySecretStore::default());
        let state = AppState::build(
            db,
            secrets,
            Arc::new(planflow_ai_review_infrastructure::MultiProviderAiClient),
        );
        state
            .settings
            .set_ai_api_key("gemini", "AIza-keep-this-safe")
            .unwrap();

        let json_payload = r#"{
            "settings": { "theme_mode": "dark", "language": "en", "daily_capacity_minutes": 420 },
            "milestones": [{ "id": "old-m1", "title": "Bảo vệ đồ án", "kind": "deadline", "target_date": "2027-01-15" }],
            "weekTasks": [{ "id": "old-t1", "milestone_id": "old-m1", "title": "Viết kết luận", "priority": "P1", "quadrant": "do_now", "planned_date": "2026-12-31", "estimate_minutes": 60, "is_mit": true }],
            "extras": { "notes": [], "calMarkers": [] }
        }"#;

        let res = import_backup_json(&state, json_payload).unwrap();
        assert!(res.settings_restored);
        assert_eq!(res.milestones_imported, 1);
        assert_eq!(res.tasks_imported, 1);
        assert!(res.extras_restored);

        // Xac nhan API key trong SecretStore KHONG bi xoa/thay doi
        assert_eq!(
            state.settings.get_ai_api_key("gemini").unwrap().as_deref(),
            Some("AIza-keep-this-safe")
        );
        let cfg = state.settings.get_settings().unwrap();
        assert_eq!(cfg.theme_mode, "dark");
        assert_eq!(cfg.daily_capacity_minutes, 420);
    }
}

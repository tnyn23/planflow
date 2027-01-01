// Quan ly tuy chon Desktop Windows (G1/G3) va vong lap nhac viec Timebox + Deadline chay nen
use std::collections::HashSet;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri_plugin_notification::NotificationExt;

use planflow_building_blocks_domain::DomainResult;
use planflow_milestones_application::MilestoneDto;
use planflow_tasks_application::WorkItemDto;

use crate::state::AppState;

pub const DESKTOP_PREFS_BLOB_KEY: &str = "desktop_prefs";
const VN_OFFSET_SECS: i64 = 7 * 3600;
const SECS_PER_DAY: i64 = 86_400;

fn default_true() -> bool {
    true
}

fn default_lead_minutes() -> u32 {
    10
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DesktopPrefs {
    #[serde(default = "default_true")]
    pub notifications_enabled: bool,
    #[serde(default = "default_lead_minutes")]
    pub lead_minutes: u32,
    #[serde(default = "default_true")]
    pub minimize_to_tray: bool,
    #[serde(default = "default_true")]
    pub ctrl_drag_donut: bool,
    #[serde(default)]
    pub launch_at_login: bool,
    #[serde(default)]
    pub active_shortcut: String,
}

impl Default for DesktopPrefs {
    fn default() -> Self {
        Self {
            notifications_enabled: true,
            lead_minutes: 10,
            minimize_to_tray: true,
            ctrl_drag_donut: true,
            launch_at_login: false,
            active_shortcut: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DueReminder {
    pub key: String,
    pub title: String,
    pub body: String,
}

pub fn load_desktop_prefs(state: &AppState) -> DesktopPrefs {
    let mut prefs = state
        .settings
        .get_workspace_blob(DESKTOP_PREFS_BLOB_KEY)
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<DesktopPrefs>(&raw).ok())
        .unwrap_or_default();
    prefs.lead_minutes = prefs.lead_minutes.clamp(1, 60);
    if let Ok(guard) = state.active_shortcut.lock() {
        prefs.active_shortcut = guard.clone();
    }
    prefs
}

pub fn save_desktop_prefs(state: &AppState, mut prefs: DesktopPrefs) -> DomainResult<DesktopPrefs> {
    prefs.lead_minutes = prefs.lead_minutes.clamp(1, 60);
    if let Ok(guard) = state.active_shortcut.lock() {
        prefs.active_shortcut = guard.clone();
    }
    let json = serde_json::to_string(&prefs).map_err(|err| {
        planflow_building_blocks_domain::DomainError::unexpected(
            "DESKTOP_PREFS_SERIALIZE",
            format!("Khong luu duoc tuy chon desktop: {err}"),
        )
    })?;
    state
        .settings
        .set_workspace_blob(DESKTOP_PREFS_BLOB_KEY, &json)?;
    state
        .minimize_to_tray
        .store(prefs.minimize_to_tray, std::sync::atomic::Ordering::Relaxed);
    state
        .ctrl_drag_donut
        .store(prefs.ctrl_drag_donut, std::sync::atomic::Ordering::Relaxed);
    Ok(prefs)
}

fn parse_iso_days(iso: &str) -> Option<i64> {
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

fn format_days_iso(days: i64) -> String {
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

pub fn today_and_minutes_vn() -> (String, i32) {
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_secs()).unwrap_or(0))
        .unwrap_or(0);
    let vn_secs = now_secs + VN_OFFSET_SECS;
    let days = vn_secs.div_euclid(SECS_PER_DAY);
    let secs_of_day = vn_secs.rem_euclid(SECS_PER_DAY);
    let minutes = i32::try_from(secs_of_day / 60).unwrap_or(0);
    (format_days_iso(days), minutes)
}

// Tinh danh sach nhac nho den han (Timebox truoc lead_minutes va Deadline sau 08:00), chong trung lap theo key
pub fn evaluate_due_reminders(
    today_iso: &str,
    now_minutes: i32,
    prefs: &DesktopPrefs,
    day_tasks: &[WorkItemDto],
    milestones: &[MilestoneDto],
    sent_keys: &HashSet<String>,
) -> Vec<DueReminder> {
    if !prefs.notifications_enabled {
        return Vec::new();
    }

    let mut due = Vec::new();
    let lead = i32::try_from(prefs.lead_minutes.clamp(1, 60)).unwrap_or(10);

    for task in day_tasks {
        if matches!(task.status.as_str(), "done" | "archived") {
            continue;
        }
        if task.planned_date.as_deref() != Some(today_iso) {
            continue;
        }
        let Some(start) = task.timebox_start_min else {
            continue;
        };
        let diff = start - now_minutes;
        if (0..=lead).contains(&diff) {
            let key = format!("tb:{today_iso}:{}:{start}", task.id);
            if !sent_keys.contains(&key) {
                let hh = start / 60;
                let mm = start % 60;
                let est = task.estimate_minutes.unwrap_or(30);
                let title = if diff == 0 {
                    format!("Bắt đầu ngay: {:02}:{mm:02}", hh)
                } else {
                    format!("Sắp đến giờ ({diff} phút nữa): {:02}:{mm:02}", hh)
                };
                due.push(DueReminder {
                    key,
                    title,
                    body: format!("{} (~{}m)", task.title, est),
                });
            }
        }
    }

    if now_minutes >= 8 * 60 {
        if let Some(today_days) = parse_iso_days(today_iso) {
            for ms in milestones {
                if matches!(ms.status.as_str(), "completed" | "missed") || ms.progress_pct >= 100 {
                    continue;
                }
                let Some(target_days) = parse_iso_days(&ms.target_date) else {
                    continue;
                };
                let days_left = target_days - today_days;
                if matches!(days_left, 0 | 1) {
                    let key = format!("ms:{today_iso}:{}", ms.id);
                    if !sent_keys.contains(&key) {
                        let title = if days_left == 0 {
                            "Hạn chót hôm nay"
                        } else {
                            "Sắp đến hạn ngày mai"
                        };
                        due.push(DueReminder {
                            key,
                            title: title.to_string(),
                            body: format!("{} • Đã xong {}%", ms.title, ms.progress_pct),
                        });
                    }
                }
            }
        }
    }

    due
}

pub fn spawn_reminder_loop(app_handle: tauri::AppHandle) {
    std::thread::spawn(move || {
        let mut sent_keys: HashSet<String> = HashSet::new();
        let mut last_day = String::new();

        // Cho app khoi tao xong roi moi kiem tra dinh ky moi 60 giay
        std::thread::sleep(Duration::from_secs(12));
        loop {
            let (today_iso, now_minutes) = today_and_minutes_vn();
            if last_day != today_iso {
                sent_keys.clear();
                last_day = today_iso.clone();
            }

            if let Some(state) = app_handle.try_state::<AppState>() {
                let prefs = load_desktop_prefs(&state);
                if prefs.notifications_enabled {
                    let day_tasks = state.tasks.list_by_day(&today_iso).unwrap_or_default();
                    let milestones = state.milestones.list_milestones().unwrap_or_default();
                    let due = evaluate_due_reminders(
                        &today_iso,
                        now_minutes,
                        &prefs,
                        &day_tasks,
                        &milestones,
                        &sent_keys,
                    );
                    for item in due {
                        let res = app_handle
                            .notification()
                            .builder()
                            .title(&item.title)
                            .body(&item.body)
                            .show();
                        if res.is_ok() {
                            sent_keys.insert(item.key);
                        } else if let Err(err) = res {
                            eprintln!("Notification failed: {err}");
                        }
                    }
                }
            }

            std::thread::sleep(Duration::from_secs(60));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_task(id: &str, status: &str, date: &str, start_min: Option<i32>) -> WorkItemDto {
        WorkItemDto {
            id: id.to_string(),
            milestone_id: None,
            title: "Viet Chuong 2".to_string(),
            description_md: String::new(),
            status: status.to_string(),
            category: "work".to_string(),
            classified_by: "ai".to_string(),
            priority: "P1".to_string(),
            quadrant: "do_now".to_string(),
            is_mit: true,
            estimate_minutes: Some(60),
            planned_date: Some(date.to_string()),
            timebox_start_min: start_min,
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

    fn sample_ms(id: &str, target_date: &str, status: &str, progress_pct: u8) -> MilestoneDto {
        MilestoneDto {
            id: id.to_string(),
            title: "Nop do an".to_string(),
            kind: "deadline".to_string(),
            target_date: target_date.to_string(),
            is_lunar: false,
            color_hex: "#c96442".to_string(),
            status: status.to_string(),
            total_tasks: 4,
            completed_tasks: 1,
            progress_pct,
            created_at_utc: 0,
            updated_at_utc: 0,
        }
    }

    #[test]
    fn evaluates_timebox_and_deduplicates_correctly() {
        let prefs = DesktopPrefs {
            notifications_enabled: true,
            lead_minutes: 10,
            minimize_to_tray: true,
            ctrl_drag_donut: true,
            launch_at_login: false,
            active_shortcut: String::new(),
        };
        let tasks = vec![
            sample_task("t1", "todo", "2026-12-31", Some(540)),
            sample_task("t2", "done", "2026-12-31", Some(540)),
            sample_task("t3", "todo", "2026-12-31", Some(600)),
        ];
        let mut sent = HashSet::new();

        let due = evaluate_due_reminders("2026-12-31", 532, &prefs, &tasks, &[], &sent);
        assert_eq!(due.len(), 1);
        assert_eq!(due[0].key, "tb:2026-12-31:t1:540");

        sent.insert(due[0].key.clone());
        let due_again = evaluate_due_reminders("2026-12-31", 535, &prefs, &tasks, &[], &sent);
        assert!(due_again.is_empty());
    }

    #[test]
    fn evaluates_milestones_only_after_eight_am_and_respects_disabled_flag() {
        let mut prefs = DesktopPrefs::default();
        let milestones = vec![
            sample_ms("m1", "2026-12-31", "active", 40),
            sample_ms("m2", "2027-01-01", "active", 50),
            sample_ms("m3", "2027-01-01", "completed", 100),
            sample_ms("m4", "2027-01-05", "active", 10),
        ];
        let sent = HashSet::new();

        assert!(
            evaluate_due_reminders("2026-12-31", 470, &prefs, &[], &milestones, &sent).is_empty()
        );

        let due = evaluate_due_reminders("2026-12-31", 480, &prefs, &[], &milestones, &sent);
        assert_eq!(due.len(), 2);

        prefs.notifications_enabled = false;
        assert!(
            evaluate_due_reminders("2026-12-31", 480, &prefs, &[], &milestones, &sent).is_empty()
        );
    }
}

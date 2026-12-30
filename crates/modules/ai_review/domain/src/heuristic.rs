// Bo danh gia Heuristic thuan Rust (0 crate ngoai, chay < 20ms, khong can mang)

#[derive(Debug, Clone)]
pub struct TaskEvalSnapshot {
    pub id: String,
    pub title: String,
    pub status: String,
    pub priority: String,
    pub quadrant: String,
    pub is_mit: bool,
    pub estimate_minutes: i32,
    pub milestone_id: Option<String>,
    pub priority_locked: bool,
    pub quadrant_locked: bool,
    pub schedule_locked: bool,
}

#[derive(Debug, Clone)]
pub struct MilestoneEvalSnapshot {
    pub id: String,
    pub title: String,
    pub target_date: String,
    pub status: String,
    pub progress_pct: u8,
}

#[derive(Debug, Clone)]
pub struct DailyEvalInput {
    pub date: String,
    pub language: String,
    pub daily_capacity_minutes: i32,
    pub tasks: Vec<TaskEvalSnapshot>,
    pub milestones: Vec<MilestoneEvalSnapshot>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiSuggestionRecord {
    pub id: String,
    pub review_id: String,
    pub target_work_item_id: String,
    pub action_kind: String,
    pub title: String,
    pub reason: String,
    pub payload_json: String,
    pub respects_manual_lock: bool,
    pub blocked_by_manual_lock: bool,
    pub applied_at_utc: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiReviewRecord {
    pub id: String,
    pub scope_kind: String,
    pub scope_key: String,
    pub provider: String,
    pub score_0_100: i32,
    pub summary_md: String,
    pub created_at_utc: i64,
    pub suggestions: Vec<AiSuggestionRecord>,
}

// Tinh chenh lech ngay don gian cho dinh dang YYYY-MM-DD (khong can crate ngoai)
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let y = if month <= 2 { year - 1 } else { year };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let m = month;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn parse_ymd_days(date: &str) -> Option<i64> {
    let mut parts = date.split('-');
    let y = parts.next()?.parse::<i64>().ok()?;
    let m = parts.next()?.parse::<i64>().ok()?;
    let d = parts.next()?.parse::<i64>().ok()?;
    Some(days_from_civil(y, m, d))
}

pub fn evaluate_day(
    review_id: String,
    mut next_suggestion_id: impl FnMut() -> String,
    input: &DailyEvalInput,
    now_utc_ms: i64,
) -> AiReviewRecord {
    let is_en = input.language.eq_ignore_ascii_case("en");
    let capacity = input.daily_capacity_minutes.max(60);

    let active_tasks: Vec<&TaskEvalSnapshot> = input
        .tasks
        .iter()
        .filter(|t| t.status != "done" && t.status != "archived")
        .collect();

    let total_minutes: i32 = active_tasks.iter().map(|t| t.estimate_minutes.max(0)).sum();
    let mit_count = active_tasks.iter().filter(|t| t.is_mit).count();
    let p1_count = active_tasks.iter().filter(|t| t.priority == "P1").count();

    let mut score: i32 = 100;
    let mut notes: Vec<String> = Vec::new();
    let mut suggestions: Vec<AiSuggestionRecord> = Vec::new();

    // 1. Kiem tra qua tai dung luong ngay (mac dinh 480m)
    if total_minutes > capacity {
        let excess = total_minutes - capacity;
        let penalty = (20 + (excess / 15) * 3).min(45);
        score -= penalty;
        if is_en {
            notes.push(format!(
                "Overloaded by {excess}m ({total_minutes}/{capacity}m). Cut low-impact P4 tasks before starting."
            ));
        } else {
            notes.push(format!(
                "Quá tải {excess} phút ({total_minutes}/{capacity}m). Hãy cắt bớt việc P4 ngay để bảo vệ giờ Deep Work."
            ));
        }

        for task in active_tasks.iter().filter(|t| t.priority == "P4") {
            let locked = task.quadrant_locked || task.schedule_locked;
            let title = if is_en {
                format!("Move '{}' to #someday", task.title)
            } else {
                format!("Dời '{}' sang #someday", task.title)
            };
            let reason = if locked {
                if is_en {
                    "Locked by manual override (BR-002). Confirm 1-click if you still want to defer."
                        .to_string()
                } else {
                    "Đang khóa sửa tay (BR-002). Bấm Áp dụng 1-click nếu bạn vẫn muốn dời."
                        .to_string()
                }
            } else if is_en {
                "Frees daily capacity while protecting high-priority work.".to_string()
            } else {
                "Giảm tải cho ngày hôm nay mà không ảnh hưởng các mục tiêu P1/P2.".to_string()
            };

            suggestions.push(AiSuggestionRecord {
                id: next_suggestion_id(),
                review_id: review_id.clone(),
                target_work_item_id: task.id.clone(),
                action_kind: "defer_to_someday".to_string(),
                title,
                reason,
                payload_json: r#"{"quadrant":"someday","planned_date":null}"#.to_string(),
                respects_manual_lock: true,
                blocked_by_manual_lock: locked,
                applied_at_utc: None,
            });
        }
    } else if active_tasks.is_empty() {
        if is_en {
            notes.push(
                "No active tasks planned yet. Add 1–3 MITs to lock your day's focus.".to_string(),
            );
        } else {
            notes.push("Chưa có công việc nào cho ngày này. Hãy chọn 1–3 việc trọng tâm (MITs) để bắt đầu.".to_string());
        }
    } else if is_en {
        notes.push(format!(
            "Healthy workload at {total_minutes}/{capacity}m ({p1_count} P1 tasks)."
        ));
    } else {
        notes.push(format!(
            "Tải công việc hợp lý ở mức {total_minutes}/{capacity}m ({p1_count} việc P1)."
        ));
    }

    // 2. Kiem tra Moc sap den han (<= 3 ngay) ma chua dat 100%
    let today_days = parse_ymd_days(&input.date);
    let mut at_risk_milestones: Vec<(&MilestoneEvalSnapshot, i64)> = Vec::new();
    if let Some(today) = today_days {
        for m in &input.milestones {
            if m.status == "completed" || m.progress_pct >= 100 {
                continue;
            }
            if let Some(target) = parse_ymd_days(&m.target_date) {
                let remaining = target - today;
                if remaining <= 3 {
                    at_risk_milestones.push((m, remaining));
                }
            }
        }
    }

    if !at_risk_milestones.is_empty() {
        score -= (i32::try_from(at_risk_milestones.len()).unwrap_or(1) * 14).min(28);
        for (m, remaining) in &at_risk_milestones {
            if is_en {
                notes.push(format!(
                    "Milestone '{}' is at risk ({remaining}d left, {}% done).",
                    m.title, m.progress_pct
                ));
            } else {
                notes.push(format!(
                    "Mốc '{}' đang ở mức rủi ro (còn {remaining} ngày, tiến độ {}%).",
                    m.title, m.progress_pct
                ));
            }

            for task in active_tasks
                .iter()
                .filter(|t| t.milestone_id.as_deref() == Some(m.id.as_str()) && t.priority != "P1")
            {
                let locked = task.priority_locked;
                let title = if is_en {
                    format!("Promote '{}' to P1 (Do Now)", task.title)
                } else {
                    format!("Đẩy '{}' lên P1 (Làm ngay)", task.title)
                };
                let reason = if locked {
                    if is_en {
                        format!(
                            "Priority is manually locked (BR-002), but milestone '{}' has {remaining}d left.",
                            m.title
                        )
                    } else {
                        format!(
                            "Ưu tiên đang khóa tay (BR-002), nhưng mốc '{}' chỉ còn {remaining} ngày.",
                            m.title
                        )
                    }
                } else if is_en {
                    format!("Required to keep milestone '{}' on schedule.", m.title)
                } else {
                    format!("Cần ưu tiên gấp để kịp tiến độ mốc '{}'.", m.title)
                };

                suggestions.push(AiSuggestionRecord {
                    id: next_suggestion_id(),
                    review_id: review_id.clone(),
                    target_work_item_id: task.id.clone(),
                    action_kind: "promote_p1".to_string(),
                    title,
                    reason,
                    payload_json: r#"{"priority":"P1","quadrant":"do_now"}"#.to_string(),
                    respects_manual_lock: true,
                    blocked_by_manual_lock: locked,
                    applied_at_utc: None,
                });
            }
        }
    }

    // 3. Nhac chon MIT neu ngay co >= 2 viec ma chua gan MIT
    if active_tasks.len() >= 2 && mit_count == 0 {
        score -= 8;
        if is_en {
            notes.push(
                "Zero MITs selected. Pick 1–3 Must-Win tasks so your day stays focused."
                    .to_string(),
            );
        } else {
            notes.push(
                "Chưa gắn sao MIT cho việc nào. Hãy chốt 1–3 việc quan trọng nhất trong ngày."
                    .to_string(),
            );
        }
    }

    // 4. Phat nhe neu co qua nhieu viec P1 (> 3) lam phan tan
    if p1_count > 3 {
        score -= 10;
        if is_en {
            notes.push(format!(
                "{p1_count} tasks are marked P1. When everything is urgent, nothing is."
            ));
        } else {
            notes.push(format!("Đang có tới {p1_count} việc P1 — quá nhiều việc khẩn sẽ làm giảm chất lượng tập trung."));
        }
    }

    AiReviewRecord {
        id: review_id,
        scope_kind: "day".to_string(),
        scope_key: input.date.clone(),
        provider: "heuristic".to_string(),
        score_0_100: score.clamp(10, 100),
        summary_md: notes.join(" "),
        created_at_utc: now_utc_ms,
        suggestions,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    // Traceability: FR-009, BR-002, BR-003, TC-012
    #[test]
    fn overloaded_day_with_at_risk_milestone_scores_below_70_and_flags_manual_lock() {
        let mut seq = 0u32;
        let input = DailyEvalInput {
            date: "2026-12-30".to_string(),
            language: "vi".to_string(),
            daily_capacity_minutes: 480,
            tasks: vec![
                TaskEvalSnapshot {
                    id: "t-1".to_string(),
                    title: "Hoan thien migration SQLite".to_string(),
                    status: "todo".to_string(),
                    priority: "P2".to_string(),
                    quadrant: "schedule".to_string(),
                    is_mit: true,
                    estimate_minutes: 300,
                    milestone_id: Some("m-1".to_string()),
                    priority_locked: true,
                    quadrant_locked: false,
                    schedule_locked: false,
                },
                TaskEvalSnapshot {
                    id: "t-2".to_string(),
                    title: "Don dep backlog cu".to_string(),
                    status: "todo".to_string(),
                    priority: "P4".to_string(),
                    quadrant: "eliminate".to_string(),
                    is_mit: false,
                    estimate_minutes: 240,
                    milestone_id: None,
                    priority_locked: false,
                    quadrant_locked: false,
                    schedule_locked: false,
                },
            ],
            milestones: vec![MilestoneEvalSnapshot {
                id: "m-1".to_string(),
                title: "Release PlanFlow v0.1".to_string(),
                target_date: "2027-01-01".to_string(),
                status: "active".to_string(),
                progress_pct: 40,
            }],
        };

        let result = evaluate_day(
            "rev-1".to_string(),
            || {
                seq += 1;
                format!("sug-{seq}")
            },
            &input,
            1_000,
        );

        assert_eq!(result.provider, "heuristic");
        assert!(
            result.score_0_100 < 70,
            "Expected score < 70, got {}",
            result.score_0_100
        );
        assert_eq!(result.suggestions.len(), 2);

        let defer = result
            .suggestions
            .iter()
            .find(|s| s.action_kind == "defer_to_someday")
            .unwrap();
        assert!(!defer.blocked_by_manual_lock);

        let promote = result
            .suggestions
            .iter()
            .find(|s| s.action_kind == "promote_p1")
            .unwrap();
        assert!(promote.blocked_by_manual_lock);
    }
}

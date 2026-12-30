use crate::{Priority, Quadrant, TaskCategory};

// Ket qua tach cu phap nhap nhanh W1: "!P1 @Moc ~45m #tag"
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedQuickTask {
    pub title: String,
    pub priority: Option<Priority>,
    pub milestone_hint: Option<String>,
    pub estimate_minutes: Option<i32>,
    pub tags: Vec<String>,
}

// Ket qua phan loai tu dong Kieu A (chay 100% offline trong Rust Domain)
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AutoClassifiedTask {
    pub category: TaskCategory,
    pub priority: Priority,
    pub quadrant: Quadrant,
    pub estimate_minutes: i32,
    pub waiting_for_person: Option<String>,
    pub suggested_tags: Vec<String>,
}

pub fn auto_classify_task(title: &str, existing_tags: &[String]) -> AutoClassifiedTask {
    let lower = title.to_lowercase();

    let category_rules: &[(TaskCategory, &[&str])] = &[
        (
            TaskCategory::Work,
            &[
                "báo cáo",
                "bao cao",
                "họp",
                "hop",
                "slide",
                "khách hàng",
                "khach hang",
                "kế hoạch",
                "ke hoach",
                "gửi",
                "duyệt",
                "sếp",
                "quản lý",
                "hợp đồng",
                "email",
                "kpi",
                "dự án",
                "đối tác",
                "trình bày",
                "biên bản",
                "công việc",
            ],
        ),
        (
            TaskCategory::Finance,
            &[
                "hóa đơn",
                "hoa don",
                "chi tiêu",
                "ngân sách",
                "tiền",
                "lương",
                "ngân hàng",
                "thanh toán",
                "chuyển khoản",
                "tiết kiệm",
                "thuế",
                "chi phí",
                "mua sắm",
                "điện",
                "nước",
            ],
        ),
        (
            TaskCategory::Health,
            &[
                "chạy bộ",
                "chay bo",
                "tập",
                "gym",
                "khám",
                "thuốc",
                "ngủ",
                "uống nước",
                "thể dục",
                "bơi",
                "yoga",
                "ăn uống",
                "bác sĩ",
                "sức khỏe",
            ],
        ),
        (
            TaskCategory::Family,
            &[
                "bố mẹ",
                "gia đình",
                "con",
                "vợ",
                "chồng",
                "tất niên",
                "tết",
                "sinh nhật",
                "kỷ niệm",
                "du lịch",
                "về quê",
                "nhà",
                "đón",
                "biếu",
            ],
        ),
        (
            TaskCategory::Personal,
            &[
                "đọc sách",
                "học",
                "dọn dẹp",
                "thư mục",
                "ảnh",
                "hộp thư",
                "sửa xe",
                "cắt tóc",
                "cá nhân",
                "giải trí",
                "ghi chú",
                "sắp xếp",
            ],
        ),
    ];

    let mut best_cat = TaskCategory::Personal;
    let mut best_score = 0usize;
    for &(cat, kws) in category_rules {
        let score = kws.iter().filter(|kw| lower.contains(**kw)).count();
        if score > best_score {
            best_score = score;
            best_cat = cat;
        }
    }

    let has_any = |kws: &[&str]| kws.iter().any(|kw| lower.contains(kw));
    let is_urgent = has_any(&[
        "gấp",
        "gap",
        "khẩn",
        "hạn chót",
        "deadline",
        "hôm nay",
        "sáng mai",
        "báo cáo",
        "họp",
        "trình bày",
        "khách hàng",
        "sếp",
        "quản lý",
        "nộp",
    ]);
    let is_waiting = has_any(&[
        "chờ",
        "nhờ",
        "nhắc",
        "duyệt",
        "phối hợp",
        "gửi anh",
        "gửi chị",
    ]);
    let is_low = has_any(&[
        "không gấp",
        "dọn dẹp",
        "sắp xếp",
        "thư mục cũ",
        "hộp thư cũ",
        "rảnh",
        "tùy chọn",
    ]);
    let is_someday = existing_tags.iter().any(|t| t == "someday")
        || has_any(&["sau này", "dịp tết", "du lịch", "khi nào rảnh"]);

    let priority = if is_urgent {
        Priority::P1
    } else if is_low {
        Priority::P4
    } else if is_waiting {
        Priority::P3
    } else {
        Priority::P2
    };

    let quadrant = if is_someday {
        Quadrant::Someday
    } else if is_waiting {
        Quadrant::Delegate
    } else {
        match priority {
            Priority::P1 => Quadrant::DoNow,
            Priority::P4 => Quadrant::Eliminate,
            Priority::P3 => Quadrant::Delegate,
            Priority::P2 => Quadrant::Schedule,
        }
    };

    let waiting_for_person = if is_waiting {
        extract_waiting_person(title)
    } else {
        None
    };

    let estimate_minutes = if has_any(&[
        "gọi",
        "nhắn",
        "chuyển khoản",
        "đóng tiền",
        "uống thuốc",
        "gửi mail",
        "xác nhận",
    ]) {
        15
    } else if has_any(&["chạy bộ", "tập", "đọc sách", "mua sắm", "hóa đơn", "khám"])
    {
        30
    } else if has_any(&[
        "báo cáo",
        "slide",
        "kế hoạch",
        "họp",
        "tổng hợp",
        "dự trù",
        "hợp đồng",
    ]) {
        90
    } else {
        45
    };

    // Chi goi y toi da 1 the ngan gon khi nguoi dung chua gan the nao (tranh nhieu tag trung lap voi Nhom & P1)
    let suggested_tags = if !existing_tags.is_empty() {
        Vec::new()
    } else if is_waiting {
        vec!["phoi-hop".to_string()]
    } else {
        let base_tag = match best_cat {
            TaskCategory::Work => "congviec",
            TaskCategory::Finance => "taichinh",
            TaskCategory::Health => "suckhoe",
            TaskCategory::Family => "giadinh",
            TaskCategory::Personal => "canhan",
        };
        vec![base_tag.to_string()]
    };

    AutoClassifiedTask {
        category: best_cat,
        priority,
        quadrant,
        estimate_minutes,
        waiting_for_person,
        suggested_tags,
    }
}

fn extract_waiting_person(title: &str) -> Option<String> {
    let words: Vec<&str> = title.split_whitespace().collect();
    for (idx, word) in words.iter().enumerate() {
        let low = word.to_lowercase();
        if matches!(low.as_str(), "chờ" | "nhờ" | "nhắc") {
            let mut next = idx + 1;
            if let Some(hon) = words.get(next) {
                let h = hon.to_lowercase();
                if matches!(h.as_str(), "anh" | "chị" | "bạn" | "em" | "cô" | "chú") {
                    next += 1;
                }
            }
            if let Some(name) = words.get(next) {
                let cleaned = name.trim_matches(|c: char| !c.is_alphabetic());
                if !cleaned.is_empty() {
                    return Some(cleaned.to_string());
                }
            }
        }
    }
    None
}

pub fn parse_quick_syntax(raw_input: &str) -> ParsedQuickTask {
    let mut title_parts: Vec<&str> = Vec::new();
    let mut priority: Option<Priority> = None;
    let mut milestone_hint: Option<String> = None;
    let mut estimate_minutes: Option<i32> = None;
    let mut tags: Vec<String> = Vec::new();

    for token in raw_input.split_whitespace() {
        if let Some(p_raw) = token.strip_prefix('!') {
            if let Ok(parsed) = Priority::parse(p_raw) {
                priority = Some(parsed);
                continue;
            }
        }

        if let Some(m_raw) = token.strip_prefix('@') {
            if !m_raw.is_empty() && milestone_hint.is_none() {
                milestone_hint = Some(m_raw.replace('_', " "));
                continue;
            }
        }

        if let Some(est_raw) = token.strip_prefix('~') {
            if let Some(mins) = parse_duration_minutes(est_raw) {
                estimate_minutes = Some(mins);
                continue;
            }
        }

        if let Some(tag_raw) = token.strip_prefix('#') {
            let cleaned = tag_raw.trim().to_lowercase();
            if !cleaned.is_empty() && !tags.contains(&cleaned) {
                tags.push(cleaned);
                continue;
            }
        }

        title_parts.push(token);
    }

    ParsedQuickTask {
        title: title_parts.join(" "),
        priority,
        milestone_hint,
        estimate_minutes,
        tags,
    }
}

fn parse_duration_minutes(raw: &str) -> Option<i32> {
    let lower = raw.trim().to_ascii_lowercase();
    if let Some(num) = lower.strip_suffix('m') {
        return num.parse::<i32>().ok();
    }
    if let Some(num) = lower.strip_suffix('h') {
        return num.parse::<i32>().ok().and_then(|h| h.checked_mul(60));
    }
    lower.parse::<i32>().ok()
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    // Traceability: FR-002, W1, TC-003
    #[test]
    fn parses_priority_milestone_duration_and_tags_accurately() {
        let parsed = parse_quick_syntax("Viết spec !P1 @Release_v0.1 ~45m #docs #backend");
        assert_eq!(parsed.title, "Viết spec");
        assert_eq!(parsed.priority, Some(Priority::P1));
        assert_eq!(parsed.milestone_hint.as_deref(), Some("Release v0.1"));
        assert_eq!(parsed.estimate_minutes, Some(45));
        assert_eq!(parsed.tags, vec!["docs".to_string(), "backend".to_string()]);
    }

    #[test]
    fn supports_hour_duration_token() {
        let parsed = parse_quick_syntax("Deep work ~2h !p2");
        assert_eq!(parsed.title, "Deep work");
        assert_eq!(parsed.estimate_minutes, Some(120));
        assert_eq!(parsed.priority, Some(Priority::P2));
    }

    #[test]
    fn auto_classifies_everyday_vietnamese_tasks_accurately() {
        let bill = auto_classify_task("Đóng tiền điện nước tháng 12", &[]);
        assert_eq!(bill.category, TaskCategory::Finance);
        assert_eq!(bill.priority, Priority::P2);
        assert_eq!(bill.estimate_minutes, 15);

        let waiting = auto_classify_task("Chờ chị Lan duyệt hợp đồng sự kiện", &[]);
        assert_eq!(waiting.quadrant, Quadrant::Delegate);
        assert_eq!(waiting.waiting_for_person.as_deref(), Some("Lan"));

        let run = auto_classify_task("Chạy bộ 30 phút công viên", &[]);
        assert_eq!(run.category, TaskCategory::Health);
        assert_eq!(run.estimate_minutes, 30);
    }
}

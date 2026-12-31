// Nap du lieu khoi tao that trai deu 10 ngay vao SQLite DB 1 lan duy nhat qua Public ModuleApi (khong fix cung o giao dien)
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::json;

use planflow_building_blocks_domain::DomainResult;
use planflow_milestones_application::CreateMilestoneRequest;
use planflow_tasks_application::{ManualUpdateTaskRequest, QuickCaptureRequest};

use crate::state::AppState;

const STARTER_SEED_FLAG_KEY: &str = "starter_seed_v3_student4_applied";
const WORKSPACE_EXTRAS_BLOB_KEY: &str = "planflow_workspace_extras_v2";
const VN_UTC_OFFSET_SECS: i64 = 7 * 3600;
const SECS_PER_DAY: i64 = 86_400;

#[derive(Debug, Clone, Serialize)]
pub struct SeedStarterResult {
    pub milestones_created: usize,
    pub tasks_created: usize,
    pub review_created: bool,
    pub extras_seeded: bool,
}

struct TaskSeedSpec<'a> {
    day_offset: Option<i64>,
    raw_input: &'a str,
    quadrant: &'a str,
    status: Option<&'a str>,
    is_mit: bool,
    milestone_idx: Option<usize>,
    timebox_start_min: Option<i32>,
    waiting_for: Option<&'a str>,
}

// Chay tu dong dung 1 lan khi DB chua tung duoc nap du lieu 10 ngay (ton trong thao tac sua/xoa cua nguoi dung)
pub fn ensure_starter_seed(state: &AppState) -> DomainResult<bool> {
    if state
        .settings
        .get_workspace_blob(STARTER_SEED_FLAG_KEY)?
        .is_some()
    {
        return Ok(false);
    }

    let today = today_vn_iso();
    let _ = seed_starter_data_for_date(state, &today)?;
    Ok(true)
}

// Nap bo du lieu doi song hang ngay that trong 10 ngay lien tiep (today - 2 .. today + 7) vao SQLite
pub fn seed_starter_data_for_date(
    state: &AppState,
    base_date: &str,
) -> DomainResult<SeedStarterResult> {
    let base_days = parse_iso_to_unix_days(base_date).unwrap_or_else(today_vn_unix_days);
    let date_at = |offset: i64| format_unix_days_iso(base_days + offset);
    let today = date_at(0);

    // 1. Tao 4 Moc quan trong phu hop sinh vien nam 4 trong bang milestones
    let m1 = state.milestones.create_milestone(CreateMilestoneRequest {
        title: "Nộp bản thảo Chương 1–3 Đồ án tốt nghiệp".to_string(),
        kind: "deadline".to_string(),
        target_date: date_at(3),
        is_lunar: Some(false),
        color_hex: Some("#c96442".to_string()),
    })?;
    let m2 = state.milestones.create_milestone(CreateMilestoneRequest {
        title: "Hoàn thiện CV & nộp hồ sơ thực tập".to_string(),
        kind: "okr".to_string(),
        target_date: date_at(7),
        is_lunar: Some(false),
        color_hex: Some("#4f93d2".to_string()),
    })?;
    let m3 = state.milestones.create_milestone(CreateMilestoneRequest {
        title: "Chạy bộ 50km & luyện tiếng Anh mỗi ngày".to_string(),
        kind: "learning".to_string(),
        target_date: date_at(18),
        is_lunar: Some(false),
        color_hex: Some("#2f9e66".to_string()),
    })?;
    let m4 = state.milestones.create_milestone(CreateMilestoneRequest {
        title: "Về quê nghỉ lễ cùng gia đình".to_string(),
        kind: "annual".to_string(),
        target_date: date_at(5),
        is_lunar: Some(false),
        color_hex: Some("#d98a3c".to_string()),
    })?;
    let milestone_ids = [m1.id, m2.id, m3.id, m4.id];

    // 2. Tao 30 cong viec doi song sinh vien nam 4 trai deu 10 ngay (today - 2 .. today + 7) + De sau
    let specs: &[TaskSeedSpec<'_>] = &[
        // Ngay -2 (da hoan thanh)
        TaskSeedSpec {
            day_offset: Some(-2),
            raw_input: "Chốt đề cương Chương 1 đồ án và gửi thầy Tuấn góp ý !P1 ~60m #doan",
            quadrant: "do_now",
            status: Some("done"),
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(540),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(-2),
            raw_input: "Đóng tiền phòng trọ và tiền điện nước tháng này ~20m #taichinh",
            quadrant: "schedule",
            status: Some("done"),
            is_mit: false,
            milestone_idx: None,
            timebox_start_min: Some(840),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(-2),
            raw_input: "Chạy bộ nhẹ 3km ở công viên gần khu trọ ~30m #suckhoe",
            quadrant: "schedule",
            status: Some("done"),
            is_mit: false,
            milestone_idx: Some(2),
            timebox_start_min: Some(1050),
            waiting_for: None,
        },
        // Ngay -1 (2 viec xong + 2 viec chua xong de test nut Doi viec hom qua)
        TaskSeedSpec {
            day_offset: Some(-1),
            raw_input: "Viết xong phần Cơ sở lý thuyết Chương 1 Đồ án !P1 ~90m #doan",
            quadrant: "do_now",
            status: Some("done"),
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(570),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(-1),
            raw_input: "Gọi điện hỏi thăm bố mẹ và hỏi lịch về quê cuối tuần ~20m #giadinh",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(3),
            timebox_start_min: Some(660),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(-1),
            raw_input: "Chuyển tiền quỹ lớp và chia tiền ăn cùng nhóm ~15m #taichinh",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: None,
            timebox_start_min: Some(900),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(-1),
            raw_input: "Luyện nghe tiếng Anh 1 bài ngắn trước khi ngủ ~25m #canhan",
            quadrant: "schedule",
            status: Some("done"),
            is_mit: false,
            milestone_idx: Some(2),
            timebox_start_min: None,
            waiting_for: None,
        },
        // Hom nay (0): 6 viec (3 MIT, 1 dang lam, 1 da xong, 1 cho ban Nam, 5 Timebox)
        TaskSeedSpec {
            day_offset: Some(0),
            raw_input: "Hoàn thiện Chương 2 Đồ án tốt nghiệp trước buổi gặp thầy !P1 ~90m #doan #quantrong",
            quadrant: "do_now",
            status: Some("in_progress"),
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(540),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(0),
            raw_input: "Chuẩn bị slide tiến độ cho buổi họp nhóm đồ án sáng mai ~90m #hop #doan",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(660),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(0),
            raw_input: "Chờ bạn Nam gửi slide phần demo để ghép chung bài nhóm ~30m #phoi-hop",
            quadrant: "delegate",
            status: None,
            is_mit: false,
            milestone_idx: Some(0),
            timebox_start_min: Some(840),
            waiting_for: Some("Nam"),
        },
        TaskSeedSpec {
            day_offset: Some(0),
            raw_input: "Ghi lại chi tiêu sinh viên tuần này và tính tiền ăn còn lại ~30m #taichinh",
            quadrant: "schedule",
            status: Some("done"),
            is_mit: true,
            milestone_idx: None,
            timebox_start_min: Some(930),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(0),
            raw_input: "Chạy bộ 4km ở công viên sau giờ học ~35m #suckhoe",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(2),
            timebox_start_min: Some(1050),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(0),
            raw_input: "Dọn gọn ảnh cũ trong điện thoại và thư mục tài liệu môn học ~45m #dondep",
            quadrant: "eliminate",
            status: None,
            is_mit: false,
            milestone_idx: None,
            timebox_start_min: None,
            waiting_for: None,
        },
        // Ngay +1
        TaskSeedSpec {
            day_offset: Some(1),
            raw_input: "Họp nhóm đồ án tốt nghiệp và tổng duyệt slide với thầy Tuấn !P1 ~90m #hop #quantrong",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(540),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(1),
            raw_input: "Chờ bạn Linh gửi lại phần tổng hợp khảo sát người dùng ~30m #phoi-hop",
            quadrant: "delegate",
            status: None,
            is_mit: false,
            milestone_idx: Some(0),
            timebox_start_min: Some(840),
            waiting_for: Some("Linh"),
        },
        TaskSeedSpec {
            day_offset: Some(1),
            raw_input: "Đi siêu thị mua đồ nấu cơm tuần và chuẩn bị bữa tối ~50m #canhan",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: None,
            timebox_start_min: Some(1080),
            waiting_for: None,
        },
        // Ngay +2
        TaskSeedSpec {
            day_offset: Some(2),
            raw_input: "Sửa lại báo cáo Chương 1–3 theo góp ý của thầy hướng dẫn !P1 ~90m #doan",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(540),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(2),
            raw_input: "Chỉnh lại CV 1 trang và cập nhật dự án nổi bật lên GitHub ~60m #thuctap",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(1),
            timebox_start_min: Some(840),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(2),
            raw_input: "Chạy bền 5km sáng sớm và giãn cơ ~45m #suckhoe",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(2),
            timebox_start_min: Some(480),
            waiting_for: None,
        },
        // Ngay +3 (Han Moc 1)
        TaskSeedSpec {
            day_offset: Some(3),
            raw_input: "Nộp bản thảo Chương 1–3 Đồ án tốt nghiệp lên hệ thống trường !P1 ~60m #doan #quantrong",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(540),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(3),
            raw_input: "Đặt vé xe về quê và mua ít quà nhỏ cho bố mẹ ~35m #giadinh",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(3),
            timebox_start_min: Some(900),
            waiting_for: None,
        },
        // Ngay +4
        TaskSeedSpec {
            day_offset: Some(4),
            raw_input: "Gửi CV ứng tuyển thực tập tới 3 công ty phù hợp ~60m #thuctap",
            quadrant: "schedule",
            status: None,
            is_mit: true,
            milestone_idx: Some(1),
            timebox_start_min: Some(600),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(4),
            raw_input: "Dọn phòng trọ, giặt đồ và sắp gọn lại bàn học ~45m #canhan",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: None,
            timebox_start_min: Some(960),
            waiting_for: None,
        },
        // Ngay +5 (Han Moc 4)
        TaskSeedSpec {
            day_offset: Some(5),
            raw_input: "Thu xếp đồ đạc về quê ăn cơm cuối tuần cùng gia đình ~90m #giadinh",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(3),
            timebox_start_min: Some(960),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(5),
            raw_input: "Chạy bộ sáng 5km quanh hồ ~45m #suckhoe",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(2),
            timebox_start_min: Some(480),
            waiting_for: None,
        },
        // Ngay +6
        TaskSeedSpec {
            day_offset: Some(6),
            raw_input: "Ôn lại 10 câu hỏi phỏng vấn thực tập thường gặp ~60m #thuctap",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(1),
            timebox_start_min: Some(600),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(6),
            raw_input: "Họp online nhanh với nhóm đồ án chốt lịch thử nghiệm tuần sau !P1 ~60m #hop #doan",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(0),
            timebox_start_min: Some(840),
            waiting_for: None,
        },
        // Ngay +7 (Han Moc 2)
        TaskSeedSpec {
            day_offset: Some(7),
            raw_input: "Hoàn tất nộp đợt hồ sơ thực tập và theo dõi email phản hồi !P1 ~60m #thuctap #quantrong",
            quadrant: "do_now",
            status: None,
            is_mit: true,
            milestone_idx: Some(1),
            timebox_start_min: Some(570),
            waiting_for: None,
        },
        TaskSeedSpec {
            day_offset: Some(7),
            raw_input: "Tổng kết quãng đường chạy bộ tuần và ôn 30 từ vựng tiếng Anh ~35m #suckhoe",
            quadrant: "schedule",
            status: None,
            is_mit: false,
            milestone_idx: Some(2),
            timebox_start_min: Some(1050),
            waiting_for: None,
        },
        // De sau (Someday)
        TaskSeedSpec {
            day_offset: None,
            raw_input: "Lên kế hoạch chụp ảnh kỷ yếu và đi chơi ngắn ngày cùng nhóm bạn ~60m #canhan",
            quadrant: "someday",
            status: None,
            is_mit: false,
            milestone_idx: None,
            timebox_start_min: None,
            waiting_for: None,
        },
    ];

    let mut tasks_created = 0usize;
    for spec in specs {
        let planned_date = spec.day_offset.map(date_at);
        let created = state.tasks.quick_capture(QuickCaptureRequest {
            raw_input: spec.raw_input.to_string(),
            planned_date: planned_date.clone(),
            default_quadrant: Some(spec.quadrant.to_string()),
            auto_classify: Some(true),
        })?;

        let want_mit = if spec.is_mit {
            if let Some(ref day) = planned_date {
                let existing_mits = state
                    .tasks
                    .list_by_day(day)?
                    .iter()
                    .filter(|item| item.is_mit)
                    .count();
                existing_mits < 3
            } else {
                false
            }
        } else {
            false
        };

        let needs_update = spec.status.is_some()
            || want_mit
            || spec.milestone_idx.is_some()
            || spec.timebox_start_min.is_some()
            || spec.waiting_for.is_some();

        if needs_update {
            state.tasks.manual_update(ManualUpdateTaskRequest {
                id: created.id,
                status: spec.status.map(ToString::to_string),
                is_mit: want_mit.then_some(true),
                milestone_id: spec
                    .milestone_idx
                    .and_then(|idx| milestone_ids.get(idx).cloned())
                    .map(Some),
                timebox_start_min: spec.timebox_start_min.map(Some),
                waiting_for_person: spec.waiting_for.map(|p| Some(p.to_string())),
                ..ManualUpdateTaskRequest::default()
            })?;
        }
        tasks_created += 1;
    }

    // 3. Chay 1 luot AI danh gia tai ngay that luu vao ai_reviews & ai_suggestions
    let review_created = state.ai_review.run_daily_review(&today).is_ok();

    // 4. Nap/bo sung 10 danh dau lich + ghi chu + thoi quen vao workspace_blobs (khong ghi de ghi chu rieng cua nguoi dung)
    let extras_seeded = seed_or_enrich_workspace_extras(state, base_days)?;

    // 5. Ghi co da nap starter seed 10 ngay vao DB de khong tu dong nap lai sau khi nguoi dung tu sua/xoa
    let marker_json = json!({
        "version": 2,
        "days": 10,
        "seeded_date": today,
    })
    .to_string();
    state
        .settings
        .set_workspace_blob(STARTER_SEED_FLAG_KEY, &marker_json)?;

    Ok(SeedStarterResult {
        milestones_created: milestone_ids.len(),
        tasks_created,
        review_created,
        extras_seeded,
    })
}

fn seed_or_enrich_workspace_extras(state: &AppState, base_days: i64) -> DomainResult<bool> {
    let starter_val = build_starter_extras_value(base_days);
    let existing = state
        .settings
        .get_workspace_blob(WORKSPACE_EXTRAS_BLOB_KEY)?;

    let Some(raw) = existing else {
        state
            .settings
            .set_workspace_blob(WORKSPACE_EXTRAS_BLOB_KEY, &starter_val.to_string())?;
        return Ok(true);
    };

    // Neu blob cu chi co <= 4 danh dau lich mac dinh, bo sung them cac moc lich 10 ngay ma giu nguyen ghi chu cua nguoi dung
    if let Ok(mut parsed) = serde_json::from_str::<serde_json::Value>(&raw) {
        let current_len = parsed
            .get("calMarkers")
            .and_then(serde_json::Value::as_array)
            .map_or(0, Vec::len);
        if current_len <= 4 {
            if let Some(new_markers) = starter_val.get("calMarkers").cloned() {
                parsed["calMarkers"] = new_markers;
                state
                    .settings
                    .set_workspace_blob(WORKSPACE_EXTRAS_BLOB_KEY, &parsed.to_string())?;
                return Ok(true);
            }
        }
    }

    Ok(false)
}

fn build_starter_extras_value(base_days: i64) -> serde_json::Value {
    let d = |offset: i64| format_unix_days_iso(base_days + offset);
    let today_vi = format_vi_date(&d(0));
    let d_minus2_vi = format_vi_date(&d(-2));
    let d_minus1_vi = format_vi_date(&d(-1));

    json!({
        "calMarkers": [
            { "id": "mk-01", "date": d(-2), "time": "09:00", "title": "Gửi đề cương Chương 1 cho thầy Tuấn", "category": "Học tập", "color": "#c96442", "note": "Đã gửi qua email trường" },
            { "id": "mk-02", "date": d(-1), "time": "16:30", "title": "Hoàn thành Cơ sở lý thuyết Chương 1", "category": "Học tập", "color": "#4f93d2", "note": "Đạt 12 trang đầu" },
            { "id": "mk-03", "date": d(0),  "time": "10:30", "title": "Trao đổi nhanh tiến độ nhóm đồ án", "category": "Lịch hẹn", "color": "#c96442", "note": "Ghép slide cùng Nam và Linh" },
            { "id": "mk-04", "date": d(1),  "time": "09:00", "title": "Họp nhóm đồ án & gặp thầy Tuấn", "category": "Mốc quan trọng", "color": "#e05a5a", "note": "Phòng bộ môn tầng 3" },
            { "id": "mk-05", "date": d(2),  "time": "07:00", "title": "Chạy bền 5km sáng sớm ở công viên", "category": "Sức khỏe", "color": "#2f9e66", "note": "Giữ thói quen vận động" },
            { "id": "mk-06", "date": d(3),  "time": "17:00", "title": "Hạn chót nộp bản thảo Chương 1–3 Đồ án", "category": "Mốc quan trọng", "color": "#e05a5a", "note": "Nộp file PDF lên cổng sinh viên" },
            { "id": "mk-07", "date": d(4),  "time": "10:00", "title": "Gửi CV thực tập tới 3 công ty", "category": "Lịch hẹn", "color": "#4f93d2", "note": "Đính kèm link GitHub" },
            { "id": "mk-08", "date": d(5),  "time": "18:00", "title": "Về quê ăn cơm cuối tuần cùng gia đình", "category": "Cá nhân", "color": "#d98a3c", "note": "Đã đặt vé xe từ thứ 6" },
            { "id": "mk-09", "date": d(6),  "time": "14:00", "title": "Họp online nhóm đồ án chốt lịch test", "category": "Lịch hẹn", "color": "#4f93d2", "note": "Google Meet 60 phút" },
            { "id": "mk-10", "date": d(7),  "time": "09:30", "title": "Chốt đợt nộp hồ sơ thực tập kỳ cuối", "category": "Mốc quan trọng", "color": "#c96442", "note": "Kiểm tra email mời phỏng vấn" }
        ],
        "notes": [
            {
                "id": "n-1",
                "paper": "lavender",
                "title": format!("Nhật ký hôm nay — {today_vi}"),
                "path": ["Trang chủ", "Học tập", "Nhật ký", "Hôm nay"],
                "date": d(0),
                "kind": "daily",
                "body": "Sáng nay ưu tiên viết xong Chương 2 đồ án tốt nghiệp trước 11:00 rồi xem lại [[Biên bản họp nhóm Đồ án tốt nghiệp]]. Giữ 3 việc trọng tâm (MIT), nhắc bạn Nam gửi slide demo trước 15:00, chiều chạy bộ 30 phút và rà [[Checklist chuẩn bị CV & Thực tập]].",
                "html": "<p><i>\"Sáng nay ưu tiên viết xong <b>Chương 2 Đồ án tốt nghiệp</b> trước <b>11:00</b>, sau đó rà lại [[Biên bản họp nhóm Đồ án tốt nghiệp]] trước buổi gặp thầy.\"</i></p><ul><li>Giữ đúng <b>3 việc trọng tâm (MIT)</b>, không để việc lặt vặt làm phân tâm.</li><li>Nhắc <b>bạn Nam</b> gửi phần slide demo trước <b>15:00</b> để kịp ghép bài.</li><li>Chiều chạy bộ 30 phút cho đỡ mỏi lưng và xem lại [[Checklist chuẩn bị CV & Thực tập]].</li></ul>",
                "attachments": [],
                "recordings": []
            },
            {
                "id": "n-2",
                "paper": "cream",
                "title": "Biên bản họp nhóm Đồ án tốt nghiệp",
                "path": ["Trang chủ", "Học tập", "Đồ án", "Biên bản họp"],
                "date": d(0),
                "kind": "meeting",
                "body": "Họp nhóm đồ án (mình, Nam, Linh) cùng thầy Tuấn hướng dẫn: chốt nộp bản thảo Chương 1-3 trước 17:00 ngày 03/01. Mình làm phần phân tích hệ thống và ghép báo cáo, Nam làm slide demo chạy thử, Linh hoàn thiện phần khảo sát người dùng gửi trước tối mai. Hẹn họp lại 09:00 sáng mai để tổng duyệt.",
                "html": "<p>Họp nhóm đồ án (<b>mình, Nam, Linh</b>) cùng <b>thầy Tuấn</b> hướng dẫn:</p><ul><li><b>Mốc chốt:</b> Nộp bản thảo Chương 1–3 trước <b>17:00</b> lên hệ thống trường.</li><li><b>Phân công:</b> Mình hoàn thiện Chương 2 &amp; ghép báo cáo; <b>Nam</b> làm slide demo; <b>Linh</b> tổng hợp khảo sát người dùng gửi trước tối mai.</li><li><b>Buổi hẹn tiếp theo:</b> <b>09:00</b> sáng mai họp nhóm tổng duyệt slide.</li></ul>",
                "attachments": [],
                "recordings": []
            },
            {
                "id": "n-3",
                "paper": "mint",
                "title": "Checklist chuẩn bị CV & Thực tập",
                "path": ["Trang chủ", "Cá nhân", "Thực tập", "Chuẩn bị"],
                "date": d(0),
                "kind": "study",
                "body": "Rút gọn CV trong 1 trang A4, dọn gọn dự án nổi bật trên GitHub, ôn 10 câu hỏi phỏng vấn cơ bản và giữ chi tiêu sinh viên gọn gàng trong tháng.",
                "html": "<ul><li>Rút gọn CV trong <b>1 trang A4</b>, nêu rõ vai trò trong đồ án tốt nghiệp.</li><li>Dọn gọn 2–3 dự án tâm đắc trên GitHub kèm ảnh chụp màn hình và README dễ hiểu.</li><li>Ôn trước câu giới thiệu bản thân (2 phút) và 10 câu hỏi phỏng vấn cơ bản.</li><li>Giữ ngân sách sinh viên gọn gàng, đi ngủ trước <b>23:30</b>.</li></ul>",
                "attachments": [],
                "recordings": []
            }
        ],
        "readingList": [
            { "title": "Đề cương & cấu trúc Chương 1–3 Đồ án", "url": "tailieusinhvien.vn", "status": "Đang đọc", "noteId": "n-1" },
            { "title": "Slide báo cáo tiến độ & mẫu biên bản họp nhóm", "url": "docs.google.com/presentation", "status": "Đang đọc", "noteId": "n-2" },
            { "title": "Hướng dẫn viết CV sinh viên năm 4 gọn trong 1 trang A4", "url": "careerviet.vn/cv-tips", "status": "Đã đọc", "noteId": "n-3" },
            { "title": "30 câu hỏi phỏng vấn thực tập sinh phổ biến", "url": "interviewguide.dev", "status": "Chưa đọc", "noteId": "n-3" }
        ],
        "habits": [
            { "id": "h-1", "name": "Tập trung làm đồ án 2h sáng", "days": [1,1,1,0,1,1,1,1,1,0,1,1,1,1,0,1,1,1,1,1,0,1,1,1,1,1,1,0,1,1,1,1,1,0,1] },
            { "id": "h-2", "name": "Chạy bộ / Vận động 30 phút", "days": [1,0,1,1,1,0,1,1,0,1,1,1,1,0,1,1,0,1,1,1,1,0,1,1,0,1,1,1,1,0,1,1,1,1,1] },
            { "id": "h-3", "name": "Đi ngủ trước 23:30", "days": [0,1,0,1,0,1,1,0,1,0,1,0,1,1,0,1,0,1,0,1,1,0,1,0,1,0,1,1,0,1,0,1,0,1,1] },
            { "id": "h-4", "name": "Học tiếng Anh 20 phút buổi tối", "days": [1,1,0,1,1,1,0,1,1,1,0,1,1,1,1,0,1,1,1,0,1,1,1,0,1,1,1,0,1,1,1,0,1,1,1] }
        ],
        "wins": [
            { "date": today_vi, "text": "Được thầy Tuấn duyệt xong đề cương Chương 1 Đồ án tốt nghiệp." },
            { "date": d_minus1_vi, "text": "Duy trì đều đặn chuỗi tự nấu cơm và chạy bộ 10 ngày liên tiếp." },
            { "date": d_minus2_vi, "text": "Quản lý tốt chi tiêu sinh viên, tiết kiệm dư được 1,5 triệu trong tháng." }
        ],
        "mood": "great",
        "energy": 4,
        "xp": 420,
        "tokensUsed": 1240,
        "radar": {
            "Học tập": 86,
            "Sức khỏe": 76,
            "Thực tập": 78,
            "Tài chính": 74,
            "Gia đình": 84
        },
        "aiChat": [
            {
                "role": "ai",
                "text": "Chào bạn! Dữ liệu mẫu 10 ngày cho sinh viên năm 4 (đồ án, họp nhóm, thực tập & sinh hoạt hàng ngày) đã sẵn sàng trong SQLite. Bấm 'Đánh giá' hoặc hỏi mình bất cứ điều gì nhé!"
            }
        ]
    })
}

fn today_vn_unix_days() -> i64 {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| i64::try_from(d.as_secs()).ok())
        .unwrap_or(0);
    (secs + VN_UTC_OFFSET_SECS).div_euclid(SECS_PER_DAY)
}

fn today_vn_iso() -> String {
    format_unix_days_iso(today_vn_unix_days())
}

// Cong thuc Howard Hinnant chuyen ngay Unix sang lich Gregorian chinh xac (khong can crate ngoai)
fn format_unix_days_iso(unix_days: i64) -> String {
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

fn parse_iso_to_unix_days(iso: &str) -> Option<i64> {
    let mut parts = iso.split('-');
    let y: i64 = parts.next()?.parse().ok()?;
    let m: i64 = parts.next()?.parse().ok()?;
    let d: i64 = parts.next()?.parse().ok()?;
    if parts.next().is_some() || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y_adj = y - i64::from(m <= 2);
    let era = if y_adj >= 0 { y_adj } else { y_adj - 399 } / 400;
    let yoe = y_adj - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + doe - 719_468)
}

fn format_vi_date(iso: &str) -> String {
    let parts: Vec<&str> = iso.split('-').collect();
    if parts.len() == 3 {
        format!("{}/{}/{}", parts[2], parts[1], parts[0])
    } else {
        iso.to_string()
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use std::collections::HashSet;

    use super::*;
    use planflow_building_blocks_sqlite::SharedSqliteDb;

    #[test]
    fn iso_date_offset_handles_year_end_and_leap_year() {
        let dec31 = parse_iso_to_unix_days("2026-12-31").unwrap();
        assert_eq!(format_unix_days_iso(dec31), "2026-12-31");
        assert_eq!(format_unix_days_iso(dec31 + 1), "2027-01-01");
        assert_eq!(format_unix_days_iso(dec31 - 1), "2026-12-30");

        let feb28_leap = parse_iso_to_unix_days("2028-02-28").unwrap();
        assert_eq!(format_unix_days_iso(feb28_leap + 1), "2028-02-29");
        assert_eq!(format_unix_days_iso(feb28_leap + 2), "2028-03-01");
    }

    #[test]
    fn ensure_starter_seed_populates_ten_days_once_and_respects_user_deletions() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let state = AppState::from_db(db);

        // Lan dau mo DB trong -> nap du 10 ngay (4 moc, 30 viec, 10 danh dau lich)
        let seeded_first = ensure_starter_seed(&state).unwrap();
        assert!(seeded_first);

        let tasks = state.tasks.list_week().unwrap();
        let milestones = state.milestones.list_milestones().unwrap();
        assert_eq!(milestones.len(), 4);
        assert_eq!(tasks.len(), 30);

        let distinct_days: HashSet<String> = tasks
            .iter()
            .filter_map(|t| t.planned_date.clone())
            .collect();
        assert_eq!(distinct_days.len(), 10);

        let extras_raw = state
            .settings
            .get_workspace_blob(WORKSPACE_EXTRAS_BLOB_KEY)
            .unwrap()
            .unwrap();
        let extras_json: serde_json::Value = serde_json::from_str(&extras_raw).unwrap();
        assert_eq!(extras_json["calMarkers"].as_array().unwrap().len(), 10);

        // Nguoi dung xoa sach cong viec va moc trong SQLite
        for task in &tasks {
            state.tasks.soft_delete(&task.id).unwrap();
        }
        for ms in &milestones {
            state.milestones.soft_delete_milestone(&ms.id).unwrap();
        }
        assert_eq!(state.tasks.list_week().unwrap().len(), 0);
        assert_eq!(state.milestones.list_milestones().unwrap().len(), 0);

        // Mo lai app lan 2 -> KHONG tu dong nap lai du lieu mau da xoa (khong fix cung)
        let seeded_second = ensure_starter_seed(&state).unwrap();
        assert!(!seeded_second);
        assert_eq!(state.tasks.list_week().unwrap().len(), 0);
        assert_eq!(state.milestones.list_milestones().unwrap().len(), 0);

        // Goi thu cong nap mau 2 lan lien tiep cung 1 ngay -> khong bao gio vo BR-001 (<= 3 MIT)
        let first_manual = seed_starter_data_for_date(&state, "2026-12-31").unwrap();
        let second_manual = seed_starter_data_for_date(&state, "2026-12-31").unwrap();
        assert_eq!(first_manual.tasks_created, 30);
        assert_eq!(second_manual.tasks_created, 30);
        let mit_count = state
            .tasks
            .list_by_day("2026-12-31")
            .unwrap()
            .iter()
            .filter(|t| t.is_mit)
            .count();
        assert_eq!(mit_count, 3);
    }
}

# Kiến trúc & Thiết kế Chi tiết Phần mềm: PlanFlow

- **Tham chiếu Đặc tả:** `FEAT-001` ([0001-planflow-core-spec.md](specs/0001-planflow-core-spec.md))
- **Tham chiếu UI/UX:** [UI_UX_DESIGN_SPEC.md](UI_UX_DESIGN_SPEC.md)
- **ADR liên quan:** [ADR-0001](adr/0001-rust-tauri-v2-clean-modular-monolith.md), [ADR-0002](adr/0002-local-first-sync-ready-sqlite-and-dpapi.md), [ADR-0003](adr/0003-ai-provider-trait-manual-override-lock-and-token-guard.md)
- **Cập nhật lần cuối:** 2026-12-30

---

## 1. Các Góc nhìn Kiến trúc (C4 Model)

### 1.1. C4 Level 1 — System Context Diagram

```mermaid
flowchart LR
    User["Nguoi dung Windows"] -- "UI / Phim tat / Giong noi" --> App["PlanFlow Desktop (Rust + Tauri v2)"]
    App -- "Doc/Ghi SQLite WAL & Snapshot" --> LocalDB[("planflow.db & Backups")]
    App -- "Dong bo Markdown 2 chieu (.md) & Tep dinh kem" --> Files["Thu muc Local (Markdown / Attachments / PDF / .ics)"]
    App -- "Ma hoa API Key (DPAPI) / Tray / Toast" --> WinOS["Windows OS APIs"]
    App -- "HTTPS tuy chon (chi khi kich hoat AI)" --> LLM["LLM Providers (Gemini / OpenAI / OpenRouter / Ollama)"]
```

### 1.2. C4 Level 2 — Container Diagram

```mermaid
flowchart TB
    subgraph DesktopApp ["PlanFlow.exe (Tauri v2 Desktop Process)"]
        subgraph WebView ["Frontend WebView2 (React 19 + TypeScript + Tailwind + Motion)"]
            MainWin["Main Window (6 Trang + Slide-Over ST3)"]
            SpotWin["Spotlight Window (Q1 Ctrl+Shift+Space)"]
            PomoWin["Floating Pomodoro Widget (ZM3 56px)"]
            Store["Client UI State (Zustand + i18n VI/EN)"]
        end

        subgraph TauriHost ["src-tauri (Thin Composition Root)"]
            IPC["Typed Tauri Commands & Event Emitter"]
            Tray["Silent System Tray (SP3) & Global Hotkeys"]
            Sched["Background Scheduler (08:00 Daily Note, Toast X2, 14d Snapshot)"]
        end

        subgraph RustCore ["Rust Cargo Workspace (Clean Architecture + Modular Monolith)"]
            BB["building_blocks/domain (DomainError, Clock - 0 external crates)"]
            BBSql["building_blocks/sqlite (SharedSqliteDb WAL + Migrations - Infra only)"]
            Mods["6 Vertical Modules: tasks | notes | milestones | habits | ai_review | settings_backup"]
        end
    end

    MainWin --> Store
    SpotWin --> Store
    PomoWin --> Store
    Store -- "invoke() / listen()" --> IPC
    IPC --> Mods
    Tray --> IPC
    Sched --> Mods
    Mods --> BB
    Mods -- "rusqlite (bundled, WAL)" --> SQLite[("planflow.db")]
```

### 1.3. C4 Level 3 — Bản đồ 6 Rust Vertical Modules & Dependency Rule

Mọi module nằm dưới `crates/modules/<module>/{domain, application, infrastructure}` với biên giới được kiểm định tự động trong `tests/architecture_tests/`:

| Module | Bounded Context | Bảng SQLite sở hữu | Public Provided Interface |
|---|---|---|---|
| `tasks` | Công việc Ngày/Tuần, MITs, Eisenhower 2×2, Waiting For `WA1`, `#someday`, Pomodoro, Manual Override Lock `BR-002` | `work_items`, `tags`, `work_item_tags`, `pomodoro_sessions` | `TasksModuleApi` |
| `notes` | Ghi chú Block, `[[Backlinks]]`, Reading List `BM1`, Đính kèm `AT1`, Daily Note `RT3`, Đồng bộ Markdown 2 chiều `X4` | `notes`, `note_links`, `attachments`, `reading_items` | `NotesModuleApi` |
| `milestones` | 4 loại Mốc, Tiến độ, Luật lặp `X3`, Âm lịch UTC+7 `AL1`, Timeline `V2`, Nhập/Xuất `.ics` `Y2` | `milestones`, `recurrence_rules` | `MilestonesModuleApi` |
| `habits` | Thói quen Heatmap 5 tuần `H3`, Cảm xúc `J1` & Năng lượng, XP/Huy hiệu `G3`, Tường Chiến Thắng `WJ1`, Radar `LF1` | `habits`, `habit_logs`, `mood_logs`, `win_entries`, `user_xp_ledger` | `HabitsModuleApi` |
| `ai_review` | Strict Mentor `TN3`, chấm điểm `0..100`, đề xuất 1-click, `BP1` Back-Planner, tách bước `X5`, Token Guard `CS1`, `AiCompletionProvider` + Heuristic offline | `ai_reviews`, `ai_suggestions`, `ai_token_usage`, `ai_chat_messages` | `AiReviewModuleApi` |
| `settings_backup` | Theme `M1`/`NG1`/`W6`, Ngôn ngữ VI/EN, DPAPI Keystore, Auto-snapshot 14d, Thùng rác 30d, `.planflow.zip` `BK3`, Xuất PDF A4 `PD2` | `app_settings`, `backup_history`, `schema_migrations` | `SettingsBackupModuleApi` |

```mermaid
flowchart TB
    Host["src-tauri (Composition Root)"] --> AppLayer["<module>_application"]
    Host --> InfraLayer["<module>_infrastructure"]
    InfraLayer --> AppLayer
    InfraLayer --> DomLayer["<module>_domain"]
    AppLayer --> DomLayer
    DomLayer --> BBDom["building_blocks/domain (0 external crates)"]
    AiApp["ai_review_application"] -. "chi goi qua trait" .-> TasksApi["TasksModuleApi / MilestonesModuleApi"]
```

---

## 2. Biểu đồ Hành vi & Cấu trúc UML

### 2.1. Sequence Diagram — Chạy AI Review & Áp dụng 1-Click tôn trọng `BR-002` (`UC-003`)

```mermaid
sequenceDiagram
    autonumber
    actor User as Nguoi dung
    participant UI as React AI Drawer (SC1)
    participant IPC as Tauri Command
    participant AiSvc as AiReviewService
    participant TasksApi as TasksModuleApi
    participant Guard as TokenGuard (CS1)
    participant Prov as AiCompletionProvider
    participant Heur as RustHeuristicEngine

    User->>UI: Bam "AI Danh gia"
    UI->>IPC: invoke("run_daily_ai_review", { date })
    IPC->>AiSvc: review_day(date)
    AiSvc->>TasksApi: list_work_items_for_day(date)
    TasksApi-->>AiSvc: Vec<WorkItemDto> (kem manual_override_mask)
    AiSvc->>Guard: check_budget(provider, estimated_tokens)
    alt Co mang + Co API Key + Con ngan sach token
        Guard-->>AiSvc: Allowed
        AiSvc->>Prov: complete(strict_mentor_prompt)
        Prov-->>AiSvc: RawReviewJson + usage_tokens
        AiSvc->>Guard: record_usage(usage_tokens)
    else Offline / Khong Key / Vuot ngan sach (BR-003)
        Guard-->>AiSvc: FallbackToHeuristic
        AiSvc->>Heur: evaluate(work_items, milestones)
        Heur-->>AiSvc: HeuristicReviewResult
    end
    AiSvc->>AiSvc: Loc & danh dau truong bi khoa BR-002 (khong tu ghi de)
    AiSvc-->>IPC: DomainResult<AiReviewDto>
    IPC-->>UI: 200 OK (Score 0..100 + Suggestions)
    User->>UI: Bam "Ap dung 1-click" tren de xuat S1
    UI->>IPC: invoke("apply_ai_suggestion", { suggestion_id })
    IPC->>TasksApi: apply_confirmed_suggestion(S1)
    TasksApi-->>UI: Updated WorkItemDto
```

### 2.2. Sequence Diagram — Ghi nhanh Toàn cục Spotlight (`UC-008`)

```mermaid
sequenceDiagram
    autonumber
    actor User as Nguoi dung Windows
    participant Tray as Tauri Global Hotkey
    participant Spot as Spotlight Window (Q1)
    participant IPC as Tauri Command
    participant TasksSvc as TasksService
    participant DB as SQLite (planflow.db)

    User->>Tray: Nhan Ctrl+Shift+Space
    Tray->>Spot: show() & focus_input()
    User->>Spot: Go "!P1 @Release_v0.1 ~60m Viet test" + Enter
    Spot->>IPC: invoke("quick_capture_task", { raw_input })
    IPC->>TasksSvc: create_from_quick_syntax(raw_input)
    TasksSvc->>DB: INSERT work_items (inbox/day)
    DB-->>TasksSvc: OK
    TasksSvc-->>IPC: WorkItemDto
    IPC-->>Spot: emit("planflow://work-item-changed") & hide()
```

### 2.3. State Machine Diagram — Vòng đời `WorkItem` & `Milestone`

```mermaid
stateDiagram-v2
    [*] --> Todo : create()
    Todo --> InProgress : start()
    InProgress --> Todo : pause()
    Todo --> Done : complete()
    InProgress --> Done : complete()
    Done --> Todo : reopen()
    Todo --> Archived : archive()
    Done --> Archived : archive()
    Todo --> Deleted : soft_delete() [BR-004]
    InProgress --> Deleted : soft_delete() [BR-004]
    Done --> Deleted : soft_delete() [BR-004]
    Deleted --> Todo : restore_within_30d()
    Deleted --> [*] : purge_after_30d()
```

---

## 3. Mô hình Dữ liệu (SQLite ERD — Sync-Ready từ Ngày đầu)

Mọi bảng nghiệp vụ dùng khóa chính `TEXT` chuẩn **UUID v4** và mang bộ 3 cột đồng bộ (`created_at_utc`, `updated_at_utc`, `deleted_at_utc`) để hỗ trợ đồng bộ đa thiết bị sau này mà không thay đổi khóa chính:

```mermaid
erDiagram
    MILESTONES ||--o{ WORK_ITEMS : "groups"
    WORK_ITEMS ||--o{ POMODORO_SESSIONS : "tracks"
    NOTES ||--o{ NOTE_LINKS : "source"
    NOTES ||--o{ NOTE_LINKS : "target"
    NOTES ||--o{ ATTACHMENTS : "owns"
    HABITS ||--o{ HABIT_LOGS : "records"
    AI_REVIEWS ||--o{ AI_SUGGESTIONS : "proposes"

    MILESTONES {
        text id PK
        text title
        text kind "deadline|annual|okr|learning"
        text target_date "YYYY-MM-DD"
        int is_lunar
        text color_hex
        text status "planned|active|at_risk|completed|missed"
        int progress_pct
        int created_at_utc
        int updated_at_utc
        int deleted_at_utc
    }

    WORK_ITEMS {
        text id PK
        text milestone_id FK
        text title
        text description_md
        text status "todo|in_progress|done|archived"
        text priority "P1|P2|P3|P4"
        text quadrant "do_now|schedule|delegate|eliminate|someday|inbox"
        int is_mit
        int estimate_minutes
        text planned_date "YYYY-MM-DD"
        int timebox_start_min
        text waiting_for_person
        int waiting_since_utc
        int manual_override_mask "bitmask BR-002"
        int created_at_utc
        int updated_at_utc
        int deleted_at_utc
    }

    POMODORO_SESSIONS {
        text id PK
        text work_item_id FK
        int planned_minutes
        int actual_minutes
        int completed
        int started_at_utc
        int ended_at_utc
    }

    NOTES {
        text id PK
        text parent_id FK
        text title
        text body_md
        text note_kind "general|daily|reading_note"
        text daily_date "YYYY-MM-DD"
        text external_md_path
        text content_hash
        int created_at_utc
        int updated_at_utc
        int deleted_at_utc
    }

    NOTE_LINKS {
        text source_note_id PK
        text target_note_id PK
        int created_at_utc
    }

    ATTACHMENTS {
        text id PK
        text note_id FK
        text file_name
        text mime_type
        int size_bytes
        text relative_path
        int created_at_utc
    }

    HABITS {
        text id PK
        text name
        text life_area "work|health|learning|finance|personal"
        text color_hex
        int target_per_week
        int created_at_utc
        int updated_at_utc
        int deleted_at_utc
    }

    HABIT_LOGS {
        text id PK
        text habit_id FK
        text log_date "YYYY-MM-DD"
        int done
        int updated_at_utc
    }

    MOOD_LOGS {
        text id PK
        text log_date "YYYY-MM-DD"
        int mood_level "1..5"
        int energy_level "1..5"
        text short_note
        int updated_at_utc
    }

    AI_REVIEWS {
        text id PK
        text scope_kind "day|week|milestone"
        text scope_key
        text provider "heuristic|gemini|openai|openrouter|ollama"
        int score_0_100
        text summary_md
        int created_at_utc
    }

    AI_SUGGESTIONS {
        text id PK
        text review_id FK
        text target_work_item_id
        text action_kind
        text payload_json
        int respects_manual_lock
        int applied_at_utc
    }

    AI_TOKEN_USAGE {
        text id PK
        text provider
        text model_name
        int prompt_tokens
        int completion_tokens
        real estimated_usd
        int created_at_utc
    }
```

### Quy ước Bitmask Khóa Sửa Tay (`work_items.manual_override_mask`, `BR-002`)
- `Bit 0 (1)`: Khóa `priority`
- `Bit 1 (2)`: Khóa `quadrant`
- `Bit 2 (4)`: Khóa `estimate_minutes`
- `Bit 3 (8)`: Khóa `planned_date` / `timebox_start_min`
- `Bit 4 (16)`: Khóa `status`

### Chiến lược Index & Migration
- **Indexes trọng tâm:** `idx_work_items_planned_date(planned_date, deleted_at_utc)`, `idx_work_items_quadrant(quadrant, deleted_at_utc)`, `idx_work_items_milestone(milestone_id)`, `idx_notes_daily_date(daily_date)`, `idx_habit_logs_habit_date(habit_id, log_date)` (UNIQUE).
- **Migration tiến thuận:** Quản lý tập trung bằng bảng `schema_migrations(version INTEGER PRIMARY KEY, applied_at_utc INTEGER NOT NULL)`; không sửa ngược migration đã phát hành.

---

## 4. Hợp đồng Giao tiếp Tauri IPC (`src-tauri` ↔ React)

Mọi Tauri Command trả về `Result<T, ApiError>`, trong đó `ApiError` được ánh xạ 1–1 từ `DomainError`:

```json
{
  "code": "TASKS_MANUAL_LOCK_ACTIVE",
  "message": "Priority is locked by manual override.",
  "kind": "Conflict"
}
```

| Nhóm Command | Các lệnh IPC chính (`invoke`) | Sự kiện đẩy về UI (`listen`) |
|---|---|---|
| **Tasks & Timebox** | `tasks_list_by_day`, `tasks_list_week`, `tasks_count_yesterday_unfinished`, `tasks_quick_capture`, `tasks_manual_update`, `tasks_unlock_field`, `tasks_soft_delete`, `tasks_restore`, `tasks_rollover_yesterday` *(hỗ trợ `target_date` tùy chọn)* | `planflow:data-updated` |
| **Milestones & Calendar** | `milestones_list`, `milestones_create`, `milestones_update`, `milestones_soft_delete` | `planflow:data-updated` |
| **AI Brain & Learning** | `ai_chat` *(nhận `page_context`, trả `actions[]` + `follow_ups[]`)*, `ai_run_daily_review`, `ai_get_latest_review`, `ai_apply_suggestion`, `ai_rewrite_note`, `ai_transcribe_audio`, `ai_plan_milestone`, `ai_reclassify_task`, `ai_get_config`, `ai_save_config`, `ai_set_api_key`, `ai_clear_api_key`, `ai_test_connection`, `ai_get_token_usage`, `ai_list_learning_examples`, `ai_add_learning_example`, `ai_delete_learning_example` | — |
| **Meetings & One Tab Bridge** | `meeting_list_windows`, `meeting_list_screens`, `meeting_get_status`, `meeting_start_app_recording` *(nhận `hwnd` cho FFmpeg `gfxcapture`)*, `meeting_start_screen_recording`, `meeting_stop_app_recording`, `meeting_stop_tab_recording`, `meeting_set_include_mic`, `meeting_process_recording`, `meeting_reprocess_record`, `meeting_list_records`, `meeting_rename_record`, `meeting_delete_record`, `meeting_export_docx`, `meeting_get_media_url`, `meeting_get_extension_info`, `meeting_open_extension_folder` | `planflow:meeting-tab-uploaded` |
| **Converter & Donut Overlay** | `converter_get_engines`, `converter_convert_file`, `converter_extract_document`, `converter_fetch_url_image`, `converter_open_in_explorer`, `donut_hide`, `donut_set_busy` | `planflow:donut-show` |
| **Settings, Workspace & Backup** | `settings_get`, `settings_update`, `workspace_get_blob`, `workspace_set_blob`, `workspace_seed_starter_data`, `desktop_get_prefs`, `desktop_save_prefs`, `desktop_send_test_notification`, `quick_capture_hide`, `quick_capture_notify_saved`, `trash_list`, `trash_restore_task`, `trash_purge_task`, `trash_restore_milestone`, `trash_purge_milestone`, `backup_list_snapshots`, `backup_create_snapshot_now`, `backup_import_json`, `open_external_url` | — |

> **Ghi chú lưu trữ `workspace_blobs` & Bảo mật Key:**
> - `planflow_workspace_extras_v2`: lưu Ghi chú, Nhật ký, Link tham khảo, Lịch đánh dấu và lịch sử chat **Bộ não PlanFlow** (được `ai_review_application` đọc trực tiếp qua `SettingsModuleApi::get_workspace_blob`).
> - `planflow_meetings_v1`: lưu danh sách biên bản họp, quyết định chính, action items và transcript bóc băng.
> - API Key của Gemini / OpenAI được lưu trong **Windows Credential Manager** qua crate `keyring` (không lưu trong SQLite hoặc file backup JSON).
> - `ai_connection_config` hỗ trợ cờ `persona_v2_migrated` để tự động chuyển 1 lần từ `strict_mentor` sang `companion_mentor` và tôn trọng mọi lần chọn lại thủ công sau đó.

---

## 5. Đặc tả Kiểm thử (`TC-001` – `TC-020`)

| Mã TC | Cấp độ | Ánh xạ | Kịch bản kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|
| `TC-001` | Architecture | `NFR-006`, `ADR-0001` | Quét toàn bộ `Cargo.toml` trong `crates/` | `*_domain` có 0 crate ngoài; `*_application` không có `rusqlite`/`tauri`/`reqwest`; không ghép chéo module |
| `TC-002` | Unit | `FR-001`, `BR-001` | Tạo `WorkItem` tiêu đề rỗng hoặc `estimate_minutes = 0` / `2000` | Trả `DomainError::Validation` đúng mã lỗi |
| `TC-003` | Unit | `FR-002` | Phân tích chuỗi `"Viết spec !P1 @v0.1 ~45m #docs"` | Tách chính xác `priority=P1`, `milestone=v0.1`, `estimate=45`, `tag=docs` |
| `TC-004` | Unit | `BR-002`, `UC-002` | Người dùng sửa tay `priority` → AI cố ghi đè trực tiếp | Bật bit `1` trong `manual_override_mask`; ghi đè tự động bị từ chối với `Conflict` |
| `TC-005` | Unit | `BR-002`, `UC-003` | Người dùng bấm "Áp dụng 1-click" cho đề xuất AI | Cập nhật thành công và ghi `applied_at_utc` |
| `TC-006` | Integration | `FR-001`, `NFR-004` | Lưu, cập nhật, lọc theo ngày trên `planflow.db` in-memory | Đọc lại đúng 100%, migration chạy idempotent |
| `TC-007` | Unit | `FR-004`, `UC-004` | Lọc việc Ủy thác gắn `@Minh` sau 4 ngày | Trả đúng danh sách `WA1` kèm số ngày chờ `= 4` |
| `TC-008` | Unit | `FR-006`, `AL1` | Chuyển đổi ngày Dương lịch sang Âm lịch Việt Nam UTC+7 (gồm tháng nhuận & Tết) | Khớp chính xác bảng lịch Việt Nam |
| `TC-009` | Integration | `FR-006`, `Y2` | Xuất Mốc & công việc ra `.ics` rồi đọc lại | File `.ics` hợp lệ chuẩn RFC 5545, không mất tiêu đề tiếng Việt UTF-8 |
| `TC-010` | Integration | `FR-008`, `LK1` | Lưu ghi chú chứa `[[Ghi chú B]]` | Tự cập nhật `note_links`, truy vấn Backlinks của B trả về A |
| `TC-011` | Integration | `FR-008`, `X4` | Đồng bộ Markdown 2 chiều khi sửa file `.md` ngoài app | Cập nhật nội dung vào SQLite và bảo toàn frontmatter `id` |
| `TC-012` | Unit | `FR-009`, `BR-003` | Chạy `RustHeuristicEngine` với tải `540m` và Mốc còn 2 ngày | Trả điểm `< 70/100`, gợi ý cắt `P4` và cảnh báo Mốc `at_risk` trong `< 20ms` |
| `TC-013` | Unit | `FR-009`, `CS1` | Vượt hạn mức token ngày trong `TokenGuard` | Chặn gọi HTTP ra ngoài và fallback về Heuristic |
| `TC-014` | Integration | `FR-002`, `UC-008` | Gọi command `tasks_quick_capture` từ Spotlight | Lưu vào `Inbox` với `UUID v4` và phát sự kiện đồng bộ UI |
| `TC-015` | Unit | `FR-005`, `BR-001` | Gắn cờ `MIT` cho việc thứ 4 trong cùng 1 ngày | Trả `Validation("TASKS_MIT_LIMIT_EXCEEDED")` |
| `TC-016` | Integration | `FR-011`, `H3` | Ghi nhận 35 ngày `habit_logs` | Truy vấn Heatmap 5 tuần trả đủ lưới không bị lệch múi giờ |
| `TC-017` | Integration | `FR-010`, `W2` | Hoàn tất phiên Pomodoro `25m` | Lưu `pomodoro_sessions` và cộng dồn thời gian Deep Work trên Dashboard |
| `TC-018` | Integration | `FR-015`, `BR-004` | Xóa mềm `WorkItem` rồi khôi phục từ Thùng rác | Ẩn khi xóa mềm, hiện lại nguyên vẹn kèm liên kết Mốc sau khi khôi phục |
| `TC-019` | Integration | `FR-015`, `BK3` | Xuất `.planflow.zip` và nhập lại vào thư mục mới | Khôi phục nguyên vẹn DB + tệp đính kèm; kiểm chứng gói zip **không** chứa API key |
| `TC-020` | Integration | `NFR-003`, `ADR-0002` | Lưu và đọc lại API key qua Windows DPAPI adapter | Dữ liệu lưu trên đĩa không chứa plaintext key; giải mã đúng trên cùng tài khoản Windows |

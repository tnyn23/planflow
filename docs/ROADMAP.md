# Lộ trình Phát hành: PlanFlow (`v0.1` → `v0.4`)

Lộ trình chia sản phẩm thành **4 mốc phát hành tăng dần** — mỗi mốc đều tạo ra phiên bản `PlanFlow.exe` chạy thật, vượt qua toàn bộ Quality Gates (`cargo fmt`, `cargo clippy -- -D warnings`, `cargo test --workspace`, `npm run typecheck`, `npm run build`, `/ponytail-review`).

---

## Mốc `v0.1` — Lõi Công việc, Kế hoạch Ngày/Tuần & AI Heuristic Offline (MVP Chạy Thật) — *Đã triển khai*

**Mục tiêu:** Dùng được PlanFlow ngay hằng ngày trên Windows để ghi việc, lên kế hoạch Ngày/Tuần, khóa sửa tay và nhận đánh giá tải làm việc hoàn toàn offline.

- **Backend Rust:**
  - Khởi tạo Cargo Workspace từ `templates/rust-clean-modular/` với `building_blocks/domain`, `tasks`, `milestones` (cơ bản), `ai_review` (`RustHeuristicEngine`), `settings_backup` (cơ bản) và `tests/architecture_tests/`.
  - Migration SQLite v1 (`work_items`, `milestones`, `ai_reviews`, `ai_suggestions`, `app_settings`, `schema_migrations`).
  - Hoàn thiện luật nghiệp vụ `BR-001` (validation + MIT limit) và `BR-002` (bitmask `manual_override_mask` + Áp dụng 1-click).
  - Bộ phân tích cú pháp nhập nhanh `W1` (`!P1 @Mốc ~60m #tag`).
- **Frontend & Tauri v2:**
  - Khung cửa sổ `WN2` Command-Center Header, thanh chuyển trang `U3`, nền sổ kẻ dòng `B4`, phông `F6`, bộ màu `M1` Ngày & `NG1` Đêm (`Y4` tự chuyển `19:00`), bộ icon **Solar Bold Duotone** (`0%` Emoji).
  - 3 màn hình lõi: **Kế hoạch Ngày (`N1` + `DS3` + `W1/W3/W5` + `WR1`)**, **Tuần Eisenhower 2×2 (`WA1` + `PK2`)**, **Mốc cơ bản** + ngăn **AI Review (`SC1`)**.
  - Tích hợp sẵn các component nền: `IosSwitch (#SW2)`, `MessageBoxInput (#MB2)`, `SpringDatePicker (#431)`.
- **Tiêu chí thoát (Exit Criteria):** Chạy `npx tauri dev` mượt trên Windows; pass `TC-001`–`TC-007`, `TC-012`, `TC-015`.

---

## Mốc `v0.2` — Dashboard Buồng lái, Lịch Âm UTC+7, Timeline, Ghi chú + Ghi âm AI & AI Tự Phân loại — *Đã triển khai*

**Mục tiêu:** Hoàn thiện bức tranh tổng thể theo ngày/tháng và không gian ghi chú gắn chặt với công việc.

- **Backend Rust:**
  - Bổ sung module `notes` (`notes`, `note_links`, `attachments`, `reading_items`) và thuật toán chuyển đổi **Âm lịch Việt Nam UTC+7 (`AL1`)** + xuất/nhập `.ics` (`Y2`).
  - Lưu trữ `pomodoro_sessions` (`W2`) và thống kê Dashboard (`D2`).
- **Frontend:**
  - **Dashboard Buồng lái (`D2`)** với `MITs`, Card Stack 3D Mốc (`A3`), lịch mini và bộ chọn cảm xúc `MoodReactionPicker (J1)`.
  - **Trang Lịch (`L1` + `AL1`)** và **Timeline 2 tuần (`V2`)**.
  - **Trang Ghi chú Block (`K1`)** kèm Slash Menu `/`, `GlidingEditorToolbar (#076)`, `FloatingFormatToolbar (#437)`, `FoldingBreadcrumb (#415)`, `FileUploadDropzone (#432)` + Lightbox `AT1`, `[[Backlinks]]` (`LK1`), Reading List (`BM1`) + `RollingPagination (#449)`.
  - **Command Palette `Ctrl+K` (`P1`)** và **Pomodoro gắn thẻ (`W2`)** kèm âm thanh `SD2`.
- **Tiêu chí thoát:** Pass `TC-008`–`TC-010`, `TC-017`; đồng bộ 2 theme `M1`/`NG1` đạt chuẩn trên cả 6 màn hình.

---

## Mốc `v0.3` — AI LLM Đa Nhà Cung Cấp, Token Guard, Kho Key Windows & Tự học Cá Nhân Hóa — *Đã triển khai phần AI & Tự học*

**Mục tiêu:** Bật sức mạnh AI Strict Mentor trực tuyến an toàn (vẫn giữ fallback offline) và hoàn chỉnh luồng ghi chú ↔ file `.md`.

- **Backend Rust:**
  - Bảo mật API key bằng **Windows DPAPI** (`ADR-0002`, `TC-020`).
  - Triển khai `AiCompletionProvider` cho **Gemini**, **OpenAI / OpenRouter** và **Ollama local**, gắn **Token/Cost Guard (`CS1`)**.
  - Hoàn thiện **AI Chia Lộ Trình Ngược (`BP1`)**, **AI Tách bước nhỏ (`X5`)** và **Chat AI ngữ cảnh (`C1`)**.
  - Hoàn thiện **Đồng bộ Markdown 2 chiều (`X4`)** với thư mục local và **Tự sinh Daily Note `08:00` (`RT3`)**.
  - Hoàn thiện module `habits`: **Heatmap 5 tuần (`H3`)**, **XP/Huy hiệu (`G3`)**, **Radar 5 mảng cuộc sống (`LF1`)** và **Tường Chiến Thắng (`WJ1`)**.
  - Nhắc hạn Mốc bằng **Windows Toast (`X2`)** và luật lặp lại (`X3`).
- **Tiêu chí thoát:** Pass `TC-011`, `TC-013`, `TC-016`, `TC-020`; không có bất kỳ plaintext API key nào trên đĩa.

---

## Mốc `v0.4` — Power-User Windows Desktop, PDF Executive, Backup & Đóng gói `.msi`

**Mục tiêu:** Hoàn thiện trải nghiệm ứng dụng Desktop Windows thực chiến, an toàn dữ liệu tuyệt đối và sẵn sàng cài đặt dùng lâu dài.

- **Tính năng Desktop & Power-User:**
  - **Silent System Tray (`SP3`)** & bộ phím tắt chuẩn (`KY1`).
  - **Cửa sổ nổi Spotlight (`Q1` `Ctrl+Shift+Space`)** + nhập giọng nói Tiếng Việt (`VO3`).
  - **Widget Pomodoro luôn nổi `56px` tự nở khi rê (`ZM3`)**.
  - **Cài đặt Slide-Over (`ST3`)** + **Theme Studio (`W6` + `HsvColorPicker #479`)** + hoàn thiện Song ngữ **VI/EN**.
  - **Xuất PDF 1 trang A4 Executive (`PD2`)**.
  - **Sao lưu tự động 14 ngày + Thùng rác 30 ngày + Xuất/Nhập `.planflow.zip` (`BK3`)**.
- **Đóng gói & Kiểm định cuối:**
  - Đóng gói bộ cài Windows (`PlanFlow.exe` / `.msi`) kèm icon `IC1`.
  - Pass toàn bộ `TC-001`–`TC-020`, kiểm định `prefers-reduced-motion`, rà soát `/ponytail-audit` & `/ponytail-debt`.

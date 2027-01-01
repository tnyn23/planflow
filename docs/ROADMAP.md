# Lộ trình Phát hành: PlanFlow (`v0.1` → `v0.7`)

Lộ trình chia sản phẩm thành các mốc phát hành tăng dần — mỗi mốc đều tạo ra phiên bản `PlanFlow.exe` chạy thật, vượt qua toàn bộ Quality Gates (`cargo fmt`, `cargo clippy -- -D warnings`, `cargo test --workspace`, `npm run typecheck`, `npm test`, `npm run build`).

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

## Mốc `v0.4` — Power-User Windows Desktop, PDF Executive, Backup & Đóng gói `.msi` — *Đã triển khai lõi tính năng*

**Mục tiêu:** Hoàn thiện trải nghiệm ứng dụng Desktop Windows thực chiến, an toàn dữ liệu tuyệt đối và sẵn sàng cài đặt dùng lâu dài.

- **Đã hoàn thành trong `v0.4`:**
  - **Thùng rác 30 ngày (`BK3`/`BR-004`)**: liệt kê, khôi phục, xóa vĩnh viễn và tự dọn quá hạn 30 ngày cho cả `work_items` và `milestones`.
  - **Snapshot SQLite tự động 14 ngày (`VACUUM INTO`) & Khôi phục JSON an toàn**: tự chụp bản sao lưu `planflow-YYYY-MM-DD.db` mỗi ngày khi mở app, giữ tối đa 14 bản, hỗ trợ `Chụp ngay` và khôi phục JSON mà **không đụng API Key**.
  - **AI Tách 3 bước nhỏ (`X5`)** ngay trên từng thẻ công việc (kế thừa ngày và mốc, tôn trọng Token Guard + fallback heuristic offline).
  - **Âm lịch Việt Nam UTC+7 chuẩn Hồ Ngọc Đức (`AL1`)** (đã kiểm chứng Tết 2025–2028) & **Xuất/Nhập lịch `.ics` RFC 5545 (`Y2`)**.
  - **Kéo-Thả Eisenhower 2×2 & Form inline `@NgườiLiênQuan` (`WA1`)**, gỡ/ghim Pomodoro ngay trên trục giờ Timebox.
  - **Ghi chú nâng cao (`K1`, `X4`, `RT3`, `BM1`)**: Slash menu `/ Khối`, Nhập/Xuất `.md` có YAML frontmatter, tự sinh `Nhật ký hôm nay` sau `08:00`, xóa ghi chú có Undo, phân trang thật Reading List (`#449`) + thêm/xóa tài liệu.
  - **Timeline Mốc 21 ngày thật (`V2`)**, form inline **Thói quen (`H3`)** & **Hũ Thành Tựu (`WJ1`)** kèm xuất tóm tắt CV `.md`.
  - **Bản in PDF A4 Executive (`PD2`)** (`@media print` ẩn khung app, in 1 trang A4 sắc nét).
  - **Cài đặt 4 tab (`ST3`)** (thêm tab `Dữ liệu` & thanh chỉnh quỹ thời gian/ngày), **Spotlight Mic giọng nói Tiếng Việt (`VO3`)**, **Pomodoro `25/15/5` (`ZM3`)**, và **Song ngữ `VI/EN`** (`src/lib/i18n.ts`).
  - **Bộ kiểm thử tự động Node 24 (`npm test`)** và CI pipeline (`.github/workflows/ci.yml`).
- **Còn lại tùy chọn cho phát hành công khai:** đóng gói bộ cài `.msi` bằng `npx tauri build`.

---

## Mốc `v0.5` — Tinh gọn Điều hướng (Hướng 1), Ghi nhanh toàn Windows (`G1`) & Thông báo Native (`G3`) — *Đã triển khai*

- **Tinh gọn còn 3 mục chính:** Lược bỏ trang `Mục tiêu` riêng (`MilestonesView.tsx`), giữ đúng `Tổng quan` · `Kế hoạch` (`Hôm nay`, `Tuần`, `Lịch & Mốc`, `Đang chờ`) · `Ghi chú` (+ `Cài đặt`). Quản lý Mốc hạn chót (thêm, sửa, xóa có Hoàn tác, đếm ngược, AI chia bước rải ngày) được tích hợp trực tiếp vào **Lịch**.
- **Ghi nhanh toàn Windows (`G1`):** Thêm **System Tray** chạy nền khi đóng cửa sổ chính (`minimize_to_tray`), phím tắt toàn cục `Alt+Shift+Space` (fallback `Ctrl+Shift+Space`), cửa sổ nổi `quick-capture` (`560×215`) cho phép lưu **Việc hôm nay** hoặc **Ghi chú nhanh** kèm đồng bộ tức thì qua event `planflow:data-updated`.
- **Thông báo nhắc việc Windows (`G3`):** Tích hợp `tauri-plugin-notification` và vòng lặp kiểm tra nền mỗi 60 giây trong Rust nhắc trước giờ Timebox (`5 / 10 / 15` phút) và Deadline mốc (sau `08:00` sáng, chống trùng lặp theo ngày), kèm nút `Gửi thử` trong Cài đặt.

---

## Mốc `v0.6` — Đổi định dạng Tài liệu Cục bộ (`Đổi file`) & AI tự đọc Word/Excel — *Đã triển khai*

- **Trang riêng `Đổi file` (`ConverterView` — Cách B):** 4 mục chính trên Sidebar (**Tổng quan · Kế hoạch · Ghi chú · Đổi file**), hàng đợi kéo-thả kiểu VERT hỗ trợ kéo thả trực tiếp từ Windows Explorer (`onDragDropEvent`), hiển thị trạng thái engine thật (`MS Word 16`, `MS Excel 16`, `MS PowerPoint 16`, `Rust Native`, `LibreOffice` dự phòng) và mở thẳng thư mục kết quả.
- **Lõi Rust (`src-tauri/src/converter.rs`):** Kết hợp crate thuần Rust (`image`, `calamine`, `rust_xlsxwriter`, `zip`, `base64`) + **MS Office COM** an toàn (truyền đường dẫn qua biến môi trường `PF_IN`/`PF_OUT`) + **FFmpeg** (ẩn cửa sổ CMD, gọi trực tiếp không qua shell) + đóng gói ảnh thành PDF 1.4, xuất `HTML5` / `EPUB` / `JSON`.
- **AI tự đọc tài liệu & Xuất Word trong Ghi chú:** Kéo thả `.docx` / `.xlsx` / `.xls` / `.ods` / `.csv` vào Ghi chú sẽ tự bóc nội dung gửi sang AI tóm tắt & trích đầu việc ở cột `Bản AI gợi ý`; thêm nút **Xuất Word (`.docx`)** ngay trên thanh đầu Ghi chú.
- **Vòng tròn Donut `Ctrl + Kéo` toàn Windows (Mức 2 — đầy đủ 4 nhóm kiểu Filee):** Thêm cửa sổ trong suốt không viền `donut-overlay` (`340×340`, `index.html?mode=donut`), luồng nền `src-tauri/src/donut_trigger.rs` dùng `device_query` phát hiện cử chỉ giữ `Ctrl + Kéo >= 22px` để hiện vòng tròn ngay tại con trỏ (kèm phím tắt `Alt+Shift+D` và công tắc bật/tắt trong Cài đặt & trang `Đổi file`). Hỗ trợ đầy đủ 4 nhóm: **Tài liệu** (`PDF`, `DOCX`, `HTML`, `TXT`, `MD`, `EPUB`, `CSV`, `XLSX`, `JSON`), **Ảnh/HEIC** (`PNG`, `JPG`, `JPG 70%`, `WEBP`, `BMP`, `ICO`, `TIFF`, `GIF`, `PDF`), **Video** (`MP4`, `MP4 720p`, `WEBM`, `MOV`, `MKV`, `AVI`, `GIF`, `MP3`) và **Âm thanh** (`MP3`, `WAV`, `M4A`, `OGG`, `FLAC`). Khi đang chuyển đổi, vòng ngoài tự thu gọn mượt mà để lại vòng tiến độ `%` → tick xanh lá và lưu file mới ngay cạnh file gốc.

---

## Mốc `v0.6.1` — Timebox Linh hoạt, Giao diện Tinh gọn (Bento 3E / Master-Detail / Converter 3B) & Bảo mật — *Đã triển khai*

- **Timebox thông minh & nhận diện ngày/giờ tiếng Việt:** tự phân tích thứ/ngày/giờ tự nhiên từ ghi chú và ô thêm việc, tách rõ việc có giờ vs việc chưa xếp giờ, chặn trùng giờ & trùng tiêu đề cùng ngày, bổ sung vạch giờ thời gian thực (`Now Line`).
- **Tinh gọn toàn hệ thống giao diện:**
  - **Tổng quan (Dashboard Bento 3E):** tập trung nhịp độ 7 ngày, cân bằng 5 mảng và mốc quan trọng (bỏ thả cảm xúc và chrome Lv/XP).
  - **Kế hoạch:** Lịch cách 5 (nhẹ nhàng, không còn nhập/xuất `.ics`), Tuần cách C, Hôm nay cách E (bỏ cảnh báo quá tải & banner đẩy khung).
  - **Ghi chú (Master-Detail):** dán nội dung sạch, link tham khảo đếm riêng theo từng ghi chú, xóa tag thừa trên task trùng nhóm màu.
  - **Đổi file (Converter 3B):** thanh 4 nhóm thông minh kèm hiệu ứng mượt hơn, gỡ bỏ thư viện `motion` không còn dùng và code chết.
- **Bảo mật & Đóng gói Windows:** bật Tauri CSP, chặn SSRF khi tải ảnh URL, chống Zip Bomb khi đọc DOCX, nâng cấp crate sạch RustSec (`rusqlite 0.44`, `calamine 0.41`, `rust_xlsxwriter 0.108`, `zip 9`), bật tùy chọn khởi động cùng Windows (`autostart`) và cấu hình release installer.

---

## Mốc `v0.7` — Họp & Bóc băng (`One Tab` / WASAPI / `gfxcapture` / Word) & Bộ não PlanFlow (`Người bạn & Người thầy`) — *Đã triển khai*

- **Họp & Bóc băng (`MeetingsView` — `Ghi phiên mới` & `Lưu trữ biên bản`):**
  - Ghi âm/video cô lập đúng 1 nguồn: **One Tab** (Extension Chrome/Edge kèm bridge cục bộ kiểm tra Origin/Header), **Cửa sổ ứng dụng** (WASAPI Process Loopback + FFmpeg `gfxcapture` khắc phục đen màn hình GPU), **Toàn màn hình** (đa màn hình kèm ảnh xem trước trực tiếp), **Tệp có sẵn**.
  - Thu kèm Mic song song qua WASAPI Mic và trộn tự động (`amix normalize=0`).
  - Bóc băng tiếng Việt có mốc thời gian, tóm tắt theo ngữ cảnh ngành/chỉ dẫn tùy chọn qua Gemini AI, xuất **Microsoft Word (`.docx` OOXML)** và lưu thành Ghi chú.
  - Điều hướng sidebar 2 mục con (`Ghi phiên mới` / `Lưu trữ biên bản`), pre-open SQLite `AppState` chống race condition khi khởi động.
- **Bộ não PlanFlow — Người bạn & Người thầy (`Ctrl+J`):**
  - Phong cách mặc định mới `companion_mentor` (tự động migrate 1 lần từ `strict_mentor`, vẫn giữ đủ 4 phong cách trong `Cài đặt → Dạy AI`).
  - Đọc trực tiếp dữ liệu toàn ứng dụng: Timebox + khoảng giờ trống (`08:00–22:00`), cân bằng 5 mảng tuần, Ghi chú đang mở/liên quan, Biên bản họp gần đây.
  - Trả về **hành động 1-click** có lớp kiểm chứng chặn AI bịa ID (`add_task`, `open_note`, `open_meeting`, `open_tab`) và **câu hỏi gợi mở tiếp nối**.
  - Giao diện 2 tab tách biệt **`Hội thoại`** / **`Nhìn lại ngày`** (1 vùng cuộn duy nhất, bỏ điểm số `xx/100`).
- **Dời việc tồn linh hoạt (`Rollover`):** chọn ngày đích bất kỳ khi dời 1 việc hoặc dời toàn bộ việc tồn chưa hoàn thành.

# Đặc tả Tính năng Cốt lõi: PlanFlow (`FEAT-001`)

- **Mã Đặc tả:** `FEAT-001`
- **Trạng thái:** Approved (Chốt tài liệu trước giai đoạn lập trình `v0.1`)
- **Chủ sở hữu:** Workspace Owner
- **Cập nhật lần cuối:** 2026-12-30
- **ADR liên quan:** `ADR-0001`, `ADR-0002`, `ADR-0003`
- **Tài liệu liên kết:** [ARCHITECTURE.md](../ARCHITECTURE.md), [UI_UX_DESIGN_SPEC.md](../UI_UX_DESIGN_SPEC.md), [ROADMAP.md](../ROADMAP.md)

---

## 1. Bối cảnh, Mục tiêu & Phạm vi

### Bài toán
Người dùng làm việc chuyên sâu trên Windows thường phải tách rời giữa công cụ ghi chú, lịch ngày/tuần, danh sách cột mốc dự án dài hạn và công cụ AI đánh giá mức độ ưu tiên. Việc rời rạc dữ liệu dẫn đến quá tải công việc trong ngày, bỏ sót các mốc quan trọng dài hạn, mất dữ liệu khi mất mạng và khó kiểm soát khi AI tự ý sắp xếp lại kế hoạch làm hỏng quyết định của con người.

### Mục tiêu (Goals)
- Xây dựng ứng dụng Desktop Windows bản địa (`PlanFlow.exe` / `.msi`) bằng **Rust + Tauri v2 + React 19**, nhẹ, khởi động nhanh và hoạt động **100% offline-first** trên SQLite cục bộ.
- Hợp nhất trọn vẹn 5 trụ cột công việc cá nhân: **Ghi chú Block & Đồng bộ Markdown 2 chiều**, **Kế hoạch Ngày (Timebox)**, **Kế hoạch Tuần (Eisenhower 2×2 + Đang chờ ai `@Person`)**, **Lịch & Mốc dài hạn (kèm Âm lịch UTC+7)** và **Thói quen / Cảm xúc / Tường Chiến Thắng**.
- Tích hợp **AI Review giọng Strict Mentor (`TN3`)** giúp chấm điểm kế hoạch, phát hiện quá tải/trễ mốc, chia lộ trình ngược từ Mốc (`BP1`) và tách bước nhỏ (`X5`) — nhưng **luôn ở chế độ gợi ý (suggest-only)** và khóa cứng mọi trường người dùng đã sửa tay (`BR-002`).
- Thiết kế schema SQLite **sync-ready** (`UUID v4`, `updated_at_utc`, `deleted_at_utc`) để sẵn sàng mở rộng đồng bộ đa thiết bị ở phiên bản tương lai mà không phá vỡ dữ liệu cũ.

### Ngoài Phạm vi (Non-Goals — Đã loại bỏ rõ ràng)
- Không tích hợp khóa mã PIN ứng dụng (`Y3`).
- Không làm chế độ Rescue Day (`PN0`) hay Freeze Mode đóng băng chuỗi (`VC0`).
- Không làm Decision Log riêng (`DC0`) và không làm tính năng đọc/theo dõi tiêu đề cửa sổ Windows (`BL0`).
- Không đóng gói giáo trình hay bản đồ học Rust vào trong sản phẩm (**PlanFlow** là phần mềm năng suất thuần túy).
- Không triển khai Cloud Sync server, cộng tác đa người dùng (multiplayer) hoặc ứng dụng Mobile trong phạm vi `v0.1`–`v0.4`.

---

## 2. Yêu cầu Hệ thống

### 2.1. Yêu cầu Chức năng (`FR`)

| Mã | Mô tả Yêu cầu | Độ ưu tiên | Mốc phát hành |
|---|---|---|---|
| `FR-001` | Hệ thống cho phép tạo, sửa trực tiếp (inline), đổi trạng thái (`Todo`, `InProgress`, `Done`, `Archived`), xóa mềm và kéo-thả sắp xếp công việc (`WorkItem`) với độ ưu tiên `P1..P4`, góc phần tư Eisenhower 2×2, thời lượng ước tính (`estimate_minutes`), nhãn màu (`T1`) và gắn Mốc. | Must | `v0.1` |
| `FR-002` | Hệ thống hỗ trợ nhập nhanh bằng cú pháp thông minh (`!P1 @Mốc ~60m #tag`) tại trang Ngày (`W1`), ô `MessageBox` (`PL2`) và cửa sổ Spotlight toàn cục `Ctrl+Shift+Space` (`Q1`) đẩy vào `Inbox (Y1)`. | Must | `v0.1` (`W1`), `v0.4` (`Q1`) |
| `FR-003` | Hệ thống cung cấp trang **Kế hoạch Ngày (`N1`)** gồm dải nhảy 7 ngày (`DS3`), thanh dung lượng tải ngày (`W3`), gợi ý dời việc dở hôm qua (`W5`), dải cảnh báo quá tải (`WR1`) và trục giờ Time-Blocking `08:00–20:00`. | Must | `v0.1` – `v0.2` |
| `FR-004` | Hệ thống cung cấp trang **Kế hoạch Tuần Eisenhower 2×2** (*Làm ngay • Lên lịch • Ủy thác • Loại bỏ*), bãi đậu `#someday` (`PK2`) và bộ lọc **Đang chờ phản hồi (`WA1`)** theo `@NgườiLiênQuan` kèm đếm số ngày chờ. | Must | `v0.1` – `v0.2` |
| `FR-005` | Hệ thống cung cấp **Dashboard Buồng lái đầu ngày (`D2`)** gồm 4 thẻ KPI, danh sách 1–3 việc quan trọng nhất (`MITs`), Xếp chồng thẻ Mốc 3D (`A3`), Biểu đồ Radar 5 mảng cuộc sống (`LF1`) và lối vào Tường Chiến Thắng (`WJ1`). | Must | `v0.2` |
| `FR-006` | Hệ thống cung cấp **Lịch Tháng (`L1`)** bắt đầu từ Thứ Hai kèm **Âm lịch Việt Nam UTC+7 (`AL1`)**, chế độ **Timeline dự án 2 tuần (`V2`)**, và nhập/xuất tệp lịch chuẩn `.ics` (`Y2`). | Must | `v0.2` |
| `FR-007` | Hệ thống quản lý **4 loại Mốc quan trọng** (*Deadline*, *Sự kiện lặp hằng năm*, *Mục tiêu OKR có mốc con*, *Mốc học tập*), hỗ trợ việc/mốc lặp lại (`X3`), thông báo Windows Toast nhắc hạn (`X2`) và **AI Chia Lộ Trình Ngược (`BP1`)**. | Must | `v0.1` (cơ bản), `v0.2`–`v0.3` |
| `FR-008` | Hệ thống cung cấp **Ghi chú Block (`K1`)** với Slash Menu dọc (`/`), thanh công cụ nổi (`#076`, `#437`), Breadcrumb gập (`#415`), liên kết 2 chiều `[[Backlinks]]` (`LK1`), đính kèm tệp/ảnh (`#432` + Lightbox `AT1`), kho Reading List (`BM1` + `#449`), tự sinh Daily Note lúc `08:00` (`RT3`) và **đồng bộ Markdown 2 chiều (`X4`)**. | Must | `v0.2` – `v0.3` |
| `FR-009` | Hệ thống cung cấp **Trợ lý AI Review & Chat (`C1`/`SC1`)** với giọng **Strict Mentor (`TN3`)**, chấm điểm cân bằng tải `0..100`, đề xuất điều chỉnh có nút **"Áp dụng 1-click"**, AI tách việc lớn thành bước nhỏ (`X5`), bộ đếm Token/Chi phí (`CS1`) và hỗ trợ đa nhà cung cấp (`Gemini`, `OpenAI/OpenRouter`, `Ollama`, và `Heuristic Rust offline`). | Must | `v0.1` (Heuristic), `v0.3` (LLM + Chat) |
| `FR-010` | Hệ thống cung cấp bộ đếm **Pomodoro** gắn trực tiếp trên thẻ công việc (`W2`), **Widget Pomodoro luôn nổi `56px` tự nở khi rê chuột (`Z2`/`ZM3`)** và âm thanh Crisp Pop `60ms` (`SD2`). | Should | `v0.2` (`W2`), `v0.4` (`ZM3`) |
| `FR-011` | Hệ thống theo dõi **Thói quen bằng Heatmap 5 tuần (`H3`)**, **5 mức Cảm xúc (`J1` `lvloper`) & Năng lượng 1–5**, **XP / Cấp độ / Huy hiệu (`G3`)** và **Tường Chiến Thắng (`WJ1`)** hỗ trợ xuất tóm tắt CV/Báo cáo. | Should | `v0.3` – `v0.4` |
| `FR-012` | Hệ thống hỗ trợ **xuất báo cáo PDF 1 trang A4 Executive (`PD2`)** tổng hợp tiến độ tuần/tháng, Mốc và điểm AI. | Should | `v0.4` |
| `FR-013` | Hệ thống chạy nền ở **Silent System Tray (`SP3`)**, hỗ trợ bộ phím tắt chuẩn (`KY1`) + Command Palette `Ctrl+K` (`P1`), và **nhập liệu giọng nói Tiếng Việt 2 chế độ (`VO3`)**. | Should | `v0.2` (`P1`), `v0.4` (`SP3`, `VO3`) |
| `FR-014` | Hệ thống cung cấp **Cài đặt Slide-Over (`ST3`)**, **Theme Studio (`W6` + `#479` HSV Color Picker)**, tự động chuyển `M1` Ngày ↔ `NG1` Đêm lúc `19:00` (`Y4`) và chuyển đổi ngôn ngữ **Tiếng Việt / English**. | Must | `v0.1` (nền), `v0.4` (full Studio) |
| `FR-015` | Hệ thống tự động tạo **snapshot SQLite 14 ngày**, giữ **Thùng rác 30 ngày** cho mục đã xóa mềm, và cho phép **xuất/nhập gói sao lưu `.planflow.zip` (`BK3`)** thông qua `#432` File Upload. | Must | `v0.4` |

### 2.2. Yêu cầu Phi chức năng (`NFR`)

| Mã | Nhóm | Chỉ tiêu đo lường được |
|---|---|---|
| `NFR-001` | Hiệu năng | Khởi động lạnh (cold start) trên Windows < `1.5s`; thao tác CRUD cục bộ (tạo/sửa/lọc việc, chuyển tab) phản hồi P95 < `50ms`; Heuristic AI Review chạy < `20ms` với 500 công việc. |
| `NFR-002` | Offline-First | 100% chức năng ghi chú, kế hoạch ngày/tuần, lịch âm, mốc, thói quen, Pomodoro và Heuristic AI hoạt động không cần Internet. |
| `NFR-003` | Bảo mật | API key của LLM mã hóa bằng **Windows DPAPI** (không lưu plaintext trong SQLite/JSON/Git); mọi truy vấn SQL dùng parameterized queries; không telemetry ngầm (`BR-006`). |
| `NFR-004` | Độ tin cậy & Toàn vẹn dữ liệu | SQLite chạy chế độ `WAL` + `PRAGMA foreign_keys = ON`; migration tiến thuận trong `schema_migrations`; tự backup snapshot 14 ngày và khôi phục `.planflow.zip` nguyên vẹn. |
| `NFR-005` | Khả năng truy cập & UI | Tuân thủ `UI_UX_DESIGN_SPEC.md`: độ tương phản đọc rõ trên cả `M1`/`NG1`, 0% Emoji UI, điều hướng bàn phím đầy đủ và tôn trọng `prefers-reduced-motion: reduce`. |
| `NFR-006` | Khả năng bảo trì & Mở rộng | Ranh giới 6 Rust modules kiểm định tự động bằng `tests/architecture_tests`; 0 cảnh báo Clippy (`-D warnings`); schema có sẵn `UUID v4`, `updated_at_utc`, `deleted_at_utc` để sẵn sàng đồng bộ tương lai. |

### 2.3. Luật Nghiệp vụ (`BR`)

| Mã | Luật nghiệp vụ | Hành vi khi vi phạm / kích hoạt |
|---|---|---|
| `BR-001` | Tiêu đề `WorkItem` không rỗng và `<= 200` ký tự; `estimate_minutes` nằm trong `[1, 1440]` (nếu có); mỗi ngày tối đa `3` việc được gắn cờ `MIT` (`is_mit = true`). | Trả về `DomainError::Validation` với mã lỗi rõ ràng (`TASKS_EMPTY_TITLE`, `TASKS_INVALID_ESTIMATE`, `TASKS_MIT_LIMIT_EXCEEDED`). |
| `BR-002` | **Manual Override Lock:** Khi người dùng chỉnh sửa tay trực tiếp `priority`, `quadrant`, `estimate_minutes`, hoặc `status`, bit tương ứng trong `manual_override_mask` được bật tự động. Mọi lượt AI Review / Heuristic sau đó **không được phép** tự ghi đè trường đang khóa; chỉ được sinh bản đề xuất (`AiSuggestion`) để người dùng chủ động bấm **"Áp dụng 1-click"** hoặc mở khóa tay. | Nếu nguồn AI cố ghi trực tiếp vào trường bị khóa, tầng Domain từ chối bằng `DomainError::Conflict("TASKS_MANUAL_LOCK_ACTIVE")`. |
| `BR-003` | **AI Suggest-Only & Token Guard (`CS1`):** Mọi gọi LLM ra ngoài chỉ xảy ra khi người dùng chủ động yêu cầu (hoặc khi bật tùy chọn Daily Briefing `08:00`), phải kiểm tra ngân sách token ngày/tháng trước khi gửi; nếu vượt ngưỡng, mất mạng hoặc chưa cấu hình API key, hệ thống **tự động chuyển êm sang Heuristic Engine thuần Rust** và thông báo rõ nguồn đánh giá. | Không crash; trả về kết quả đánh giá `source = "heuristic"` kèm cảnh báo mức sử dụng token. |
| `BR-004` | **Soft-Delete & Retention (`BK3`):** Mọi hành động xóa người dùng thực hiện trên `WorkItem`, `Milestone`, `Note` đều gán `deleted_at_utc` thay vì xóa vật lý ngay; hệ thống chỉ dọn vĩnh viễn sau `30` ngày (hoặc khi người dùng chủ động "Xóa vĩnh viễn" trong Thùng rác). | Bản ghi đã xóa mềm bị ẩn khỏi các truy vấn thường và có thể khôi phục nguyên trạng trong vòng 30 ngày. |
| `BR-005` | **Chuyển giao diện Ngày/Đêm (`Y4`):** Khi bật chế độ tự động, ứng dụng tự chuyển `M1` (`light`) sang `NG1` (`dark`) từ `19:00` đến `05:59` theo giờ máy; nếu người dùng khóa thủ công trong Theme Studio, trạng thái chọn tay được ưu tiên giữ nguyên. | Không ghi đè lựa chọn thủ công của người dùng cho đến khi bật lại công tắc tự động. |
| `BR-006` | **Quyền riêng tư tuyệt đối:** Không gửi dữ liệu công việc/ghi chú ra bất kỳ máy chủ nào ngoại trừ endpoint LLM do chính người dùng cấu hình và kích hoạt. | API key không bao giờ xuất hiện trong log, lỗi IPC hay gói xuất `.planflow.zip`. |

---

## 3. Đặc tả Ca Sử dụng (`UC`) & Tiêu chí Nghiệm thu

### `UC-001`: Tạo & Lập Kế hoạch Công việc Hằng ngày (Gõ tự nhiên / Inline)
- **Tác nhân chính:** Người dùng cá nhân.
- **Tiền điều kiện:** Ứng dụng PlanFlow đang mở tại trang Kế hoạch Ngày (`N1`) hoặc Dashboard (`D2`).
- **Hậu điều kiện:** Công việc mới lưu vào SQLite (`work_items`), xuất hiện trên danh sách ngày và cập nhật thanh dung lượng `W3`.
- **Luồng chính:**
  1. Người dùng nhập `"Thiết kế ERD SQLite !P1 @Release_v0.1 ~90m #backend"` vào ô nhập nhanh `W1` và nhấn `Enter`.
  2. Hệ thống phân tích cú pháp, ánh xạ `priority = P1`, liên kết Mốc `Release_v0.1`, `estimate_minutes = 90`, tag `backend`.
  3. Tầng `tasks_domain` kiểm tra `BR-001`, sinh `UUID v4`, lưu vào SQLite và trả `WorkItemDto` về UI.
- **Luồng ngoại lệ:**
  - `A1`: Tiêu đề rỗng hoặc `estimate_minutes` ngoài `[1, 1440]` → trả `Validation` error, hiển thị thông báo tại ô nhập không mất nội dung đang gõ.
- **Tiêu chí nghiệm thu (Given-When-Then):**
  - **Given** tổng tải ngày đang là `300m`, **When** người dùng tạo việc mới với `~90m !P1`, **Then** bản ghi được lưu thành công, tổng tải hiển thị `390/480m` và danh sách không bị tải lại toàn trang.

### `UC-002`: Sửa tay Trực tiếp & Kích hoạt Khóa Ghi đè (`BR-002`)
- **Tác nhân chính:** Người dùng.
- **Tiền điều kiện:** Đã có công việc `PF-01` (`priority = P2`, `manual_override_mask = 0`).
- **Hậu điều kiện:** `priority` đổi thành `P1`, bit `PRIORITY` trong `manual_override_mask` được bật, thẻ hiện biểu tượng khóa `🔒 Manual`.
- **Luồng chính:**
  1. Người dùng bấm trực tiếp chip ưu tiên trên thẻ `PF-01` (hoặc stepper `−/+ 15m` chỉnh thời lượng).
  2. Backend gọi `TasksModuleApi::manual_update_work_item`, cập nhật giá trị mới và bật bit khóa tương ứng trong `manual_override_mask`.
  3. Giao diện cập nhật ngay và hiển thị HoverCard (`M2`) giải thích khi rê vào biểu tượng khóa.
- **Tiêu chí nghiệm thu:**
  - **Given** `PF-01` đã bị người dùng sửa tay `priority = P1`, **When** người dùng chạy AI Review (`UC-003`), **Then** AI không tự ý hạ `PF-01` xuống `P2` và ghi chú trong thẻ gợi ý rằng trường này đang được khóa thủ công.

### `UC-003`: Chạy AI Review (Strict Mentor) & Áp dụng Đề xuất 1-Click
- **Tác nhân chính:** Người dùng.
- **Tiền điều kiện:** Có danh sách công việc trong ngày/tuần và các Mốc đang hoạt động.
- **Luồng chính:**
  1. Người dùng bấm nút **"AI Đánh giá"** hoặc gửi câu hỏi trong ngăn Chat AI (`C1`/`SC1`).
  2. Module `ai_review` thu thập ngữ cảnh ngày/tuần/mốc qua các `<Module>ModuleApi`, kiểm tra hạn mức token (`CS1`) và trạng thái mạng/API key (`BR-003`).
  3. Nếu đủ điều kiện LLM → gọi provider qua trait `AiCompletionProvider`; nếu offline/vượt hạn mức → chạy **Heuristic Engine thuần Rust**.
  4. Hệ thống trả về điểm cân bằng `0..100`, nhận xét giọng Strict Mentor (`TN3`), danh sách gợi ý thay đổi (có lọc `manual_override_mask`) và lưu lịch sử vào `ai_reviews`.
  5. Người dùng bấm **"Áp dụng 1-click"** trên 1 đề xuất cụ thể → Backend áp dụng thay đổi vào `work_items` và ghi nhận log.
- **Tiêu chí nghiệm thu:**
  - **Given** máy tính không có kết nối Internet, **When** người dùng bấm "AI Đánh giá" với ngày có `540m` công việc (> `480m`), **Then** Heuristic Engine trả về điểm dưới `70/100` trong `< 20ms`, bật dải cảnh báo `WR1` và đề xuất cắt/dời các việc `P4`.

### `UC-004`: Lập Kế hoạch Tuần Eisenhower 2×2 & Theo dõi "Đang chờ ai" (`WA1`)
- **Luồng chính:** Người dùng kéo-thả công việc giữa 4 góc phần tư hoặc đẩy vào `#someday` (`PK2`). Với công việc ở góc **Ủy thác**, người dùng gán `@NgườiLiênQuan` và `waiting_since_utc`; bộ lọc `WA1` liệt kê các việc đang chờ kèm số ngày quá hạn chờ phản hồi.
- **Tiêu chí nghiệm thu:**
  - **Given** việc ở góc Ủy thác gắn `@Minh` từ 4 ngày trước, **When** mở bộ lọc "Đang chờ phản hồi", **Then** thẻ hiển thị badge `Chờ @Minh • 4 ngày`.

### `UC-005`: Quản lý Mốc Dài hạn, Lịch Âm (`AL1`) & AI Chia Lộ Trình Ngược (`BP1`)
- **Luồng chính:** Người dùng tạo Mốc mới thuộc 1 trong 4 loại, chọn ngày bằng `SpringDatePicker (#431)` (xem song song ngày Dương & Âm lịch UTC+7), bấm **"AI Chia Lộ Trình Ngược"** để sinh chuỗi công việc con theo mốc ngược; người dùng sửa tay trực tiếp danh sách đề xuất rồi bấm xác nhận lưu hàng loạt vào `work_items`.
- **Tiêu chí nghiệm thu:**
  - **Given** Mốc Deadline cách hiện tại 14 ngày, **When** kích hoạt `BP1` và chỉnh sửa tên 1 bước trước khi lưu, **Then** các việc con được tạo đúng ngày phân bổ và gắn `milestone_id` của Mốc đó.

### `UC-006`: Soạn Ghi chú Block, `[[Backlinks]]` & Đồng bộ Markdown 2 Chiều (`X4`)
- **Luồng chính:** Người dùng tạo/mở ghi chú trong trang `K1`, dùng `/` Slash Menu, kéo-thả tệp qua `#432`, gõ `[[Tên Ghi Chú]]` để tạo liên kết vào bảng `note_links` (`LK1`). Khi bật thư mục đồng bộ Markdown (`X4`), thay đổi được ghi thành file `.md` có frontmatter YAML chứa `id` & `updated_at_utc`; thay đổi từ editor ngoài cũng được đồng bộ ngược về SQLite theo quy tắc timestamp mới nhất (và lưu bản copy xung đột nếu trùng thời điểm).
- **Tiêu chí nghiệm thu:**
  - **Given** ghi chú A tham chiếu `[[Ghi chú B]]`, **When** mở Ghi chú B, **Then** phần Liên kết ngược cuối trang hiển thị Ghi chú A và bấm vào nhảy đúng tới A.

### `UC-007`: Tự sinh Daily Note `08:00` (`RT3`) & Nhắc hạn Windows Toast (`X2`)
- **Luồng chính:** Scheduler nội bộ trong Rust kiểm tra mỗi phút; khi sang ngày mới từ `08:00` mà chưa có Daily Note ngày hôm đó, tự tạo bản ghi mẫu gồm tóm tắt Mốc sắp tới và việc dở hôm qua. Trước hạn Mốc theo cấu hình (`7d`, `3d`, `1d`, `2h`), gửi Windows Toast notification không làm gián đoạn cửa sổ đang mở.

### `UC-008`: Ghi nhanh Toàn cục Spotlight (`Q1`) & Giọng nói Tiếng Việt (`VO3`)
- **Luồng chính:** Từ bất kỳ ứng dụng nào trên Windows, người dùng nhấn `Ctrl+Shift+Space` → Tauri bật cửa sổ nổi `Q1`, người dùng gõ nhanh hoặc nhấn nút Mic nói tiếng Việt (`VO3`), nhấn `Enter` → lưu vào `Inbox` và tự ẩn cửa sổ.

### `UC-009`: Chạy Pomodoro Gắn Thẻ (`W2`) & Widget Luôn Nổi `56px` (`ZM3`)
- **Luồng chính:** Người dùng khởi động phiên Pomodoro `25m` trên 1 công việc; nếu thu nhỏ cửa sổ chính xuống Tray (`SP3`), cửa sổ `ZM3` hiển thị vòng tròn `56×56px` ở góc màn hình, rê chuột vào mở rộng thành thanh điều khiển Play/Pause/Done; hết giờ phát âm thanh `SD2` và ghi bản ghi vào `pomodoro_sessions`.

### `UC-010`: Theo dõi Thói quen (`H3`), Cảm xúc (`J1`), XP (`G3`) & Tường Chiến Thắng (`WJ1`)
- **Luồng chính:** Người dùng tick thói quen ngày (cập nhật Heatmap 5 tuần), bấm chọn 1 trong 5 cảm xúc `lvloper` + mức năng lượng `1..5`; khi hoàn thành MIT hoặc Mốc, hệ thống cộng XP/huy hiệu và cho phép ghim thành tựu vào `Win Jar (WJ1)` để lọc & xuất bản tóm tắt CV.

### `UC-011`: Xuất PDF 1 Trang A4 Executive (`PD2`) & Xuất/Nhập Lịch `.ics` (`Y2`)
- **Luồng chính:** Người dùng chọn khoảng thời gian (Tuần / Tháng), bấm xuất PDF A4 (`PD2`) hoặc xuất `.ics` (`Y2`); backend Rust tạo file và mở hộp thoại lưu Windows native.

### `UC-012`: Sao lưu Tự động 14 Ngày, Khôi phục Thùng rác 30 Ngày & Gói `.planflow.zip` (`BK3`)
- **Luồng chính:** Mỗi ngày mở app lần đầu, `settings_backup` tạo bản SQLite backup online (dùng SQLite Backup API, an toàn khi WAL đang mở) và tự xoay vòng giữ 14 bản gần nhất. Người dùng có thể xuất gói `.planflow.zip` (gồm DB + tệp đính kèm + ghi chú, **không** gồm API key DPAPI) và kéo-thả gói đó vào `#432` để khôi phục trên máy mới.

---

## 4. Ma trận Truy vết (Traceability Matrix)

| Yêu cầu / Luật | Ca sử dụng (`UC`) | ADR | Rust Module | Test Case (`TC`) |
|---|---|---|---|---|
| `FR-001`, `BR-001` | `UC-001` | `ADR-0001`, `ADR-0002` | `tasks` | `TC-001`, `TC-002`, `TC-006` |
| `FR-002`, `FR-003` | `UC-001`, `UC-008` | `ADR-0001` | `tasks`, `src-tauri` | `TC-003`, `TC-014` |
| `FR-001`, `BR-002` | `UC-002` | `ADR-0003` | `tasks`, `ai_review` | `TC-004`, `TC-005` |
| `FR-004` | `UC-004` | `ADR-0001` | `tasks` | `TC-007` |
| `FR-005`, `FR-011` | `UC-010` | `ADR-0001` | `habits`, `tasks` | `TC-015`, `TC-016` |
| `FR-006`, `FR-007` | `UC-005`, `UC-007` | `ADR-0001`, `ADR-0002` | `milestones`, `ai_review` | `TC-008`, `TC-009` |
| `FR-008` | `UC-006`, `UC-007` | `ADR-0002` | `notes` | `TC-010`, `TC-011` |
| `FR-009`, `BR-003` | `UC-003` | `ADR-0003` | `ai_review` | `TC-012`, `TC-013` |
| `FR-010`, `FR-013` | `UC-008`, `UC-009` | `ADR-0001` | `tasks`, `src-tauri` | `TC-014`, `TC-017` |
| `FR-012`, `FR-014`, `FR-015`, `BR-004`, `BR-005`, `BR-006` | `UC-011`, `UC-012` | `ADR-0002` | `settings_backup` | `TC-018`, `TC-019`, `TC-020` |
| `NFR-006` | Toàn bộ | `ADR-0001` | `tests/architecture_tests` | `TC-001` (Architecture Fitness) |

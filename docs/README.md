# Tài liệu Dự án PlanFlow (`docs/`)

Đây là trung tâm tài liệu chính thức (Single Source of Truth) của **PlanFlow**. Toàn bộ tài liệu Markdown trong thư mục này luôn được duy trì đồng bộ cùng mã nguồn theo kỷ luật **Workflow-First & Docs-Sync**.

---

## Bản đồ Tài liệu

| Tài liệu | Nội dung chính | Khi nào cần đọc |
|---|---|---|
| [specs/0001-planflow-core-spec.md](specs/0001-planflow-core-spec.md) | Đặc tả yêu cầu `FR-001..FR-015`, `NFR-001..NFR-006`, luật `BR-001..BR-006`, `UC-001..UC-012` và Ma trận truy vết | Trước khi thiết kế hoặc lập trình bất kỳ tính năng nào |
| [ARCHITECTURE.md](ARCHITECTURE.md) | C4 (Context/Container/Component), Rust Modules, UML Sequence/State Machine, ERD SQLite Sync-Ready, Hợp đồng Tauri IPC đầy đủ (gồm AI Brain, Meetings, Converter, Donut) & `TC-001..TC-020` | Trước khi tạo module, sửa schema SQLite hoặc thêm lệnh IPC |
| [UI_UX_DESIGN_SPEC.md](UI_UX_DESIGN_SPEC.md) | Hệ thống thiết kế nền (`M1`/`NG1`, `F6`/`B4`, Solar Bold Duotone `0%` Emoji, component MIT); các bản nâng cấp UI mới nhất gồm Bento 3E, Calendar 5, Weekly C, Daily E, Master-Detail Notes, Converter 3B, Meetings Studio & AI Brain Dock | Trước khi dựng bất kỳ màn hình hay component UI nào |
| [ROADMAP.md](ROADMAP.md) | Lộ trình phát hành `v0.1` → `v0.7` và tiêu chí thoát (Exit Criteria) từng giai đoạn | Khi lập kế hoạch sprint/milestone |
| [DEPENDENCIES.md](DEPENDENCIES.md) | Kiểm toán giấy phép (`MIT` / `Apache-2.0`) và lý do chọn crate Rust, npm, icon & component | Trước khi cài thêm bất kỳ crate Rust hoặc gói npm nào |
| [adr/README.md](adr/README.md) | Các Quyết định Kiến trúc (`ADR-0001` – `ADR-0003`) | Khi cần hiểu lý do chọn Rust/Tauri, SQLite/DPAPI, AI/BR-002 |
| [change-notes/README.md](change-notes/README.md) | Nhật ký biên bản thay đổi kỹ thuật | Khi ghi nhận thay đổi lớn về schema, IPC hoặc workflow |

---

## Quy tắc Bắt buộc Khi Làm Chức năng Mới (Workflow-First & Docs-Sync)

Mọi chức năng mới phát triển cho **PlanFlow** phải tuân thủ đủ 3 bước sau (được khóa trong [CLAUDE.md](../CLAUDE.md), [AGENTS.md](../AGENTS.md) và [Hiến pháp dự án](../.specify/memory/constitution.md)):

1. **Đọc & Làm rõ Workflow Trước Khi Code:**
   - Đọc lại các mục liên quan trong `docs/specs/`, `docs/ARCHITECTURE.md`, `docs/UI_UX_DESIGN_SPEC.md` và `.github/workflows/`.
   - Làm rõ đầy đủ **luồng người dùng (User Workflow)**, **luồng dữ liệu/IPC** và **tác động lên CI/CD workflow** trước khi viết dòng code đầu tiên.
2. **Lập trình & Kiểm chứng Đầy đủ:**
   - Code tuân thủ Clean Architecture (`tests/architecture_tests`), 0 cảnh báo `cargo clippy -- -D warnings`, viết đủ Unit/Integration tests gắn mã truy vết `FR/BR/UC/TC`.
3. **Cập nhật Tài liệu Đồng bộ Trong Cùng Đợt Thay đổi:**
   - Cập nhật ngay `docs/specs/`, `docs/ARCHITECTURE.md`, `docs/DEPENDENCIES.md`, `docs/ROADMAP.md`, ADR hoặc thêm biên bản trong `docs/change-notes/`.
   - Xuất lại bản tổng hợp Microsoft Word (nằm tại `docs/exports/`, không đẩy lên Git) khi có thay đổi đáng kể:
     ```powershell
     python scripts/generate-project-doc.py
     ```

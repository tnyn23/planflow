# Hiến pháp Kỹ thuật Dự án: PlanFlow

Hiến pháp kỹ thuật độc lập quản trị toàn bộ vòng đời phát triển ứng dụng Desktop **PlanFlow**:

1. **Kiến trúc Rust Clean Modular Monolith + Tauri v2:** Toàn bộ nghiệp vụ nằm trong 6 vertical module Rust (`tasks`, `notes`, `milestones`, `habits`, `ai_review`, `settings_backup`) với ranh giới được bảo vệ tự động bởi `tests/architecture_tests/`. Tauri (`src-tauri/`) và React 19 chỉ đóng vai trò host/presentation mỏng.
2. **Local-First & Sync-Ready từ Ngày đầu:** Mọi thao tác cốt lõi (ghi chú, kế hoạch, mốc, thói quen, đánh giá Heuristic) chạy 100% offline trên SQLite (`rusqlite`, WAL mode). Mọi bảng dữ liệu nghiệp vụ mang sẵn `id` (UUID v4), `updated_at_utc` và `deleted_at_utc` để mở rộng đồng bộ đa thiết bị sau này mà không phải đập bỏ schema.
3. **Con người Làm chủ — AI Hỗ trợ (`BR-002`, `BR-003`):** AI chỉ đóng vai trò đề xuất (suggest-only) và có hạn mức token (`CS1`). Bất kỳ trường nào người dùng đã sửa tay đều được khóa tự động (`manual_override_mask`) và không bao giờ bị AI tự ý ghi đè.
4. **An toàn Tuyệt đối & Zero-Warning:** `unsafe_code = "forbid"`, `unwrap_used = "deny"`, `expect_used = "deny"`, `cargo clippy --workspace --all-targets -- -D warnings`, mã hóa API key bằng Windows DPAPI.
5. **Kỷ luật UI/UX & Bản quyền Mở:** Tuân thủ tuyệt đối `docs/UI_UX_DESIGN_SPEC.md` (`M1`/`NG1`, `0%` Emoji UI, Solar Bold Duotone), chỉ dùng thư viện/component giấy phép mở tương thích (MIT / Apache-2.0 / BSD-3-Clause) và giữ nguyên MIT license credit.
6. **Ngôn ngữ Tài liệu (Chủ dự án đã duyệt):** Toàn bộ tài liệu trong `docs/` viết bằng **tiếng Việt** để tối ưu tốc độ đọc hiểu nghiệp vụ (giữ nguyên định danh kỹ thuật và mã `FR/NFR/BR/UC/ADR/TC`); comment inline trong mã nguồn viết **tiếng Việt không dấu (`tieng viet khong dau`)**.
7. **Kỷ luật Workflow-First & Đồng bộ Tài liệu Bắt buộc:** Trước khi lập trình bất kỳ chức năng mới nào, bắt buộc đọc và làm rõ luồng hoạt động (User Workflow, Data/IPC Flow và CI/CD Workflow) với chủ dự án. Mọi chức năng mới hoặc thay đổi hành vi/schema đều bắt buộc cập nhật đồng bộ tài liệu trong `docs/` (Spec, Architecture, ADR/Change Notes, Roadmap) trong cùng đợt thay đổi — không chấp nhận code đi trước làm lệch tài liệu.

**Phiên bản:** 1.1.0 | **Ngày phê duyệt:** 2026-12-30

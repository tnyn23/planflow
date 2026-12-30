# ADR-0001: Chọn Rust (Cargo Workspace Clean Modular Monolith) + Tauri v2 + React 19 cho Desktop Windows

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-30
- **Người quyết định:** Workspace Owner
- **Yêu cầu liên quan:** `NFR-001`, `NFR-002`, `NFR-006`, `FR-001..FR-015`

## Bối cảnh

**PlanFlow** là ứng dụng ghi chú, lập kế hoạch ngày/tuần, theo dõi mốc dài hạn và AI Review chạy thường trực trên Windows (kèm Silent System Tray `SP3`, Spotlight `Q1` `Ctrl+Shift+Space` và Widget Pomodoro nổi `ZM3`). Ứng dụng cần khởi động nhanh (`< 1.5s`), tiêu tốn ít RAM khi chạy nền cả ngày, hỗ trợ giao diện web phong phú (10 component MIT từ Uiverse.io & Lucian UX/UI, Solar Bold Duotone, Motion) và dễ bảo trì lâu dài qua 4 giai đoạn `v0.1 → v0.4`.

## Quyết định

1. Sử dụng **Rust (Stable, Cargo Workspace)** làm lõi nghiệp vụ tổ chức theo **Clean Architecture + Modular Monolith** gồm 6 vertical module (`tasks`, `notes`, `milestones`, `habits`, `ai_review`, `settings_backup`) và `crates/building_blocks/domain`, bảo vệ biên giới tự động bằng `tests/architecture_tests/`.
2. Sử dụng **Tauri v2** làm Desktop Host mỏng (`src-tauri/`) trên Windows (dùng sẵn WebView2 của hệ điều hành, quản lý multi-window `Main`, `Q1`, `ZM3`, System Tray và Global Shortcut).
3. Sử dụng **React 19 + TypeScript + Tailwind CSS + Motion** cho tầng trình diễn, giao tiếp với lõi Rust qua typed Tauri IPC commands và không giữ bất kỳ luật nghiệp vụ cốt lõi nào ở frontend.

## Các Phương án Đã Cân nhắc

### Phương án A: Electron + Node.js/TypeScript
- **Ưu điểm:** Hệ sinh thái JS đồng nhất cả main & renderer.
- **Nhược điểm:** Bộ cài lớn (`> 100 MB`), tốn RAM khi chạy nền thường trực qua System Tray, thiếu biên giới biên dịch chặt như Cargo Workspace và không tận dụng được tốc độ/an toàn bộ nhớ của Rust.

### Phương án B: Pure Rust GUI (`egui` / `iced` / `Slint`)
- **Ưu điểm:** Không cần WebView2, toàn bộ 100% Rust.
- **Nhược điểm:** Rất khó hiện thực hóa chính xác Rich Block Editor (`K1`), 7 micro-interaction CSS/SVG tinh xảo của Lucian UX/UI, 3 component Uiverse.io, biểu đồ Radar và xuất PDF layout đẹp trong thời gian hợp lý.

## Hệ quả

### Tích cực
- Dung lượng bộ cài nhỏ gọn, tiêu thụ RAM thấp, lõi nghiệp vụ Rust dễ test tách biệt hoàn toàn khỏi giao diện.
- Tái sử dụng trực tiếp chuẩn kiến trúc từ `templates/rust-clean-modular/` của workspace `F:\Work\dev`.
- Khai thác trọn vẹn hệ sinh thái CSS/Motion/React 19 để đạt 100% chất lượng thiết kế trong [UI_UX_DESIGN_SPEC.md](../UI_UX_DESIGN_SPEC.md).

### Đánh đổi
- Cần duy trì đồng bộ kiểu dữ liệu DTO giữa Rust (`serde`) và TypeScript ở lớp IPC (giảm thiểu bằng bản đặc tả IPC và kiểm tra tích hợp).

### Kiểm chứng (Fitness Function)
- `tests/architecture_tests` chạy trong `cargo test --workspace` kiểm tra mọi `Cargo.toml`; `cargo clippy --workspace --all-targets -- -D warnings` và `npm run typecheck` chạy trên mọi đợt tích hợp.

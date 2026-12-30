# Quy tắc Kỹ thuật Dự án: PlanFlow (Claude Code)

Tài liệu này định nghĩa các quy tắc kỹ thuật bắt buộc cho kho mã nguồn độc lập **PlanFlow** (Rust Clean Architecture + Modular Monolith + Tauri v2 + React 19).

## 1. Tóm tắt Kiến trúc

- **Phong cách:** Clean Architecture + Modular Monolith trên **Rust (Cargo Workspace)** kết hợp **Tauri v2** (Windows Desktop) và **React 19 + TypeScript + Tailwind CSS**.
- **6 Vertical Modules (`crates/modules/<module>/`):** `tasks`, `notes`, `milestones`, `habits`, `ai_review`, `settings_backup` — mỗi module tách rõ `domain`, `application`, `infrastructure`.
- **Shared Kernel:** `crates/building_blocks/domain` (`DomainError`, `ErrorKind`, `DomainResult<T>`, `Clock` — 0 crate ngoài).
- **Desktop Host:** `src-tauri/` (Composition Root mỏng nối SQLite, DPAPI, Tauri Commands, System Tray `SP3`, cửa sổ nổi `Q1` Spotlight & `ZM3` Pomodoro — không chứa logic nghiệp vụ).

## 2. Bất biến Bắt buộc (Hard Invariants)

1. **Pure Domain:** `*_domain` và `building_blocks/domain` giữ **0 crate phụ thuộc ngoài** (chỉ thuần `std` + `building_blocks/domain`).
2. **Application Sạch:** `*_application` tuyệt đối không phụ thuộc `rusqlite`, `tauri`, `reqwest`, `windows-sys` hay bất kỳ `*_infrastructure` crate nào.
3. **Cô lập Module:** Không module nào được import trực tiếp `domain` hoặc `infrastructure` của module khác; mọi giao tiếp liên module đi qua `<Module>ModuleApi` trait hoặc Domain Events.
4. **Cấm Panic trong Production:** `unsafe_code = "forbid"`, `unwrap_used = "deny"`, `expect_used = "deny"` (chỉ cho phép `.unwrap()` trong `#[cfg(test)]`).
5. **Tôn trọng `BR-002` (Manual Override Lock):** Mọi lần chạy AI Review / Heuristic đều phải kiểm tra `manual_override_mask`; tuyệt đối không ghi đè trường người dùng đã sửa tay nếu chưa mở khóa hoặc xác nhận "Áp dụng 1-click".
6. **Bảo mật Local-First:** Không lưu API key dạng plaintext trong SQLite hoặc file config; mã hóa bằng Windows DPAPI. Không gửi telemetry ngầm.
7. **Chuẩn UI/UX (`docs/UI_UX_DESIGN_SPEC.md`):**
   - Dùng 100% **Solar Bold Duotone (`@solar-icons/react`)**, **0% Emoji** trong giao diện UI (trừ nội dung người dùng tự gõ).
   - Giữ nguyên comment credit MIT ở đầu file cho cả 3 component Uiverse.io (`zanina-yassine`, `vinodjangid07`, `lvloper`) và 7 component Lucian UX/UI (`#432`, `#431`, `#479`, `#076`, `#437`, `#415`, `#449`).
8. **Ngoại lệ Ngôn ngữ Tài liệu (Đã duyệt):** Tài liệu nghiệp vụ và kỹ thuật trong `docs/` viết bằng **tiếng Việt** cho dễ đọc (giữ nguyên định danh kỹ thuật, đường dẫn, tên crate, mã `FR/NFR/BR/UC/ADR/TC`). Comment inline trong mã nguồn `.rs`/`.ts`/`.tsx`/`.toml`/`.py` viết **tiếng Việt không dấu (`tieng viet khong dau`)**.
9. **Quy tắc Bắt buộc Trước & Sau Mỗi Chức năng Mới (Workflow-First & Docs-Sync Gate):**
   - **Trước khi code:** Bắt buộc đọc lại các tài liệu liên quan (`docs/specs/`, `docs/ARCHITECTURE.md`, `docs/UI_UX_DESIGN_SPEC.md`, `.github/workflows/`) và làm rõ đầy đủ **luồng nghiệp vụ (User Workflow), luồng dữ liệu/IPC và tác động lên CI/CD workflow** với chủ dự án trước khi viết mã.
   - **Trong cùng đợt code chức năng:** Bắt buộc cập nhật đồng bộ toàn bộ tài liệu bị ảnh hưởng (`docs/specs/`, `docs/ARCHITECTURE.md`, `docs/DEPENDENCIES.md`, `docs/ROADMAP.md`, ADR hoặc `docs/change-notes/`, và xuất lại Word qua `python scripts/generate-project-doc.py` khi có thay đổi lớn) trước khi báo hoàn tất.

## 3. Lệnh Kiểm chứng

```powershell
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

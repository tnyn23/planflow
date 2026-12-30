# Hướng dẫn Agent: PlanFlow (Antigravity)

File này được **Antigravity** tự động nạp khi làm việc trong `projects/PlanFlow` và đồng bộ hoàn toàn với [CLAUDE.md](./CLAUDE.md).

## Quy tắc Bắt buộc (Luôn thực thi)

1. **Kiến trúc:** Clean Architecture + Modular Monolith trên **Rust Cargo Workspace + Tauri v2 + React 19** (`crates/building_blocks/domain`, 6 module trong `crates/modules/`, host mỏng `src-tauri/`).
2. **Dependency Rule:** `*_domain` có **0 crate phụ thuộc ngoài**; `*_application` không tham chiếu `rusqlite`, `tauri`, `reqwest`, hay `*_infrastructure`; liên module chỉ qua `<Module>ModuleApi` hoặc Domain Events; kiểm định tự động bằng `tests/architecture_tests/`.
3. **KISS / YAGNI:** Không tạo Generic Repository, không thêm framework nặng không cần thiết. Mọi rút gọn có chủ đích phải đánh dấu `// shortcut: <gioi han>, <dieu kien nang cap>`.
4. **An toàn & Nghiệp vụ:** Cấm `unsafe`, `.unwrap()`, `.expect()` ở production code; bảo vệ API key bằng Windows DPAPI; thực thi nghiêm `BR-002` (Manual Override Lock) và `BR-003` (AI suggest-only + Token Guard `CS1` + Heuristic offline).
5. **Giao diện & Bản quyền:** Bám sát [docs/UI_UX_DESIGN_SPEC.md](docs/UI_UX_DESIGN_SPEC.md) (`M1`/`NG1`, `0%` Emoji UI, Solar Bold Duotone) và giữ nguyên MIT credit header của 3 Uiverse.io + 7 Lucian UX/UI components.
6. **Ngôn ngữ (Quy tắc cấp dự án):** Tài liệu trong `docs/` viết bằng **tiếng Việt** (giữ nguyên định danh kỹ thuật và mã truy vết `FR/NFR/BR/UC/ADR/TC`); comment inline trong mã nguồn viết **tiếng Việt không dấu (`tieng viet khong dau`)**.
7. **Quy tắc Chức năng Mới (Workflow-First & Docs-Sync):** Trước khi code bất kỳ chức năng mới nào, **bắt buộc** đọc và làm rõ luồng nghiệp vụ/kỹ thuật (`User Workflow`, `IPC/Data Flow`, `CI/CD Workflow`) cùng tài liệu hiện có; sau khi code (trong cùng đợt thay đổi), **bắt buộc** cập nhật đồng bộ toàn bộ tài liệu liên quan trong `docs/` (spec, architecture, ADR/change-notes, roadmap, và xuất lại Word qua `scripts/generate-project-doc.py` khi có thay đổi lớn).
8. **Kiểm chứng trước khi báo hoàn tất:**
   - Rust: `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`.
   - Frontend: `npm run typecheck`, `npm run build` (khi đã khởi tạo frontend).

# PlanFlow — Ứng dụng Ghi chú, Lên Kế hoạch & AI Review (Rust + Tauri v2)

**PlanFlow** là ứng dụng Desktop cá nhân dành cho Windows (`PlanFlow.exe` / `.msi`), xây dựng trên **Rust (Cargo Workspace — Clean Architecture + Modular Monolith)**, **Tauri v2**, **React 19 + TypeScript + Tailwind CSS** và **SQLite tích hợp (`rusqlite`, offline-first)**.

Ứng dụng hợp nhất ghi chú dạng Block (đồng bộ Markdown 2 chiều), kế hoạch ngày theo Timebox, ma trận tuần Eisenhower 2×2, theo dõi mốc công việc dài hạn (kèm Âm lịch UTC+7 & xuất `.ics`), thói quen/cảm xúc và trợ lý **AI Review (Strict Mentor)** hỗ trợ đánh giá mức độ công việc — luôn tôn trọng quyền chỉnh sửa trực tiếp bằng tay (`BR-002`).

---

## Kiến trúc & Quy tắc Dự án

- [CLAUDE.md](CLAUDE.md) — Luật kỹ thuật, bất biến kiến trúc & quy tắc **Workflow-First / Docs-Sync** (Claude Code)
- [AGENTS.md](AGENTS.md) — Bản đồng bộ luật kỹ thuật cho Antigravity
- [.specify/memory/constitution.md](.specify/memory/constitution.md) — Hiến pháp kỹ thuật của dự án PlanFlow
- [docs/README.md](docs/README.md) — Trung tâm mục lục tài liệu & quy trình bắt buộc khi thêm chức năng mới

## Bản đồ Tài liệu (`docs/`)

| Tài liệu | Mục đích | Giai đoạn SDLC |
|---|---|---|
| [docs/specs/0001-planflow-core-spec.md](docs/specs/0001-planflow-core-spec.md) | Đặc tả toàn bộ yêu cầu `FR-001..FR-015`, `NFR-001..NFR-006`, luật nghiệp vụ `BR-001..BR-006`, `UC-001..UC-012` và Ma trận truy vết | Giai đoạn 1–2 (Requirement & Specification) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Kiến trúc C4 (Context/Container/Component), 6 Rust Modules, UML Sequence/State, ERD SQLite sync-ready, Hợp đồng Tauri IPC & `TC-001..TC-020` | Giai đoạn 3–4 (Architecture & Detailed Design) |
| [docs/UI_UX_DESIGN_SPEC.md](docs/UI_UX_DESIGN_SPEC.md) | Tài liệu chuẩn giao diện đã chốt qua 16 vòng thiết kế + 3 Uiverse.io + 7 Lucian UX/UI (MIT) | Giai đoạn 4 (UI/UX Detailed Design) |
| [docs/adr/README.md](docs/adr/README.md) | Các quyết định kiến trúc cốt lõi của PlanFlow (`ADR-0001` – `ADR-0003`) | Giai đoạn 3–4 (Architecture Decisions) |
| [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) | Kiểm toán license (MIT / Apache-2.0) và lý do chọn crate Rust, npm, icon & UI components | Quản trị phụ thuộc |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Lộ trình triển khai 4 phiên bản `v0.1` → `v0.4` kèm tiêu chí hoàn tất từng mốc | Giai đoạn 5 (Planning) |
| [docs/change-notes/README.md](docs/change-notes/README.md) | Nhật ký biên bản thay đổi kỹ thuật theo từng đợt nâng cấp | Giai đoạn 6–9 (Delivery) |
| [scripts/generate-project-doc.py](scripts/generate-project-doc.py) | Script sinh bản tổng hợp Microsoft Word (`docs/exports/PlanFlow_Tai_Lieu_Tong_Quan_Du_An.docx`, git-ignored) để đọc nhanh toàn bộ dự án | Tổng hợp đọc nhanh |

---

## GitHub Actions CI/CD Workflows (`.github/workflows/`)

| Workflow | Mục đích | Kích hoạt |
|---|---|---|
| [ci.yml](.github/workflows/ci.yml) | Kiểm tra liên kết tài liệu, Rust (`fmt`, `clippy -D warnings`, `cargo test` gồm DPAPI trên Windows) & Frontend (`typecheck`, `build`) | Push / PR vào `main`, chạy tay |
| [security-audit.yml](.github/workflows/security-audit.yml) | Kiểm tra lỗ hổng `cargo audit` (RustSec), `npm audit` (`high+`) và chặn lộ file `.db`/`.env` | Hằng tuần (Thứ Hai), đổi lockfile, chạy tay |
| [release-windows.yml](.github/workflows/release-windows.yml) | Chạy full Quality Gate, đóng gói bộ cài Windows Tauri v2 (`.exe` / `.msi`), tạo `SHA256SUMS` và Draft GitHub Release | Gắn tag `v*.*.*`, chạy tay |

---

## Lệnh Kiểm chứng Dự kiến (Khi bắt đầu code `v0.1`)

```powershell
# Rust Backend (Cargo Workspace)
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# Frontend (React 19 + TypeScript + Vite)
npm run typecheck
npm run build

# Tauri v2 Desktop App (Windows)
npx tauri dev
npx tauri build --debug
```

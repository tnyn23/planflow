# PlanFlow — Bộ não Công việc, Kế hoạch, Ghi chú, Họp & Đổi file (Rust + Tauri v2)

**PlanFlow** là ứng dụng Desktop cá nhân dành cho Windows (`PlanFlow.exe` / `.msi`), xây dựng trên **Rust (Cargo Workspace — Clean Architecture + Modular Monolith)**, **Tauri v2**, **React 19 + TypeScript + Tailwind CSS v4**, **SQLite tích hợp (`rusqlite`, offline-first)**, **Windows Credential Manager (`keyring`)** và **WASAPI + FFmpeg (`gfxcapture`)**.

---

## 5 khu vực chính của PlanFlow

| Khu vực | Tính năng nổi bật |
|---|---|
| **Tổng quan (Dashboard Bento 3E)** | Nhịp độ hoàn thành 7 ngày gần nhất, biểu đồ cân bằng 5 mảng (`Công việc`, `Tài chính`, `Sức khỏe`, `Gia đình`, `Cá nhân`), mốc quan trọng sắp tới. |
| **Kế hoạch (`Hôm nay`, `Tuần`, `Lịch`)** | Trục giờ Timebox linh hoạt (`08:00–22:00`) có vạch thời gian thực (`Now Line`), nhận diện ngày/giờ tiếng Việt tự nhiên, chống trùng giờ, dời việc tồn chọn ngày đích tùy ý (`Rollover`), lịch tháng tích hợp Âm lịch Việt Nam UTC+7 và quản lý Mốc. |
| **Ghi chú (Master-Detail)** | Soạn thảo giàu định dạng, dán nội dung sạch, đính kèm ảnh/tài liệu, tải bản ghi âm, AI biên tập (`Đoạn văn` / `Ý chính` / `Biên bản họp 3 mục La Mã`) và trích đầu việc tự gắn đúng ngày, xuất `.docx` / `.md`, link tham khảo theo từng ghi chú. |
| **Họp & Bóc băng (`Ghi phiên mới` & `Lưu trữ biên bản`)** | Ghi âm/video cô lập đúng 1 nguồn (**One Tab** qua [tiện ích trình duyệt PlanFlow One Tab](extensions/planflow-tab-recorder/README.md), **Cửa sổ ứng dụng** dùng WASAPI Process Loopback + FFmpeg `gfxcapture` không đen màn hình GPU, **Toàn màn hình** đa màn hình kèm ảnh xem trước, **Tệp có sẵn**), thu kèm Mic song song, bóc băng tiếng Việt có mốc thời gian qua Gemini AI, xuất biên bản **Word (`.docx` OOXML)** và lưu thành Ghi chú. |
| **Đổi file (`Converter 3B` + Donut `Ctrl+Kéo`)** | Đổi định dạng cục bộ cho Tài liệu, Ảnh/HEIC, Video, Âm thanh (Rust native + MS Office COM + FFmpeg) qua thanh 4 nhóm thông minh hoặc vòng tròn nổi `Ctrl + Kéo` toàn Windows. |

---

## Bộ não PlanFlow — Người bạn & Người thầy (`Ctrl+J`)

- Đọc trực tiếp dữ liệu thật trong toàn bộ ứng dụng: **Lịch Timebox & khoảng giờ trống**, **cân bằng 5 mảng tuần**, **Ghi chú đang mở/liên quan** và **Biên bản họp gần đây**.
- Trả lời theo phong cách mặc định **Người bạn & Người thầy** (`companion_mentor`): ấm áp, chuyên nghiệp, diễn giải bản chất vấn đề, kèm **hành động 1-click** (thêm việc vào giờ trống, mở ghi chú, mở biên bản, chuyển trang — có lớp chặn AI bịa ID) và **câu hỏi gợi mở tiếp nối**.
- 2 tab tách biệt **`Hội thoại`** và **`Nhìn lại ngày`** (1 vùng cuộn duy nhất, không điểm số `xx/100`), hỗ trợ **4 phong cách** trong `Cài đặt → Dạy AI`.
- Hỗ trợ đa nguồn AI (**Google Gemini**, **OpenAI / OpenRouter**, **Ollama local**, **Offline Heuristic**), giới hạn **Token Guard** theo ngày, lưu API Key trong **Windows Credential Manager**, và luôn tôn trọng khóa sửa tay (`BR-002`).

---

## Kiến trúc & Quy tắc Dự án

- [CLAUDE.md](CLAUDE.md) — Luật kỹ thuật, bất biến kiến trúc & quy tắc **Workflow-First / Docs-Sync** (Claude Code)
- [AGENTS.md](AGENTS.md) — Bản đồng bộ luật kỹ thuật cho Antigravity
- [.specify/memory/constitution.md](.specify/memory/constitution.md) — Hiến pháp kỹ thuật của dự án PlanFlow
- [docs/README.md](docs/README.md) — Trung tâm mục lục tài liệu & quy trình bắt buộc khi thêm chức năng mới
- [extensions/planflow-tab-recorder/README.md](extensions/planflow-tab-recorder/README.md) — Hướng dẫn 4 bước cài đặt tiện ích **PlanFlow One Tab** cho Chrome/Edge

## Bản đồ Tài liệu (`docs/`)

| Tài liệu | Mục đích | Giai đoạn SDLC |
|---|---|---|
| [docs/specs/0001-planflow-core-spec.md](docs/specs/0001-planflow-core-spec.md) | Đặc tả yêu cầu `FR-001..FR-015`, `NFR-001..NFR-006`, luật `BR-001..BR-006`, `UC-001..UC-012` và Ma trận truy vết | Giai đoạn 1–2 (Requirement & Specification) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Kiến trúc C4, Rust Modular Monolith, UML Sequence/State, ERD SQLite sync-ready, Hợp đồng Tauri IPC đầy đủ & `TC-001..TC-020` | Giai đoạn 3–4 (Architecture & Detailed Design) |
| [docs/UI_UX_DESIGN_SPEC.md](docs/UI_UX_DESIGN_SPEC.md) | Hệ thống thiết kế nền (`M1`/`NG1`, `F6`/`B4`, Solar Bold Duotone `0%` Emoji, Uiverse/Lucian MIT) | Giai đoạn 4 (UI/UX Detailed Design) |
| [docs/adr/README.md](docs/adr/README.md) | Các quyết định kiến trúc cốt lõi (`ADR-0001` – `ADR-0003`) | Giai đoạn 3–4 (Architecture Decisions) |
| [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) | Kiểm toán license & danh sách thực tế các crate Rust, gói npm và component MIT | Quản trị phụ thuộc |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Lộ trình phát hành `v0.1` → `v0.7` | Giai đoạn 5 (Planning) |
| [docs/change-notes/README.md](docs/change-notes/README.md) | Nhật ký biên bản thay đổi kỹ thuật (`v0.1` → `v0.7`) | Giai đoạn 6–9 (Delivery) |
| [scripts/generate-project-doc.py](scripts/generate-project-doc.py) | Script sinh bản tổng hợp Microsoft Word (`docs/exports/`, git-ignored) | Tổng hợp đọc nhanh |

---

## GitHub Actions CI/CD Workflows (`.github/workflows/`)

| Workflow | Mục đích | Kích hoạt |
|---|---|---|
| [ci.yml](.github/workflows/ci.yml) | Kiểm tra liên kết tài liệu, Rust (`fmt`, `clippy -D warnings`, `cargo test`) & Frontend (`test`, `typecheck`, `build`) | Push / PR vào `main`, chạy tay |
| [security-audit.yml](.github/workflows/security-audit.yml) | Kiểm tra lỗ hổng `cargo audit` (RustSec), `npm audit` (`high+`) và chặn lộ file `.db`/`.env` | Hằng tuần (Thứ Hai), đổi lockfile, chạy tay |
| [release-windows.yml](.github/workflows/release-windows.yml) | Chạy full Quality Gate, đóng gói bộ cài Windows Tauri v2 (`.exe` / `.msi`), tạo `SHA256SUMS` và Draft GitHub Release | Gắn tag `v*.*.*`, chạy tay |

---

## Cài ra Desktop & Tự động cập nhật từ Git (1-click)

Bất kỳ ai clone repo về máy Windows (đã có **Git**, **Node.js**, **Rust**) chỉ cần chạy **1 lần duy nhất**:

- **Double-click** [Install-PlanFlow.cmd](Install-PlanFlow.cmd) ở thư mục gốc repo (hoặc chạy `.\scripts\install-desktop-shortcut.ps1`).
- Script sẽ tự biên dịch bản Release (`target/release/planflow.exe`) và tạo biểu tượng **PlanFlow** ngoài **Desktop** và trong **Start Menu**.
- Mỗi khi mở **PlanFlow** từ Desktop:
  - Tự kiểm tra `origin/main` (timeout 5 giây — mất mạng vẫn mở ngay app hiện có).
  - Nếu có commit mới (và working tree sạch) → tự `git pull --ff-only origin main`, hiện cửa sổ cập nhật nhỏ gọn, tự đóng bản cũ nếu đang chạy trong System Tray, build lại rồi mở ngay bản mới nhất.
  - Nếu không có thay đổi nào → mở thẳng `planflow.exe` trong < 1 giây, không nháy cửa sổ đen.
  - Log cập nhật (nếu cần kiểm tra): `target/planflow-updater.log`.

---

## Lệnh Chạy & Kiểm chứng

```powershell
# Rust Backend (Cargo Workspace)
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# Frontend (React 19 + TypeScript + Vite)
npm run typecheck
npm test
npm run build

# Tauri v2 Desktop App (Windows)
npx tauri dev
npm run build:installer
```

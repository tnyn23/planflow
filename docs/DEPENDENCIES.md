# Danh mục & Kiểm toán Phụ thuộc: PlanFlow

Ghi nhận đầy đủ giấy phép (chỉ chấp nhận nguồn mở tương thích **MIT / Apache-2.0 / BSD-3-Clause**) và lý do sử dụng trước khi cài đặt vào `Cargo.toml` hoặc `package.json`, tuân thủ nguyên tắc bản quyền mở trong [Hiến pháp dự án](../.specify/memory/constitution.md).

---

## 1. Rust Crates (`Cargo.toml` Workspace)

| Crate | Giấy phép | Lớp kiến trúc | Lý do sử dụng |
|---|---|---|---|
| `rusqlite` (`bundled`) | MIT | `*_infrastructure` | SQLite nhúng ổn định, hỗ trợ WAL + Backup API, không cần cài DLL rời |
| `serde` + `serde_json` | MIT / Apache-2.0 | `*_application` / `src-tauri` | Tuần tự hóa DTO, cấu hình và hợp đồng Tauri IPC |
| `uuid` (`v4`) | MIT / Apache-2.0 | `*_infrastructure` | Sinh khóa chính UUID v4 sẵn sàng đồng bộ đa thiết bị |
| `chrono` (hoặc `time`) | MIT / Apache-2.0 | `*_infrastructure` / `milestones` | Xử lý lịch Dương/Âm UTC+7, ngày lặp lại và định dạng ISO 8601 / RFC 5545 `.ics` |
| `reqwest` (`rustls-tls`, `json`) | MIT / Apache-2.0 | `ai_review_infrastructure` | Gọi HTTP tới Gemini / OpenAI / OpenRouter / Ollama an toàn qua `rustls` |
| `tauri` (`v2`) + plugins (`global-shortcut`, `notification`, `dialog`, `fs`) | MIT / Apache-2.0 | `src-tauri` | Desktop Host Windows, đa cửa sổ (`Main`, `Q1`, `ZM3`), System Tray `SP3`, Toast `X2` |
| `windows-sys` (feature `Win32_Security_Cryptography`) | MIT / Apache-2.0 | `settings_backup_infrastructure` | Gọi trực tiếp Windows DPAPI (`CryptProtectData` / `CryptUnprotectData`) mã hóa API key |
| `zip` | MIT | `settings_backup_infrastructure` | Đóng gói và giải nén bản sao lưu `.planflow.zip` (`BK3`) |
| `notify` | CC0 / Artistic-2.0 / MIT | `notes_infrastructure` | Theo dõi thay đổi thư mục cho đồng bộ Markdown 2 chiều (`X4`, giai đoạn `v0.3`) |
| `toml` | MIT / Apache-2.0 | `tests/architecture_tests` (`dev`) | Đọc manifest `Cargo.toml` để kiểm định ranh giới Clean Architecture |

---

## 2. Thư viện Frontend (`package.json`)

| Thư viện | Giấy phép | Mục đích |
|---|---|---|
| `react` (`19.x`) + `react-dom` + `typescript` + `vite` | MIT / Apache-2.0 | Nền tảng UI hiện đại, kiểm tra kiểu tĩnh nghiêm ngặt |
| `tailwindcss` | MIT | Hệ thống tiện ích CSS kết nối trực tiếp CSS Variables `M1`/`NG1` & `--ux-*` |
| `zustand` | MIT | Quản lý state nhẹ cho UI, bộ lọc và đồng bộ sự kiện Tauri IPC |
| `motion` (`framer-motion`) | MIT | Chuyển động vật lý mượt `260ms`, hiệu ứng nền `animate-ui` × `uiarc` |
| `@solar-icons/react` | MIT | Bộ icon chính thức **Solar Bold Duotone (`IP1`)**, đảm bảo 0% Emoji UI (`EM1`) |
| `@fontsource/ibm-plex-sans` + `@fontsource/ibm-plex-mono` | OFL-1.1 / MIT | Đóng gói sẵn phông chữ `F6` chuẩn Tiếng Việt để chạy đẹp 100% offline |
| `@tauri-apps/api` | MIT / Apache-2.0 | Cầu nối gọi `invoke()` và lắng nghe `listen()` từ React xuống Rust |

---

## 3. Component Nguồn Mở Đã Chốt (Bắt buộc Giữ MIT License Credit Header)

### 3.1. Uiverse.io (3 Component — MIT)
1. **iOS Switch (`SW2`):** `zanina-yassine/afraid-eel-50` — MIT License, Copyright (c) zanina-yassine (Yassine Zanina)
2. **MessageBox Input (`MB2`/`PL2`):** `vinodjangid07/good-donkey-28` — MIT License, Copyright (c) vinodjangid07 (Vinod Jangid)
3. **Mood Reaction Picker (`MO1`):** `lvloper/modern-ladybug-94` — MIT License, Copyright (c) lvloper (Luciano Mizrahi)

### 3.2. Lucian UX/UI (7 Component — MIT)
- Tất cả 7 component đều thuộc **MIT License (c) 2026 Seokwoooo** (`https://lucianlabs.dev/uxui-prompt/`):
  - `#432` File Upload (`FileUploadDropzone.tsx`)
  - `#431` Date Picker (`SpringDatePicker.tsx`)
  - `#479` HSV Color Picker (`HsvColorPicker.tsx`)
  - `#076` Gliding Editor Toolbar (`GlidingEditorToolbar.tsx`)
  - `#437` Floating Format Toolbar (`FloatingFormatToolbar.tsx`)
  - `#415` Folding Breadcrumb (`FoldingBreadcrumb.tsx`)
  - `#449` Rolling Pagination (`RollingPagination.tsx`)

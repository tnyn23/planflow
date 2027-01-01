# Danh mục & Kiểm toán Phụ thuộc: PlanFlow

Ghi nhận đầy đủ giấy phép (chỉ chấp nhận nguồn mở tương thích **MIT / Apache-2.0 / BSD-3-Clause / OFL-1.1**) và lý do sử dụng đồng bộ theo `Cargo.toml`, `src-tauri/Cargo.toml` và `package.json`, tuân thủ nguyên tắc bản quyền mở trong [Hiến pháp dự án](../.specify/memory/constitution.md).

---

## 1. Rust Crates (`Cargo.toml` & `src-tauri/Cargo.toml`)

| Crate | Phiên bản | Giấy phép | Lớp kiến trúc | Lý do sử dụng |
|---|---|---|---|---|
| `rusqlite` (`bundled`) | `0.44` | MIT | `*_infrastructure` | SQLite nhúng ổn định, hỗ trợ WAL + `VACUUM INTO`, không cần cài DLL rời |
| `serde` + `serde_json` | `1` | MIT / Apache-2.0 | `*_application` / `src-tauri` | Tuần tự hóa DTO, cấu hình và hợp đồng Tauri IPC |
| `uuid` (`v4`) | `1` | MIT / Apache-2.0 | `*_infrastructure` / `src-tauri` | Sinh khóa chính UUID v4 sẵn sàng đồng bộ đa thiết bị |
| `ureq` (`json`) | `2` | MIT / Apache-2.0 | `ai_review_infrastructure` / `src-tauri` | HTTP client nhẹ, đồng bộ, gọi Gemini / OpenAI / OpenRouter / Ollama và tải ảnh URL (có SSRF guard) |
| `keyring` (`windows-native`) | `3` | MIT / Apache-2.0 | `settings_backup_infrastructure` | Lưu API Key an toàn vào **Windows Credential Manager**, không ghi plaintext xuống SQLite |
| `tauri` (`tray-icon`) + `tauri-build` | `2` | MIT / Apache-2.0 | `src-tauri` | Desktop Host Windows, đa cửa sổ (`Main`, `quick-capture`, `donut-overlay`), System Tray |
| `tauri-plugin-global-shortcut` | `2` | MIT / Apache-2.0 | `src-tauri` | Phím tắt toàn cục `Alt+Shift+Space` (ghi nhanh) và `Alt+Shift+D` (vòng tròn Donut) |
| `tauri-plugin-notification` | `2` | MIT / Apache-2.0 | `src-tauri` | Thông báo nhắc việc Windows trước giờ Timebox & hạn Mốc |
| `wasapi` (`cfg(windows)`) | `0.29` | MIT | `src-tauri` | Ghi âm Windows WASAPI Process Loopback (1 cửa sổ), System Loopback và Mic mặc định |
| `base64` | `0.22` | MIT / Apache-2.0 | `src-tauri` | Mã hóa/giải mã tệp âm thanh, tài liệu và ảnh xem trước màn hình qua IPC |
| `calamine` | `0.41` | MIT | `src-tauri` | Đọc bảng tính `.xlsx` / `.xls` / `.ods` thuần Rust |
| `rust_xlsxwriter` | `0.108` | MIT / Apache-2.0 | `src-tauri` | Xuất bảng tính `.xlsx` chuẩn UTF-8 tiếng Việt |
| `image` | `0.25` | MIT / Apache-2.0 | `src-tauri` | Chuyển đổi định dạng ảnh (`png`, `jpeg`, `webp`, `bmp`, `ico`, `tiff`, `gif`) |
| `zip` (`deflate`) | `9` | MIT | `src-tauri` | Đọc/ghi gói OOXML `.docx` & `.epub` có giới hạn giải nén chống Zip Bomb |
| `device_query` | `2` | MIT | `src-tauri` | Phát hiện cử chỉ `Ctrl + Kéo` toàn Windows để bật vòng tròn Donut |
| `toml` | `0.8` | MIT / Apache-2.0 | `tests/architecture_tests` | Đọc manifest `Cargo.toml` để kiểm định ranh giới Clean Architecture |

*(Các crate từng đề xuất ban đầu nhưng **không** sử dụng: `reqwest`, `windows-sys`, `notify`, `chrono`.)*

---

## 2. Thư viện Frontend (`package.json`)

| Thư viện | Phiên bản | Giấy phép | Mục đích |
|---|---|---|---|
| `react` + `react-dom` | `^19.1.0` | MIT | Nền tảng UI hiện đại |
| `typescript` | `^5.8.0` | Apache-2.0 | Kiểm tra kiểu tĩnh nghiêm ngặt (`tsc --noEmit`) |
| `vite` | `^6.3.0` | MIT | Build nhanh và lazy-load các màn hình chính |
| `tailwindcss` + `@tailwindcss/vite` | `^4.1.0` | MIT | Hệ thống CSS tiện ích kết nối biến `M1`/`NG1` & `--ux-*` |
| `zustand` | `^5.0.3` | MIT | Quản lý state nhẹ cho UI, đồng bộ SQLite qua Tauri IPC |
| `@solar-icons/react` | `^1.0.1` | MIT | Bộ icon **Solar Bold Duotone**, đảm bảo 0% Emoji UI |
| `@fontsource/ibm-plex-sans` + `@fontsource/ibm-plex-mono` | `^5.2.5` | OFL-1.1 / MIT | Đóng gói sẵn phông chữ chuẩn Tiếng Việt chạy 100% offline |
| `@tauri-apps/api` + `@tauri-apps/cli` | `^2.5.0` | MIT / Apache-2.0 | Cầu nối `invoke()` / `listen()` và đóng gói bộ cài Windows |

*(Thư viện `motion` đã được gỡ bỏ khi chuyển sang CSS transition nhẹ hơn trong đợt tối ưu `v0.6.1`.)*

---

## 3. Component Nguồn Mở Đã Chốt (Bắt buộc Giữ MIT License Credit Header)

### 3.1. Uiverse.io (MIT)
1. **iOS Switch (`SW2`):** `zanina-yassine/afraid-eel-50` — MIT License, Copyright (c) zanina-yassine (Yassine Zanina)
2. **MessageBox Input (`MB2`/`PL2`):** `vinodjangid07/good-donkey-28` — MIT License, Copyright (c) vinodjangid07 (Vinod Jangid)
3. *(Đã lược bỏ)* **Mood Reaction Picker (`MO1`):** `lvloper/modern-ladybug-94` — gỡ khỏi Dashboard khi chuyển sang bố cục Bento 3E (`v0.6.1`).

### 3.2. Lucian UX/UI (7 Component — MIT)
- Tất cả 7 component đều thuộc **MIT License (c) 2026 Seokwoooo** (`https://lucianlabs.dev/uxui-prompt/`):
  - `#432` File Upload (`FileUploadDropzone.tsx`)
  - `#431` Date Picker (`SpringDatePicker.tsx`)
  - `#479` HSV Color Picker (`HsvColorPicker.tsx`)
  - `#076` Gliding Editor Toolbar (`GlidingEditorToolbar.tsx`)
  - `#437` Floating Format Toolbar (`FloatingFormatToolbar.tsx`)
  - `#415` Folding Breadcrumb (`FoldingBreadcrumb.tsx`)
  - `#449` Rolling Pagination (`RollingPagination.tsx`)

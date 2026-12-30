# PlanFlow — Tài Liệu Chốt Thiết Kế UI/UX Toàn Dự Án (UI/UX Design Bible)

- **Dự án:** PlanFlow (`PlanFlow.exe` / Windows Desktop — Rust + Tauri v2 + React 19 + TypeScript + Tailwind CSS + Motion)
- **Trạng thái:** Đã chốt sau **16 vòng chọn lọc tương tác** + **3 component Uiverse.io (MIT)** + **7 component Lucian UX/UI (MIT)**
- **Ngày chốt:** 30/12/2026
- **Mục đích:** Tài liệu chuẩn duy nhất (Single Source of Truth) về hệ màu, kiểu chữ, icon, bố cục, chuyển động, micro-components và bản đồ lắp ghép giao diện xuyên suốt 4 giai đoạn `v0.1 → v0.4`.

---

## 1. Bảng Tóm Tắt Toàn Bộ Mã Quyết Định Đã Khóa

| Vòng | Hạng mục | Mã đã chốt | Ý nghĩa ngắn gọn |
|---|---|---|---|
| **Vòng 1** | Nền tảng UI & DNA | `HeroUI` • `Claude Editorial` • `AFFiNE Focus Canvas` • `AFFiNE Rich Card` • `Plane Ring` • `Signal Dot` • `Stepper −/+` • `AI 84/100` | Bo góc mềm `14px`, thẻ giàu thông tin, vòng trạng thái `○/◔/●`, sóng `▂▄▆█`, khóa sửa tay `🔒 Manual`, khung AI có `Áp dụng 1-click` |
| **Vòng 2** | Phông chữ & Nền giấy | `F6` • `B4` | Phông `IBM Plex Sans` + `IBM Plex Mono` chuẩn Tiếng Việt trên nền sổ kẻ dòng `28px` *(Icon được nâng cấp ở Vòng 15)* |
| **Vòng 3** | Màu sắc, Thẻ & Tiện ích lõi | `M1` • `S2` • `E4` • `+W1..W6` | Giấy kem ấm `#f7f3ea` + cam đất `#c96442`, sóng Pastel, thẻ nổi khối đậm `1.5px`, đủ `W1–W6` (nhập nhanh, Pomodoro thẻ, dung lượng ngày, heatmap 14d, dời việc hôm qua, Theme Studio trong app) |
| **Vòng 4** | Bố cục Đa trang & Desktop | `A3` • `D2` • `L1` • `N1` • `+X1..X5` | Card Stack 3D `uiarc`, Dashboard Buồng lái đầu ngày (`MITs`), Lịch tháng + cột chi tiết, Ngày chia Cột việc + Trục giờ Timebox, đủ `X1–X5` |
| **Vòng 5** | Tính năng Sâu & Ngôn ngữ | `K1` • `H3` • `J1` • `AL1` • `T1` • `P1` | Block Editor Slash dọc (`/`), Habit Heatmap 5 tuần, Cảm xúc 5 mức + Năng lượng 1–5, Âm lịch góc mỗi ô ngày, Chip Tag màu, `Ctrl+K` kiểu Raycast, 4 loại Mốc, Song ngữ VI/EN, Sync-ready schema |
| **Vòng 6** | Mở rộng Năng suất | `Q1` • `V2` • `C1` • `Z2` • `G3` • `+Y1,Y2,Y4,Y5,Y6,Y7,Y8` | Spotlight ghi nhanh `Ctrl+Shift+Space`, Timeline dự án 2 tuần, Ngăn chat AI phải, Widget Pomodoro luôn nổi, XP/Cấp/Huy hiệu, bỏ `Y3` khóa PIN |
| **Vòng 7** | Hệ Chuyển động (`animate-ui` × `uiarc`) | `U3` • `B3` • `R2` • `S3` • `M2` • `F2` | Sliding Tabs trượt hướng, Flip 3D + Expanding Pill, Highlight trượt + Tilt 3D nhẹ, Magnetic Chips, HoverCard tại chỗ, nhịp mượt `260ms` |
| **Vòng 8** | Chi tiết Tinh xảo | `AI2` • `FM1` • `WN2` • `EP1` • `SC1` • `DG3` | Skeleton + Blur-In AI, Floating Label cho ô chữ, Thanh `Ctrl+K` giữa cửa sổ, Trang trống minh họa + 3 nút nhanh, Chat AI thẻ nổi cách mép, Tay cầm kéo `⋮⋮` hiện khi rê |
| **Vòng 9** | Bản Đêm & Bề mặt Desktop | `NG1` • `CT3` • `DT3` • `SB2` • `AT1` • `ZM3` | Đêm Claude Night Warm sau 19:00, Popover tại nút `⋯`, Chọn ngày kết hợp gõ tự nhiên + lịch, Viên thuốc trạng thái góc trái dưới, Ảnh thu nhỏ + Lightbox, Widget `56px` tự nở khi rê chuột |
| **Vòng 10** | Cài đặt, PDF, AI & Icon App | `ST3` • `PD2` • `TN3` • `RT3` • `VO3` • `IC1` | Cài đặt Slide-Over phải, PDF 1 trang A4 Executive, AI giọng **Strict Mentor**, Tự sinh Daily Note 08:00, Giọng nói Tiếng Việt 2 chế độ, Icon app sổ tay cam đất |
| **Vòng 11** | Power-User & Dữ liệu | `SP3` • `LK1` • `KY1` • `SD2` • `WR1` • `BK3` | Silent System Tray, `[[Backlinks]]`, Phím tắt chuẩn `Ctrl+...`, Âm thanh Crisp Pop `60ms`, Dải cảnh báo đỏ đầu trang + cắt `P4`, Snapshot + Thùng rác 30d + `.planflow.zip` |
| **Vòng 12** | Micro-Controls & Uiverse #1 | `SW2` • `SL1` • `CK3` • `DS3` • `PG3` • `LD3` | **iOS Switch** màu cam đất, iOS Slider, Checklist Pill xanh nhẹ, Dải nhảy 7 ngày + Hôm nay, Thanh tiến độ `4px`, Vòng tải mảnh |
| **Vòng 13** | Uiverse #2 & #3 | `MB2` • `MO1` • `PL2` | **MessageBox** tự thích ứng Ngày/Đêm dùng ở Chat AI & ô thêm việc nhanh; **5 nút cảm xúc `lvloper`** tông màu tươi nguyên bản |
| **Vòng 14** | Ý tưởng Độc bản | `BP1` • `LF1` • `PN0` • `WJ1` • `PK2` | AI chia lộ trình ngược từ Mốc, Radar 5 mảng cuộc sống, bỏ Rescue Day, Tường Chiến Thắng Win Jar xuất CV, Bãi đậu qua `#someday` *(không đưa bản đồ học Rust vào app)* |
| **Vòng 15** | Hệ thống Icon Chính thức | `IP1` • `IF1` • `CO2` • `EM1` | **Solar Bold Duotone** (`@solar-icons/react`), trần gọn không bọc khung, đa sắc Pastel ấm, **0% Emoji trên toàn bộ UI** |
| **Vòng 16** | Năng suất Thực chiến | `BM1` • `DC0` • `WA1` • `BL0` • `CS1` • `VC0` | Kho Reading List, bỏ Decision Log, Theo dõi `@NgườiLiênQuan` Đang chờ phản hồi, không đọc cửa sổ Windows, Đếm Token/Chi phí AI, bỏ Freeze Mode |
| **Lucian UX/UI** | 7 Micro-Interactions MIT | `#432` • `#431` • `#479` • `#076` • `#437` • `#415` • `#449` | File Upload, Date Picker, HSV Color Picker, Gliding Editor Tooltip, Selection Toolbar Tooltip, Folding Breadcrumb, Rolling Pagination |

---

## 2. Design Tokens — Hệ Màu, Bề Mặt, Phông Chữ & Đường Kẻ Sổ Tay

Ứng dụng quản lý theme thông qua thuộc tính `data-theme="light" | "dark"` trên `<html>`, tự động chuyển `light → dark` lúc **19:00** theo giờ máy (có thể bật/tắt bằng `iOS Switch` trong Cài đặt `ST3`).

### 2.1. Bảng CSS Variables Chuẩn (`M1` Ngày & `NG1` Đêm + Ánh xạ `--ux-*` của Lucian)

```css
/* ============================================================================
   PlanFlow Design Tokens — Day: M1 Claude Terracotta | Night: NG1 Night Warm
   ============================================================================ */
:root,
:root[data-theme="light"] {
  color-scheme: light;

  /* Core Surfaces & Typography */
  --pf-bg: #f7f3ea;
  --pf-sidebar: #ebe6dc;
  --pf-surface: rgba(255, 255, 255, 0.88);
  --pf-card: #ffffff;
  --pf-border: #dcd4c6;
  --pf-rule: rgba(210, 200, 182, 0.56);
  --pf-text: #2d2a24;
  --pf-muted: #6e675b;

  /* Brand Accent & Elevation (HeroUI 14px + E4 Deep Elevation) */
  --pf-accent: #c96442;
  --pf-accent-fg: #ffffff;
  --pf-accent-soft: rgba(201, 100, 66, 0.14);
  --pf-accent-glow: rgba(201, 100, 66, 0.28);
  --pf-card-border-w: 1.5px;
  --pf-card-shadow: 0 8px 22px rgba(30, 25, 20, 0.12);
  --pf-surface-shadow: 0 4px 12px rgba(30, 25, 20, 0.08);
  --pf-radius-card: 14px;
  --pf-radius-btn: 10px;
  --pf-radius-chip: 8px;

  /* Priority Signal Palette (S2 Warm Pastel) */
  --pf-p1: #e05a5a;
  --pf-p2: #d98a3c;
  --pf-p3: #4f93d2;
  --pf-p4: #7f929c;
  --pf-success: #2f9e66;
  --pf-danger: #d94a55;

  /* Typography (F6 IBM Plex Technical) */
  --pf-font-sans: "IBM Plex Sans", "Segoe UI", system-ui, sans-serif;
  --pf-font-mono: "IBM Plex Mono", Consolas, monospace;

  /* Motion Physics (F2 Fluid Smooth) */
  --pf-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --pf-dur: 260ms;

  /* Lucian UX/UI --ux-* Token Bridge (Light) */
  --ux-page: var(--pf-bg);
  --ux-surface: var(--pf-card);
  --ux-surface-2: #f4efe6;
  --ux-surface-3: var(--pf-sidebar);
  --ux-ink: var(--pf-text);
  --ux-ink-2: #5c564b;
  --ux-ink-3: #8c8477;
  --ux-line: rgba(45, 42, 36, 0.10);
  --ux-line-2: rgba(45, 42, 36, 0.19);
  --ux-accent: var(--pf-accent);
  --ux-accent-2: var(--pf-p3);
  --ux-accent-soft: var(--pf-accent-soft);
  --ux-accent-ink: var(--pf-accent-fg);
  --ux-mint: var(--pf-success);
  --ux-warn: var(--pf-p2);
  --ux-danger: var(--pf-danger);
  --ux-shadow: rgba(45, 36, 24, 0.12);
  --ux-shadow-strong: rgba(45, 36, 24, 0.28);
  --ux-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ux-spring: cubic-bezier(0.34, 1.45, 0.64, 1);
}

:root[data-theme="dark"] {
  color-scheme: dark;

  /* Core Surfaces & Typography (NG1 Claude Night Warm) */
  --pf-bg: #1b1917;
  --pf-sidebar: #141311;
  --pf-surface: rgba(38, 35, 32, 0.86);
  --pf-card: #262320;
  --pf-border: #3d3731;
  --pf-rule: rgba(82, 74, 66, 0.42);
  --pf-text: #ede8e0;
  --pf-muted: #9e9589;

  /* Brand Accent & Elevation */
  --pf-accent: #e07a5f;
  --pf-accent-fg: #141311;
  --pf-accent-soft: rgba(224, 122, 95, 0.20);
  --pf-accent-glow: rgba(224, 122, 95, 0.30);
  --pf-card-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
  --pf-surface-shadow: 0 4px 12px rgba(0, 0, 0, 0.30);

  /* Lucian UX/UI --ux-* Token Bridge (Dark) */
  --ux-page: var(--pf-bg);
  --ux-surface: var(--pf-card);
  --ux-surface-2: #2f2b27;
  --ux-surface-3: #3b3530;
  --ux-ink: var(--pf-text);
  --ux-ink-2: rgba(237, 232, 224, 0.72);
  --ux-ink-3: rgba(237, 232, 224, 0.46);
  --ux-line: rgba(255, 248, 240, 0.09);
  --ux-line-2: rgba(255, 248, 240, 0.18);
  --ux-accent: var(--pf-accent);
  --ux-accent-2: #7db4ff;
  --ux-accent-soft: var(--pf-accent-soft);
  --ux-accent-ink: var(--pf-accent-fg);
  --ux-mint: #6be0a6;
  --ux-warn: #f0b26b;
  --ux-danger: #ff7d8c;
  --ux-shadow: rgba(0, 0, 0, 0.45);
  --ux-shadow-strong: rgba(0, 0, 0, 0.72);
}
```

### 2.2. Nền Sổ Kẻ Dòng (`B4`) & Phông Chữ (`F6`)
- **Nền trang (`B4`):** Áp dụng `repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, var(--pf-rule) 28px)` trên toàn bộ vùng canvas làm việc chính.
- **Đóng gói Phông Offline:** Nhúng sẵn `@fontsource/ibm-plex-sans` (weights `400, 500, 600, 700`, subset `vietnamese` + `latin`) và `@fontsource/ibm-plex-mono` (weights `400, 600, 700`) vào bundle để app hoạt động đẹp 100% không phụ thuộc Internet.
- **Chữ số thống kê:** Luôn bật `font-variant-numeric: tabular-nums` trên đồng hồ Pomodoro, số phút, ngày trên lịch, điểm AI `84/100` và chi phí token.

---

## 3. Hệ Thống Icon & Quy Tắc 0% Emoji (`IP1 - IF1 - CO2 - EM1`)

- **Thư viện chính thức:** `@solar-icons/react` (MIT) — sử dụng biến thể **`weight="BoldDuotone"`** (`IP1`).
- **Trình bày (`IF1`):** Icon đặt trần không bọc hộp nền để giữ sự thanh thoát trên trang sổ kẻ dòng.
- **Quy tắc Emoji (`EM1`):** Tuyệt đối **không dùng emoji Unicode** ở thanh điều hướng, nút bấm, tiêu đề, badge, thông báo hay thẻ công việc. Ngoại lệ duy nhất: bộ 5 nút thả cảm xúc `J1` (dùng SVG riêng của `lvloper`) và nội dung người dùng tự gõ bên trong văn bản ghi chú.
- **Bảng màu chức năng (`CO2` Warm Pastel):**

| Chức năng | Màu Icon (`CO2`) | Thành phần Solar đề xuất |
|---|---|---|
| Dashboard / Điểm AI | `#c96442` | `Widget2`, `StarsMinimalistic` |
| Lịch & Âm lịch | `#d98a3c` | `Calendar`, `CalendarDate` |
| Kế hoạch Ngày / Timebox | `#e09f3e` | `Sun2`, `ClockCircle` |
| Tuần 2×2 / Đang chờ ai | `#4f93d2` | `SliderVertical`, `UsersGroupRounded` |
| Ghi chú / Reading List | `#3f8f5f` | `DocumentText`, `BookBookmark` |
| Mốc quan trọng / Cảnh báo | `#e05a5a` | `Flag`, `DangerTriangle` |
| Trợ lý AI / Chi phí AI | `#8b5cf6` | `MagicStick3`, `WalletMoney` |
| Thói quen / Thành tích | `#d98a3c` | `Fire`, `CupStar` |
| Khóa sửa tay / Cài đặt | `#6e675b` | `LockKeyhole`, `Settings` |

- **App Icon `PlanFlow.exe` (`IC1`):** Sổ tay bo góc nền `#c96442`, trang giấy `#f7f3ea`, hai dòng kẻ mực `#2d2a24` và tia sao AI 4 cánh `#c96442` ở góc dưới phải (xuất đủ kích cỡ `.ico` cho Windows Taskbar & System Tray).

---

## 4. Kiến Trúc Màn Hình, Cửa Sổ Desktop & Bố Cục Từng Trang

### 4.1. Khung Cửa Sổ Chính (`WN2` + `U3` + `SC1` + `SB2` + `ST3`)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [IC1] PlanFlow       [ ⌕ Tìm việc, ghi chú, lệnh…    Ctrl+K ]    Lv.4 ─□✕ │  ← WN2 Command-Center Header
├────────────────────────────────────────────────────────────────────────────┤
│  [ Dashboard ] [ Lịch & Âm ] [ Hôm nay ] [ Tuần 2×2 ] [ Ghi chú ] [ Mốc ]  │  ← U3 Directional Sliding Tabs
├─────────────────────────────────────────────────────────┬──────────────────┤
│  [WR1: Dải cảnh báo TN3 Strict Mentor khi quá tải/trễ]  │  ┌────────────┐  │
│                                                         │  │ Trợ lý AI  │  │  ← SC1 Floating AI Card
│             Vùng Trang Giấy Sổ Kẻ Dòng (B4)             │  │ (C1 + TN3) │  │    (có thể thu gọn; đáy là
│               (AFFiNE Focus Canvas)                     │  │            │  │     MessageBox vinodjangid07)
│                                                         │  │ [MessageBox│  │
│  [● SQLite • Gemini • 285/480m]  ← SB2 Corner Pill      │  └────────────┘  │
└─────────────────────────────────────────────────────────┴──────────────────┘
   * Khi mở Cài đặt / Theme Studio (W6): ST3 Slide-Over Sheet trượt từ phải sang
     để chỉnh màu (#479 HSV Picker) và thấy sổ tay bên trái đổi màu trực tiếp.
```

### 4.2. Chi Tiết 6 Trang Chính & 2 Cửa Sổ Nổi Desktop

1. **Trang 1 — Dashboard Buồng Lái Đầu Ngày (`D2` + `A3` + `LF1` + `WJ1`):**
   - Hàng trên: 4 thẻ KPI (Điểm AI, Việc xong tuần, Giờ Deep Work, Mốc gần nhất).
   - Cột trái: **Tiêu điểm 3 việc quan trọng nhất hôm nay (`MITs`)** + **5 nút thả cảm xúc `J1` (`lvloper`) & Năng lượng 1–5**.
   - Cột phải: **Lịch tháng mini**, **Xếp chồng Thẻ Mốc 3D (`A3` uiarc Card Stack)** bấm để bung, **Biểu đồ Radar 5 Mảng Cuộc Sống (`LF1`)** và thẻ dẫn vào **Tường Chiến Thắng (`WJ1`)**.
2. **Trang 2 — Lịch, Âm Lịch & Timeline (`L1` + `AL1` + `V2` + `Y2`):**
   - Chế độ **Lịch Tháng (`L1`)**: Lưới 7 cột bắt đầu **Thứ Hai**, góc phải dưới mỗi ô có **ngày Âm lịch (`AL1`)**, bấm ngày nào cột phải hiện chi tiết công việc & cờ Mốc ngày đó.
   - Chế độ **Timeline Dự án (`V2`)**: Thanh ngang 2 tuần kéo dài từ ngày bắt đầu đến ngày Mốc, kèm nút Nhập/Xuất `.ics` (`Y2`).
3. **Trang 3 — Kế Hoạch Ngày (`N1` + `DS3` + `W1..W5` + `WR1`):**
   - Thanh nhảy ngày `DS3` (`‹ + T2..CN + › + Hôm nay`), dải cảnh báo `WR1` khi tải vượt `480m` hoặc có việc bị dời nhiều lần, thanh dung lượng `W3`, banner nhắc dời việc dở hôm qua `W5`, ô nhập cú pháp thông minh `W1` (`!P1 @Mốc ~60m #tag`) / `MessageBox` (`PL2`).
   - Chia 2 cột: Trái là danh sách `AFFiNE Rich Card` (có tay cầm kéo `⋮⋮` ẩn khi không rê `DG3`, vòng `Plane ○/◔/●`, sóng pastel `S2`, stepper `−/+ 15m` + `SL1` slider, khóa `🔒 Manual`, Pomodoro `W2`, nút `⋯` mở Popover `CT3`, AI tách bước `X5`); Phải là **Trục giờ Time-Blocking `08:00–20:00`**.
4. **Trang 4 — Kế Hoạch Tuần 2×2 & Đang Chờ Ai (`Eisenhower` + `WA1`):**
   - Lưới 2×2 (*Làm ngay • Lên lịch • Ủy thác • Loại bỏ*) + cột Backlog Tuần (`#someday` `PK2`).
   - Riêng góc **Ủy thác** hỗ trợ gắn `@NgườiLiênQuan` và bộ lọc **"Đang chờ phản hồi (`WA1`)"** đếm số ngày đã chờ.
5. **Trang 5 — Ghi Chú Block, Backlinks & Reading List (`K1` + `LK1` + `BM1` + `AT1` + `X4`):**
   - Đầu trang dùng **Lucian `#415` Folding Breadcrumb**; trình soạn dùng **Lucian `#076` Gliding Toolbar** & **`#437` Pop-Out Selection Toolbar**; gõ `/` mở **Slash Menu dọc (`K1`)**; kéo-thả đính kèm dùng **Lucian `#432` File Upload** và hiển thị kiểu **Thẻ ảnh thu nhỏ + Lightbox (`AT1`)**.
   - Cuối trang hiển thị mục **Liên kết ngược `[[Backlinks]]` (`LK1`)**; danh sách ghi chú và **Reading List (`BM1`)** phân trang bằng **Lucian `#449` Rolling Pagination**.
   - Sáng **08:00** tự sinh trang **Daily Note (`RT3`)** chứa sẵn Briefing AI `TN3` & checklist; đồng bộ 2 chiều ra thư mục Markdown (`X4`).
6. **Trang 6 — Mốc Quan Trọng (4 Loại), Thói Quen & Chiến Thắng (`BP1` + `H3` + `G3` + `WJ1`):**
   - Quản lý 4 loại Mốc: *Deadline*, *Sự kiện cá nhân lặp hằng năm*, *Mục tiêu OKR có mốc con*, *Mốc học tập*; thanh tiến độ mảnh `4px` (`PG3`); nút **AI Chia Lộ Trình Ngược (`BP1`)** cho phép sửa tay từng chặng trước khi áp dụng.
   - **Habit Heatmap 5 tuần (`H3`)** + bảng **XP / Cấp độ / Huy hiệu (`G3`)** + **Tường Chiến Thắng (`WJ1`)** xuất tóm tắt CV/Báo cáo + nút xuất **PDF 1 trang A4 Executive (`PD2`)**.
7. **2 Cửa Sổ Nổi Độc Lập Của Tauri v2 (Chạy từ Silent System Tray `SP3`):**
   - **Spotlight Ghi nhanh (`Q1`):** Bật tức thì mọi nơi trên Windows bằng `Ctrl+Shift+Space`, hỗ trợ gõ cú pháp `!P1 @Mốc ~60m #tag` và bấm Mic giọng nói Tiếng Việt (`VO3`), lưu vào `Inbox (Y1)`.
   - **Widget Pomodoro Luôn Nổi (`Z2` / `ZM3`):** Vòng tròn `56×56px` nằm gọn góc màn hình VS Code, **rê chuột vào tự nở mượt thành thanh điều khiển đầy đủ** (`270px`).

---

## 5. Danh Mục 10 Component Nguồn Mở Đã Chốt & Bản Đồ Lắp Ghép

Mọi thư viện và snippet bên dưới đều dùng giấy phép **MIT** hoặc **Apache-2.0**, giữ nguyên comment bản quyền ở đầu file component khi viết code thật, và tôn trọng `prefers-reduced-motion: reduce`.

### 5.1. Hệ Chuyển Động Nền (`animate-ui` × `uiarc`)
- **Nhịp độ chuẩn (`F2`):** `260ms`, `cubic-bezier(0.22, 1, 0.36, 1)`; hiệu ứng lò xo khi cần nhấn: `cubic-bezier(0.34, 1.45, 0.64, 1)`.
- **Áp dụng cụ thể:**
  - `U3` (`uiarc/tabs`): Thanh chuyển 6 trang chính trên đầu cửa sổ.
  - `B3` (`animate-ui/flip-button` + `uiarc/button`): Nút hành động chính (lật 3D khi xác nhận xong).
  - `R2` (`animate-ui/highlight` + `tilt`): Khung sáng trượt nối liền và nghiêng 3D tinh tế khi rê qua danh sách thẻ công việc.
  - `S3` (`animate-ui/magnetic`): Các chip hành động & nút nhanh hút nhẹ theo chuột.
  - `M2` (`animate-ui/hover-card`): Rê chuột vào cờ Mốc / nút khóa `🔒 Manual` hiện thẻ giải thích lý do của AI.
  - `AI2` (`uiarc/skeleton`): Khung xương giấy + hiệu ứng `blur(6px) → blur(0)` khi AI trả kết quả.
  - `A3` (`uiarc/card-stack`): Xếp chồng 3D các Mốc quan trọng trên Dashboard `D2`.

### 5.2. 3 Component Uiverse.io (MIT — Bắt Buộc Giữ Credit & Class Scoped)

| # | Nguồn & Bản quyền | File React đích (`src/components/uiverse/`) | Vị trí lắp ghép & Quy ước |
|---|---|---|---|
| **1** | `From Uiverse.io by zanina-yassine - https://uiverse.io/zanina-yassine/afraid-eel-50` · MIT Copyright (c) zanina-yassine | `IosSwitch.tsx` + `IosSwitch.css` (`.pf-ios-*`) | Toàn bộ công tắc bật/tắt trong Cài đặt `ST3`, chuyển Đêm `NG1`, bật/tắt Windows Toast & âm thanh. Giữ nguyên `51×31px`, nút `27px`, bóng đổ đôi, `0.2s ease-out`; màu bật dùng `var(--pf-accent)` (`SW2`). |
| **2** | `From Uiverse.io by vinodjangid07 - https://uiverse.io/vinodjangid07/good-donkey-28` · MIT Copyright (c) vinodjangid07 | `MessageBoxInput.tsx` + `MessageBoxInput.css` (`.pf-msgbox-*`) | Đáy khung Trợ lý Chat AI (`C1`/`SC1`) và ô thêm việc kèm ảnh nhanh (`PL2`). Tự thích ứng màu Ngày `M1` / Đêm `NG1` (`MB2`), giữ tooltip nút `+` đính ảnh & máy bay giấy tự sáng khi focus/valid. |
| **3** | `From Uiverse.io by lvloper - https://uiverse.io/lvloper/modern-ladybug-94` · MIT Copyright (c) lvloper | `MoodReactionPicker.tsx` (Tailwind) | Cụm 5 nút thả cảm xúc `J1` (*Tuyệt vời / Tập trung / Bình ổn / Hơi mệt / Căng thẳng*). Giữ nguyên vòng tròn `w-14 h-14`, hover thu `scale-[.60] origin-top`, nhãn trượt từ `-bottom-10 → bottom-0` trong `300ms`, bảng màu tươi `MO1`. |

### 5.3. 7 Component Lucian UX/UI (MIT — Giữ Nguyên `.uNNN`, Physics, Keyboard & Credit)

| # | Nguồn & Bản quyền | File React đích (`src/components/lucian/`) | Vị trí lắp ghép & Điều chỉnh thực tế cho PlanFlow |
|---|---|---|---|
| **1** | `Lucian UX/UI Prompt #432 · MIT License (c) 2026 Seokwoooo` | `FileUploadDropzone.tsx` (`.u432`) | Trang Ghi chú (đính kèm ảnh/tệp `AT1`) và trang Cài đặt (nhập gói khôi phục `.planflow.zip` `BK3`). Giữ nguyên drop document `.75s`, SVG ring `r=46` (`dasharray=289`), mint check pop, hỗ trợ kéo-thả & `Enter`/`Space`. |
| **2** | `Lucian UX/UI Prompt #431 · MIT License (c) 2026 Seokwoooo` | `SpringDatePicker.tsx` (`.u431`) | Popover chọn ngày Công việc & Mốc (nằm bên dưới ô gõ tự nhiên + cột Preset `DT3`). Việt hóa tên tháng/thứ, **tuần bắt đầu Thứ Hai (`T2..CN`)**, giữ nguyên vòng tròn chọn trượt lò xo `.5s`, trượt tháng ngang `.42s`, phím mũi tên & `PageUp`/`PageDown`. |
| **3** | `Lucian UX/UI Prompt #479 · MIT License (c) 2026 Seokwoooo` | `HsvColorPicker.tsx` (`.u479`) | Theme Studio trong app (`W6` / Slide-Over `ST3`) và chọn màu Mốc/Tag (`T1`). Swatch mặc định là 4 màu chuẩn PlanFlow (`#C96442`, `#D98A3C`, `#3F8F5F`, `#4F93D2`). Giữ nguyên tay nắm phồng `scale(1.28)`, tương phản chữ `Aa` tự đảo trắng/đen, phím mũi tên. |
| **4** | `Lucian UX/UI Prompt #076 · MIT License (c) 2026 Seokwoooo` | `GlidingEditorToolbar.tsx` (`.u076`) | Thanh công cụ định dạng trên + thanh đính kèm dưới của Trình soạn Ghi chú Block (`K1`). Tooltip mở xuống ở thanh trên, mở lên ở thanh dưới, trượt liền không chờ lần 2 (`320ms`), nhấn `Esc` đóng. |
| **5** | `Lucian UX/UI Prompt #437 · MIT License (c) 2026 Seokwoooo` | `FloatingFormatToolbar.tsx` (`.u437`) | Thanh công cụ nổi nhỏ gọn khi bôi đen văn bản trong Ghi chú Block (`K1`), hiển thị phím tắt `Ctrl+B / I / K`. |
| **6** | `Lucian UX/UI Prompt #415 · MIT License (c) 2026 Seokwoooo` | `FoldingBreadcrumb.tsx` (`.u415`) | Đầu trang Ghi chú / Mốc / Dự án lồng nhau (*Trang chủ › Mốc Quý 1 › Release v0.1 › Daily Note*). Bấm `…` bung ngang lò xo, bấm bước giữa gập phần sau. |
| **7** | `Lucian UX/UI Prompt #449 · MIT License (c) 2026 Seokwoooo` | `RollingPagination.tsx` (`.u449`) | Chân danh sách Kho Ghi chú, Reading List (`BM1`), Tường Chiến Thắng (`WJ1`) và Thùng rác 30 ngày (`BK3`). Cố định 7 khe không nhảy bề rộng, pill trượt lò xo + hiệu ứng squash `scale(1.22, .9)` và cuộn số dọc. |

---

## 6. Phím Tắt (`KY1`), Âm Thanh (`SD2`) & Ngôn Ngữ (`VI/EN`)

- **Phím tắt toàn cục & trong app (`KY1`):**
  - `Ctrl + Shift + Space`: Mở/ẩn cửa sổ Ghi nhanh Spotlight (`Q1`) ở bất kỳ đâu trên Windows.
  - `Ctrl + K`: Mở Command Palette kiểu Raycast (`P1`).
  - `Ctrl + N`: Thêm công việc mới; `Ctrl + 1..6`: Chuyển giữa 6 trang chính; `Ctrl + ,`: Mở Slide-Over Cài đặt (`ST3`); `Ctrl + /`: Hiện bảng phím tắt; `Esc`: Đóng Popover / Tooltip / Sheet / Palette.
- **Âm thanh tương tác (`Y7` — `SD2`):** Web Audio / WAV nhúng nhẹ kiểu Crisp Pop `60ms` khi đánh dấu xong việc & chuông ngắn khi hết Pomodoro (tắt/bật bằng `IosSwitch`).
- **Định dạng địa phương & Song ngữ:** Mặc định **Tiếng Việt** (`dd/MM/yyyy`, tuần bắt đầu **Thứ Hai**, Âm lịch Việt Nam UTC+7), có công tắc chuyển nhanh sang **English** qua từ điển `i18n`.

---

## 7. Checklist Kiểm Thử UI/UX Bắt Buộc Cho Mọi Giai Đoạn (`v0.1 → v0.4`)

1. **Kiểm tra 2 Theme:** Mọi màn hình và cả 10 component nguồn mở phải đạt độ tương phản chữ dễ đọc trên cả **M1 Ngày (`#f7f3ea`)** lẫn **NG1 Đêm (`#1b1917`)**.
2. **Kiểm tra 0% Emoji UI:** Quét toàn bộ mã nguồn UI đảm bảo chỉ dùng `@solar-icons/react` (`BoldDuotone`) và SVG chuẩn.
3. **Kiểm tra Khóa Sửa Tay (`BR-002`):** Đổi tay `Priority` / `Quadrant` / `EstimatedMinutes` luôn bật khóa `🔒 Manual`; AI chỉ gợi ý và bỏ qua mục đang khóa.
4. **Kiểm tra Khả năng Truy cập & Reduced Motion:** Toàn bộ Lucian & Uiverse components hoạt động trọn vẹn bằng bàn phím (`Tab`, `Enter`, `Space`, phím mũi tên, `Esc`) và không bị kẹt trạng thái khi bật `prefers-reduced-motion: reduce`.
5. **Kiểm tra Bản Quyền & Không Xung Đột CSS:** Giữ đầy đủ comment MIT License cho từng file Uiverse & Lucian; mọi style nằm gọn trong tiền tố `.pf-*` và `.uNNN`.

---

## 8. Bổ Sung Chốt Cuối v0.2 (Từ Bản Xem Trước Tương Tác `PlanFlow_Full_UI_Preview.html`)

Các tinh chỉnh trải nghiệm thực tế sau khi kiểm thử trực tiếp toàn bộ 6 màn hình:

1. **Thanh bên Thu gọn 5 Nhóm (`Lucian UX/UI Prompt #417`, MIT):**
   - Thay thanh tab ngang cũ bằng thanh bên trái thu gọn lò xo (`232px ↔ 64px`) theo cơ chế **Accordion mở 1 nhánh**: **Tổng quan**, **Kế hoạch ▾** (*Hôm nay*, *Tuần này 2×2*, *Lịch & Âm lịch*, *Đang chờ phản hồi*), **Ghi chú ▾** (*3 ghi chú gần nhất*), **Mục tiêu ▾** (*Mốc quan trọng*, *Thói quen 5 tuần*, *Hũ Thành Tựu*) và **Cài đặt**.
2. **Thanh Trợ lý AI Nổi Gọn Ở Đáy (`Ctrl+J`):**
   - Gỡ cột AI chiếm `330px` bên phải và nút `Ẩn/Hiện AI` trên đầu trang; chuyển sang thanh Dock nổi ở giữa đáy màn hình (hiện điểm tải `88/100`, mở popover nổi không đẩy lệch trang chính).
3. **Thông Báo Lưu Xếp Chồng & Hoàn Tác Thật (`Lucian UX/UI Prompt #435`, MIT):**
   - Thay toast cũ bằng bộ thông báo xếp chồng tối đa 3 thẻ ở góc dưới phải (phía trên Pomodoro orb), tự vẽ dấu tick, thanh thời gian `5s` tạm dừng khi rê chuột, vuốt ngang để đóng, và nút **`Hoàn tác`** khôi phục dữ liệu thật.
4. **Phân Loại Tự Động Kiểu A + Menu Sổ Xuống 1 Chạm Trên Thẻ Việc:**
   - Gõ tự do công việc hằng ngày → Rust tự phân loại 5 nhóm (`Công việc`, `Tài chính`, `Sức khỏe`, `Gia đình`, `Cá nhân`), `P1–P4`, ô Eisenhower, thời lượng và nhãn `AI gợi ý`.
   - Bấm vào chip **Nhóm / Ưu tiên / Ma trận / Mốc / `#Thẻ`** mở menu sổ xuống nhỏ chọn thẳng 1 chạm (đa chọn `#Thẻ` + thêm thẻ mới) và tự khóa `Manual` (`BR-002`).
5. **Lịch Kiểu iPhone & Dải Tuần Trượt Lò Xo Mảnh:**
   - Tab **Lịch**: lưới 42 ô `minmax(0, 1fr)` chống tràn, chọn Tháng/Năm/`Hôm nay`, chấm màu sự kiện + Âm lịch, form **`+ Thêm đánh dấu`** và đổi ngày trực tiếp cho cả đánh dấu lẫn công việc.
   - Tab **Hôm nay**: dải 7 ngày mảnh `38×38px` có viên thuốc trượt lò xo, nút `‹/›` chuyển tuần, và 1 nút mở lịch `Lucian #431` (bỏ nút chọn ngày trùng lặp).
6. **Trang Ghi Chú Giấy Dán + Ghi Âm / Tải File Ghi Âm + So Sánh AI 2 Cột:**
   - Giấy dán 5 tông pastel (Tím oải hương, Kem giấy ấm, Vàng nắng, Xanh bạc hà, Xanh da trời), soạn Rich Text (`B/I/U/S/List`), nút `Screenshot` + dán ảnh `Ctrl+V`, kéo-thả tệp thật `#432`, nút **Ghim nổi (`Pin`)**.
   - Hỗ trợ **Ghi âm trực tiếp** lẫn **Tải file ghi âm (`.mp3`, `.wav`, `.m4a`, `.webm`...)** → nghe lại trực tiếp, tự xuất lời vào **Bản của mình** (trái) và mở **Bản AI gợi ý • Tự chia dòng** (phải) với 3 kiểu (`Chia đoạn` / `Gạch đầu dòng` / `Biên bản họp`), sửa trực tiếp, tách đầu việc và bấm **`OK — Đưa lên bản chính`** (có `Hoàn tác`).

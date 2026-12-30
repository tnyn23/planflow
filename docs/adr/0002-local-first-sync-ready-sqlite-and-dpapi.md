# ADR-0002: Lưu trữ Local-First trên SQLite Sync-Ready (`rusqlite` WAL) & Mã hóa API Key bằng Windows DPAPI

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-30
- **Người quyết định:** Workspace Owner
- **Yêu cầu liên quan:** `NFR-002`, `NFR-003`, `NFR-004`, `NFR-006`, `BR-004`, `BR-006`, `FR-015`

## Bối cảnh

PlanFlow phải chạy ổn định 100% offline trên máy Windows của người dùng, lưu trữ hàng nghìn công việc, ghi chú Markdown, mốc lịch và lịch sử thói quen mà không phụ thuộc dịch vụ đám mây. Đồng thời người dùng muốn:
1. Sau này có thể bổ sung tính năng đồng bộ đa thiết bị mà không phải thiết kế lại cơ sở dữ liệu.
2. Bảo vệ tuyệt đối API key của Gemini / OpenAI / OpenRouter khỏi việc lộ plaintext trong file cấu hình hay gói backup `.planflow.zip`.
3. Tự động sao lưu 14 ngày và giữ Thùng rác 30 ngày (`BK3`).

## Quyết định

1. **SQLite tích hợp (`rusqlite` với feature `bundled`):**
   - Bật bắt buộc `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;` và `PRAGMA busy_timeout = 5000;`.
   - Áp dụng schema migration tiến thuận đánh số tuần tự trong `schema_migrations`.
   - Không tạo Generic Repository hay ORM nặng; mỗi module tự viết SQL parameterized adapter cụ thể tại tầng `infrastructure`.
2. **Schema Sync-Ready ngay từ `v0.1`:**
   - Mọi bảng dữ liệu nghiệp vụ sử dụng khóa chính `id TEXT PRIMARY KEY` sinh từ **UUID v4**, kèm 3 cột `created_at_utc INTEGER`, `updated_at_utc INTEGER`, `deleted_at_utc INTEGER NULL` (phục vụ cả Soft-Delete 30 ngày `BR-004` lẫn xung đột đồng bộ LWW sau này).
3. **Bảo vệ API Key bằng Windows Credential Manager / DPAPI (`keyring`):**
   - Lưu API key an toàn thông qua Windows Credential Manager (crate `keyring` feature `windows-native`, chuẩn bảo vệ CurrentUser của Windows, tuân thủ tuyệt đối `unsafe_code = "forbid"` trong toàn bộ Cargo workspace); không bao giờ đưa bí mật này vào `planflow.db`, log, thông báo lỗi IPC hay file xuất sao lưu JSON/`.planflow.zip`.
4. **Sao lưu an toàn (`BK3`):**
   - Tạo snapshot hằng ngày bằng SQLite Online Backup API (tránh lỗi hỏng file khi WAL đang ghi), tự xoay vòng giữ 14 bản gần nhất.

## Các Phương án Đã Cân nhắc

### Phương án A: Chỉ lưu file JSON / Markdown rời không có SQLite
- **Ưu điểm:** Dễ đọc trực tiếp bằng mắt thường.
- **Nhược điểm:** Truy vấn tổng hợp (Eisenhower 2×2, Heatmap 5 tuần, Backlinks, lọc `WA1`, tính điểm AI) chậm và dễ lỗi toàn vẹn khi ghi đồng thời. *(PlanFlow vẫn hỗ trợ xuất/đồng bộ 2 chiều ra thư mục Markdown `X4` song song với SQLite.)*

### Phương án B: Lưu API Key bằng chuỗi Base64 / XOR trong `app_settings`
- **Ưu điểm:** Cài đặt nhanh.
- **Nhược điểm:** Không phải mã hóa thực sự, dễ lộ ngay lập tức nếu người dùng gửi gói backup hoặc sao chép database.

## Hệ quả

### Tích cực
- Zero-setup trên mọi máy Windows (không cần cài dịch vụ DB rời).
- An toàn dữ liệu cao, khôi phục tức thì qua snapshot 14 ngày và gói `.planflow.zip`.
- Sẵn sàng mở rộng tính năng đồng bộ đa thiết bị về sau.

### Đánh đổi
- Gói `.planflow.zip` khi chuyển sang máy Windows khác sẽ yêu cầu người dùng nhập lại API key LLM một lần (cố ý để bảo đảm an toàn tuyệt đối `BR-006`).

### Kiểm chứng
- `TC-006`, `TC-018`, `TC-019` (Integration tests với SQLite & `.planflow.zip`) và `TC-020` (Integration test vòng mã hóa/giải mã DPAPI).

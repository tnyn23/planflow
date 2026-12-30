# ADR-0003: Thiết kế `AiCompletionProvider` Đa nhà cung cấp, Bitmask Khóa Sửa Tay (`BR-002`) & Token Guard (`CS1`)

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-30
- **Người quyết định:** Workspace Owner
- **Yêu cầu liên quan:** `FR-009`, `BR-002`, `BR-003`, `BR-006`, `UC-002`, `UC-003`

## Bối cảnh

Trợ lý AI trong PlanFlow có vai trò đánh giá kế hoạch ngày/tuần theo giọng **Strict Mentor (`TN3`)**, phát hiện quá tải, chia lộ trình ngược từ Mốc (`BP1`) và tách bước việc lớn (`X5`). Tuy nhiên có 3 rủi ro thực tế lớn với tính năng AI trong ứng dụng năng suất:
1. AI tự ý ghi đè độ ưu tiên hoặc ước lượng thời gian mà người dùng vừa chủ động sửa tay, gây mất kiểm soát.
2. Gọi LLM liên tục không kiểm soát làm phát sinh chi phí API bất ngờ.
3. Ứng dụng trở nên vô dụng phần đánh giá kế hoạch khi mất mạng hoặc khi người dùng chưa cấu hình API key.

## Quyết định

1. **Bitmask Khóa Sửa Tay (`manual_override_mask` — `BR-002`):**
   - Lưu một trường số nguyên bitmask trên `work_items` đại diện cho từng thuộc tính người dùng đã chỉnh tay (`Bit 0: priority`, `Bit 1: quadrant`, `Bit 2: estimate_minutes`, `Bit 3: planned_date/timebox`, `Bit 4: status`).
   - Tầng `tasks_domain` chặn tuyệt đối mọi cập nhật tự động từ nguồn AI vào các bit đang bật (`DomainError::Conflict("TASKS_MANUAL_LOCK_ACTIVE")`).
   - Thay đổi từ AI chỉ đi qua bảng `ai_suggestions` và chỉ được áp dụng khi người dùng chủ động bấm **"Áp dụng 1-click"** hoặc mở khóa trường tương ứng.
2. **Trait `AiCompletionProvider` + Fallback Heuristic Thuần Rust:**
   - Tầng `ai_review_application` định nghĩa trait `AiCompletionProvider` độc lập với HTTP client.
   - Tầng `ai_review_infrastructure` cung cấp các adapter cho **Google Gemini**, **OpenAI / OpenRouter** (chuẩn OpenAI-compatible) và **Ollama local**.
   - Xây dựng sẵn **RustHeuristicEngine** (thuần Rust, không cần mạng, chạy `< 20ms`) chấm điểm cân bằng tải (`480m`), phát hiện Mốc `at_risk`, cảnh báo việc `P1/P2` bị dời nhiều lần và đề xuất cắt `P4` khi quá tải. Mọi lỗi mạng/timeout/chưa có key/vượt ngân sách đều fallback êm về Heuristic Engine.
3. **Token & Cost Guard (`CS1`):**
   - Ghi nhận mọi lượt gọi vào `ai_token_usage` (`prompt_tokens`, `completion_tokens`, `estimated_usd`).
   - Kiểm tra ngưỡng hạn mức ngày/tháng trước mỗi lệnh gọi HTTP; nếu vượt ngưỡng thì chặn gọi ngoài và chuyển về Heuristic kèm cảnh báo rõ trên UI.

## Các Phương án Đã Cân nhắc

### Phương án A: Gắn cứng trực tiếp 1 SDK (ví dụ chỉ hỗ trợ OpenAI)
- **Ưu điểm:** Viết nhanh hơn lúc đầu.
- **Nhược điểm:** Khóa chặt người dùng vào 1 nhà cung cấp, không hỗ trợ Gemini hay Ollama offline trên máy cá nhân.

### Phương án B: Dùng cờ boolean duy nhất `is_manual_locked` cho cả thẻ công việc
- **Ưu điểm:** Đơn giản hơn bitmask.
- **Nhược điểm:** Nếu người dùng chỉ sửa tay `estimate_minutes` mà vẫn muốn AI gợi ý đổi `quadrant`, cờ boolean đơn sẽ khóa oan toàn bộ các trường còn lại.

## Hệ quả

### Tích cực
- Người dùng luôn làm chủ 100% kế hoạch; AI hỗ trợ sắc bén nhưng không bao giờ phá công việc đã chốt tay.
- Không có bất ngờ hóa đơn API nhờ `TokenGuard (CS1)`.
- Trải nghiệm đánh giá kế hoạch hoạt động tức thì ngay từ `v0.1` dù chưa cần cấu hình bất kỳ API key nào.

### Đánh đổi
- Cần viết prompt trả JSON có cấu trúc rõ và parser phòng thủ để xử lý trường hợp LLM trả định dạng sai (khi parse lỗi sẽ tự fallback về Heuristic thay vì báo lỗi trắng màn hình).

### Kiểm chứng
- `TC-004`, `TC-005` (Unit tests cho `manual_override_mask` & 1-click apply), `TC-012` (Heuristic Engine), `TC-013` (Token Guard chặn khi vượt hạn mức).

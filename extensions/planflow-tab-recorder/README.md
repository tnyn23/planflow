# PlanFlow One Tab — Hướng dẫn cài đặt cực dễ (cho người mới)

Tiện ích nhỏ gọn giúp ghi âm hoặc quay video **đúng 1 tab trình duyệt duy nhất** (ví dụ: Google Meet, Teams Web, Zoom Web). Bạn có thể vừa họp vừa mở nhạc YouTube ở tab khác mà bản ghi **không bị dính nhạc**.

> Chỉ cần cài **1 lần duy nhất** (mất khoảng 30 giây). Không cần cài thêm phần mềm lạ hay đăng nhập tài khoản.

---

## Cách cài đặt (4 bước đơn giản)

### Bước 1: Mở thư mục chứa tiện ích
- Mở ứng dụng **PlanFlow Desktop** → chọn mục **Họp & Bóc băng → Ghi phiên mới** → bấm nút ghi tròn cam → chọn tab **One Tab**.
- Bấm nút **Mở thư mục** (hoặc **Sao chép đường dẫn**).
- Thư mục cần chọn tên là `planflow-tab-recorder`.

### Bước 2: Mở trang Quản lý tiện ích trên trình duyệt
- **Nếu bạn dùng Microsoft Edge:** bấm vào thanh địa chỉ (chỗ gõ tên trang web ở trên cùng), gõ hoặc dán đúng dòng này rồi nhấn **Enter**:
  ```
  edge://extensions
  ```
- **Nếu bạn dùng Google Chrome:** làm tương tự nhưng dùng dòng này:
  ```
  chrome://extensions
  ```

### Bước 3: Bật công tắc "Chế độ nhà phát triển"
- **Trên Microsoft Edge:** nhìn sang cột bên **trái** → gạt bật công tắc **Chế độ nhà phát triển** *(Developer mode)*.
- **Trên Google Chrome:** nhìn lên góc **trên cùng bên phải** → gạt bật công tắc **Chế độ nhà phát triển** *(Developer mode)*.

### Bước 4: Nạp tiện ích và ghim lên thanh công cụ
1. Bấm nút **Tải tiện ích đã giải nén** *(Load unpacked)* (hoặc *Tải giải nén* trên Edge).
2. Chọn đúng thư mục `planflow-tab-recorder` ở Bước 1 → bấm **Select Folder** *(Chọn thư mục)*.
3. **Ghim nút ra ngoài để lần sau dùng 1 bấm:** nhìn lên góc trên cùng bên phải trình duyệt → bấm biểu tượng **mảnh ghép** *(Extensions)* → bấm biểu tượng **chiếc ghim** cạnh **PlanFlow One Tab**.

---

## Cách sử dụng mỗi khi có cuộc họp
1. Mở sẵn **PlanFlow Desktop**.
2. Mở đúng tab cuộc họp (Google Meet, Teams, Zoom Web...).
3. Bấm biểu tượng **PlanFlow** vừa ghim ở góc trên bên phải trình duyệt.
4. Thấy chấm xanh **Đã nối** → chọn **Ghi âm (nhẹ)** hoặc **Quay video** → (tùy chọn) gạt công tắc **Thu kèm Mic** nếu muốn thu cả giọng bạn (đồng bộ 2 chiều với PlanFlow Desktop qua WASAPI Mic) → bấm **Ghi riêng tab này**.
5. Khi họp xong, bấm **Dừng & Gửi về PlanFlow** — biên bản và bản ghi sẽ tự xuất hiện trong **Họp & Bóc băng → Lưu trữ biên bản**.

---

## Gặp khó khăn? Xem cách xử lý nhanh

| Tình huống | Cách xử lý |
| :--- | :--- |
| Popup hiện **Chưa mở app** (màu đỏ) | Mở lại ứng dụng **PlanFlow Desktop**, chờ 2 giây rồi bấm lại icon tiện ích. |
| Nút ghi bị mờ, báo trang cài đặt/hệ thống | Trình duyệt không cho phép ghi các trang `edge://`, `chrome://`, hoặc cửa hàng tiện ích. Hãy chuyển sang tab cuộc họp thật rồi bấm lại icon. |
| Thanh âm thanh đứng yên 0% | Kiểm tra xem tab đang họp có đang phát tiếng hay bị bấm tắt tiếng (Mute) ở góc tab không. Thử phát 1 đoạn âm thanh nhỏ để thấy thanh chuyển sang màu xanh. |
| Muốn ghi Zoom Desktop / Discord app ngoài trình duyệt | Không cần Extension này! Vào thẳng **PlanFlow Desktop → Họp & Bóc băng → Cửa sổ ứng dụng**. |

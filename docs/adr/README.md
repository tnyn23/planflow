# Nhật ký Quyết định Kiến trúc Dự án PlanFlow (ADRs)

Thư mục này lưu toàn bộ Architecture Decision Records (ADR) cấp dự án cho **PlanFlow** nhằm ghi nhận các quyết định kiến trúc, lưu trữ, bảo mật và đánh đổi kỹ thuật quan trọng.

## Danh mục ADR

| ID | Tiêu đề | Trạng thái |
|---|---|---|
| [0001](0001-rust-tauri-v2-clean-modular-monolith.md) | Chọn Rust (Cargo Workspace Clean Modular Monolith) + Tauri v2 + React 19 cho Desktop Windows | Accepted |
| [0002](0002-local-first-sync-ready-sqlite-and-dpapi.md) | Lưu trữ Local-First trên SQLite Sync-Ready (`rusqlite` WAL) & Mã hóa API Key bằng Windows DPAPI | Accepted |
| [0003](0003-ai-provider-trait-manual-override-lock-and-token-guard.md) | Thiết kế `AiCompletionProvider` Đa nhà cung cấp, Bitmask Khóa Sửa Tay (`BR-002`) & Token Guard (`CS1`) | Accepted |

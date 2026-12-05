Đã hoàn tất phần ESC Visual Builder ông yêu cầu.

- Đã xóa khỏi giao diện các khối kiểm tra/làm mới hàng loạt và thông tin kỹ thuật cũ.
- Panel quản lý item được ưu tiên hiển thị trước.
- Phần cuối sidebar chỉ còn đúng **“Hoán đổi section”** và **“Làm mới section”**.
- Tôi phát hiện thêm trường hợp module khác gắn panel phía sau, nên đã ghim cụm thao tác section luôn ở cuối sidebar để không tái lỗi.
- PHP production đã phát hành thành công từ SHA `ee655ef4e83a92fc0bbe5f501cf7857d34f91b70`, release run `47537505897` PASS.
- Playwright read-only trên WordPress Admin production, run `47539109036` PASS: `itemVisible=true`, `internalVisible=false`, `itemBeforeSection=true`, `sectionIsLast=true`, footer đúng 2 nút và `errors=0`.
- Không cần build Astro vì thay đổi này chỉ nằm trong plugin PHP quản trị Builder.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

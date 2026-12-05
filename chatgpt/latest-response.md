Đã hoàn tất ESC Visual Builder: chỉ mở sửa chữ khi nhấp đúng field có quyền, giữ viền xám trên item readonly.

- Dự án: aquathanhxuan.com; Astro master PRODUCTION `b8c7fb4745238c75ecb5af259c2e7bb9b984fcc5`; PHP master `41c1d88dcbe84f0b9ad6b006cd31c32d15622239`.
- Astro Preview: click item/tab readonly giữ viền xám đứt `#94a3b8` trên chính item đã chọn; chuyển item thì xóa marker cũ. Lớp click handler inline giữ viền ngay cả ở click đầu trước khi module Astro tải xong; không thay public UI.
- PHP Text Editor: chọn item không có field thì ẩn editor; field có marker nhưng WordPress trả về không writable hoặc không khớp nguồn thật thì cũng ẩn. Chỉ khi field/row đúng và `editable=true` mới hiện editor; không mượn chữ từ item/section khác.
- Chức năng section/item đã có vẫn giữ nguyên, không dùng Save hay sửa dữ liệu CMS trong QA.
- Source QA `47546932096`: completed/success (browser desktop/mobile, native PHP, homepage-data).
- Astro production release `47546860214` và release cùng SHA `47547059719`: completed/success.
- PHP production release `47547032795`: completed/success (SHA, syntax, FTPS, ready probe).
- Final production Playwright read-only `47547237296`: completed/success, `errors=0`.
  - Click tab Cibi (`home_02`): item capability unsupported, action buttons hidden, text editor hidden.
  - Selected border: `present=true`, `outlineStyle=dashed`, `outlineColor=rgb(148, 163, 184)`.
  - Click mapped editable heading: text editor visible, selectedValue=`title`, stale gray marker cleared.
  - Click Cibi again: text editor hidden and gray marker restored.
- QA read-only, no Save/WordPress mutations, no additional Astro build required.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

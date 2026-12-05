Đã hoàn tất yêu cầu: khi nhấp vào chữ có thể chỉnh sửa trong ESC Visual Builder, bọc đúng field bằng viền xanh dương nét đứt; vẫn giữ viền xám cho item readonly.

- Project: aquathanhxuan.com. Astro production `ngocnhanvo/aquathanhxuan-astro@master` SHA `bd2a59f71845d742d06ad2cf0037803dae8e8637`; PHP `ngocnhanvo/aquathanhxuan-php@master` SHA `2a277fa2a9815fd2bbaa2abc13b73925ae8c840d`.
- Preview đánh dấu `data-esc-vb-text-selected` lên chính DOM field vừa nhấp, với viền `2px dashed #2563eb`; không tô xanh cả section và không tô khi chưa được backend xác nhận.
- PHP Text Editor chỉ gửi `esc-vb-text-field-verified` sau khi khớp đúng nguồn, row, field và `editable=true`; không mở text editor cho field readonly. Preview so khớp với ứng viên được nhấp, bỏ qua hồi đáp không đúng row/field.
- Khi chuyển sang item không hỗ trợ sửa, marker xanh cũ bị xóa; viền xám `#94a3b8` và trạng thái không hỗ trợ vẫn hoạt động. Không chỉnh dữ liệu WooCommerce, ESC Table hoặc logic build.
- Source QA run `47548150875`: PASS (Chromium preview, PHP native, homepage).
- PHP release run `47548294843`: PASS (SHA, syntax, FTPS, ready probe).
- Astro production build via WordPress run `47548300883`: PASS ở attempt 2, sau khi attempt 1 bị timeout tại WordPress login. Không tạo pipeline mới.
- Astro deployment run `47548620493`: PASS.
- Production Playwright read-only `47548914578`: PASS, `errors=0`.
  - home_06, field `title` (Máy lọc): selected border `dashed rgb(37, 99, 235)`, đúng một marker, editorVisible=true.
  - home_06, field `button_label` (Xem tất cả): selected border `dashed rgb(37, 99, 235)`, đúng một marker, editorVisible=true.
  - click item danh mục readonly: `dashed rgb(148, 163, 184)`, blueMarkers=0, editor ẩn.
- Test thực hiện read-only, không Save WordPress hoặc mutation CMS.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

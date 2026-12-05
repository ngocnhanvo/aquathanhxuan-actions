Đã hoàn tất sửa ESC Visual Builder theo capability thật của từng nguồn/item.

- Lỗi cũ: khi chọn `home_02` (editor_mode=intro, không phải danh sách item), panel vẫn dựng các nút Thêm/Sửa/Nhân bản/Xóa/Sắp xếp rồi backend mới báo `item_not_repeater`.
- PHP production source: `ff71b88e9190fceaefc67e47d053aaf5fbfada48`.
  - REST error giữ lại `code` để UI phân loại capability.
  - `item_not_repeater` và `item_dynamic_owner` chuyển panel item sang trạng thái riêng `Quản lý item: Không hỗ trợ`.
  - Khi không hỗ trợ, toàn bộ action group item bị ẩn, không để nút disabled gây hiểu nhầm.
  - Khi có hỗ trợ một phần, UI chỉ hiện đúng nút có capability thật; Product không hiện Sửa/Nhân bản thuộc tính WooCommerce.
  - Không thay đổi section/text capability: text editor vẫn hoạt động nếu nguồn ESC Table thật sự cho sửa chữ.
- Source QA run `47543963165`: PASS toàn bộ preview-browser/native-cells/homepage-data/home02-status.
- PHP release run `47544095423`: PASS.
- Lượt QA tổng hợp `47544298244` bị timeout ở bài test cũ trước assertion home_02; không phải lỗi release.
- Focused production QA run `47544589267`: PASS, errors=0.
  - context: `home_02 · dòng 1`
  - unsupportedVisible: true
  - unsupportedText: `Quản lý item: Không hỗ trợ Section này không phải danh sách item.`
  - actionsVisible: false
  - visibleActionButtons: []
  - status: rỗng
  - textCaption: `home_02 · sửa chữ giới thiệu, video, nút liên hệ.`
  - textVisible: true
- QA read-only, không Save/mutation CMS.
- Không cần Astro build vì thay đổi chỉ thuộc PHP/Admin Visual Builder.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

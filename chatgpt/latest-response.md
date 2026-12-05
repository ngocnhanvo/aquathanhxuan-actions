Đã hoàn tất sửa ESC Visual Builder: chọn item chỉ hiển thị khả năng sửa chữ của đúng item đó.

- Nguyên nhân: text editor vẫn nhận section cha khi click item con, nên Product trong `tool_combo01` có thể hiện các field không liên quan của `home_03` như `button_label — Xem combo`.
- PHP production source: `4630214d8f3c0e75d7f5ea1365d08ab33beada18`.
  - Text editor có item row scope riêng.
  - Item ESC Table tĩnh chỉ liệt kê text field thuộc đúng row đã chọn; không hiện section title hay row anh em.
  - Product reference/API không có text ESC Table được phép sửa nên ẩn toàn bộ panel Chỉnh sửa chữ trực quan; tên/giá/ảnh vẫn quản lý tại WooCommerce.
  - Event section cha có `itemContext` chỉ phục vụ section-level tools, không được mở text editor.
  - Chặn `null` bị JS ép thành row 0.
- Source QA run `47541920852`: PASS.
- PHP release run `47542039496`: PASS.
- Production QA run `47542275047`: PASS.
- QA chính xác case ảnh `home_03 -> tool_combo01`, run `47542541171`: PASS, errors=0.
  - Product ID: 82561.
  - itemContext: `tool_combo01 · dòng 1`.
  - textVisible: false.
  - textCaption: rỗng.
  - textOptions: [].
  - sectionSummary: `home_03 · Hot combo`.
  - section swap source: `home_03`.
- QA item ESC tĩnh: tất cả option chỉ thuộc `Dòng 1`, không lẫn section title/row khác.
- Không cần Astro build vì thay đổi chỉ thuộc PHP/admin Visual Builder.
- QA read-only, không Save/mutation CMS.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

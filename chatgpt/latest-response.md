Đã hoàn tất sửa ESC Visual Builder: chọn item tự đồng bộ sang section cha đang bọc item.

- Nguyên nhân cũ: click Product/item lồng chỉ phát nguồn bảng item con rồi chặn generic section click, nên panel item đổi nguồn nhưng panel section/text giữ section cũ.
- Astro production source: `2ef253ac5156a00d05b01b38884c7eeaee46c3d7`.
  - Khi click Product lồng, Preview phát `esc-vb-section` cho Page section cha trước, sau đó phát `esc-vb-product-selected` cho bảng item con.
  - Section cha và item con là hai scope độc lập; không làm mất nguồn item.
- PHP production source: `cec6d2f973ba9b354b379e3b67f14ccf34d9bbfc`.
  - Thêm `selectedSectionTable` riêng với `selectedTable`.
  - Item actions dùng bảng con; Hoán đổi section dùng section cha.
  - Event `itemContext` không fetch schema section cha như một item source, tránh API/skeleton thừa.
- Source QA run `47540194987`: PASS, gồm browser desktop/mobile case `home_07 -> tool_home07products`.
- PHP release run `47540310231`: PASS.
- Astro canonical WordPress build run `47540586552`: PASS.
- Astro deploy run `47540696265`: PASS.
- Production read-only Builder QA run `47540861709`: PASS, errors=0.
  - Product ID kiểm thử: 82535.
  - itemContext: `tool_home07products · dòng 1`.
  - textCaption: `home_07 · chỉ sửa chữ có nguồn ESC Table...`.
  - sectionSummary: `home_07 · Đèn`.
  - section swap source: `home_07`.
- QA không Save/mutation CMS; thao tác Hoán đổi section chỉ mở nguồn rồi Hủy.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — production verified

# ChatGPT latest response — Aqua Thanh Xuân

- Thời điểm: 2026-12-05, Asia/Ho_Chi_Minh
- Project: aquathanhxuan.com
- Repository: ngocnhanvo/aquathanhxuan-actions@main
- Task: Kiểm tra nguồn danh sách sản phẩm trên trang chủ
- Verified source: ngocnhanvo/aquathanhxuan-astro@37ae5654b5bbeb98e553b40f36bfa06892d6b53b
- Evidence: Home_01 / Home_02 / Home_03 / Home_06 / Home_07, home02Products.ts, home02Catalog.ts, tablepress/getData.ts
- Live CMS TablePress readback: NOT TESTED
- Code or deploy changed: none
- Status: DONE for source analysis

## Nguyên văn phản hồi cuối dự định gửi

Tôi đã kiểm tra source Astro `master` của Aqua Thanh Xuân.

**Kết quả: danh sách sản phẩm trong khối `Home_02` được chọn theo từng ID sản phẩm trong TablePress/ESC Table, không phải tự động lấy toàn bộ sản phẩm của danh mục.**

Cụ thể, cơ chế hoạt động là:

- **TablePress `home_02products`:** lưu danh sách ID sản phẩm và thứ tự hiển thị.
- **API sản phẩm WooCommerce:** cung cấp thông tin thật như tên, ảnh, giá, tồn tại của sản phẩm.
- **API danh mục WooCommerce:** cung cấp danh mục và danh mục con cho phần điều hướng bên trái.

Điểm quan trọng là **thứ tự các sản phẩm được giữ theo thứ tự dòng trong TablePress**, không phụ thuộc thứ tự API trả về.

Các khối sản phẩm khác cũng dùng cấu hình chọn sản phẩm từ TablePress: **`Home_01` (Sale)** lấy các dòng sản phẩm trong bảng `home_01` rồi lọc những sản phẩm thực sự giảm giá; **`Home_03` (Combo)** đọc ID từ các bảng Product con; **`Home_06` và `Home_07`** dùng các bảng sản phẩm riêng.

**Lưu ý:** `home_02products` là tên bảng mặc định. Nếu mục `shortcode-products` của `home_02` chỉ đến bảng con `tool_*`, thì bảng con mới là nguồn chọn sản phẩm. Khi bảng chọn trống, mã hiện tại **không tự lấy sản phẩm thuộc danh mục để bù vào**.

Như vậy, **thêm một sản phẩm vào danh mục WooCommerce không làm nó tự xuất hiện trên trang chủ**; cần đưa ID sản phẩm vào đúng ESC Table rồi cập nhật bản build khi cần.

Nguồn kiểm tra: [Home_02.astro](https://github.com/ngocnhanvo/aquathanhxuan-astro/blob/37ae5654b5bbeb98e553b40f36bfa06892d6b53b/src/astro/tablepress/Home_02.astro#L18-L28), [hàm chọn Product ID](https://github.com/ngocnhanvo/aquathanhxuan-astro/blob/37ae5654b5bbeb98e553b40f36bfa06892d6b53b/src/lib/wordpress/tablepress/home02Products.ts#L22-L57) và [hàm dựng danh sách sản phẩm/danh mục](https://github.com/ngocnhanvo/aquathanhxuan-astro/blob/37ae5654b5bbeb98e553b40f36bfa06892d6b53b/src/lib/wordpress/tablepress/home02Catalog.ts#L119-L133).

Tôi đã xác nhận **logic trong source production**; chưa đọc trực tiếp các ID đang lưu trong WordPress TablePress ở thời điểm này. Không có thay đổi code hay deploy.

Chế độ code: auto-build  
Cổng ghi source: bypass  
Trạng thái: DONE — hoàn tất

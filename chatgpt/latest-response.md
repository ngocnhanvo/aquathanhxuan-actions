Xong rồi ông. Đợt tối ưu API giỏ hàng/checkout này đã lên production và QA cuối đã PASS.

- Backend PHP: áp dụng profile plugin nhẹ có kiểm soát cho CoCart add / update số lượng / delete / đổi variation; callback lạ và checkout/order vẫn fail-open để không ảnh hưởng nghiệp vụ.
- Astro: DELETE dùng luôn cart authoritative CoCart trả về, bỏ GET cart lần hai và bỏ refresh Woo lặp sau khi xóa. /cart?cart_key=... giờ hydrate client đúng nên không cần kéo CoCart trở lại SSR.
- Số đo production: add 3.316 ms, update quantity 3.000 ms, delete 2.685 ms; checkout có cart median TTFB 789 ms. Riêng delete đã loại chắc chắn một vòng CoCart GET khoảng 2,6 giây và cả refresh frontend lặp.
- Browser QA PASS: ảnh/giá/coupon MF5/tổng tiền đúng, COD-only, shipping selector vẫn tắt đúng cấu hình, login/create-account checkout vẫn ẩn, mobile 390px ổn, guest order-history giữ privacy, created_orders=0 và cleanup giỏ tạm PASS.

Run chính: PHP QA 47460591688, PHP deploy 47460649888, Astro QA 47460597084, production build 47460909760, deploy 47461003742, benchmark 47461257994, browser QA cuối 47461619810.

Nút thắt còn lại của add/update là WordPress bootstrap (~1,9–2,0s), không phải callback cart (~20ms). OPcache hiện full 128MB, hit rate 25,63%, và chưa có persistent object cache; đây là cơ hội lớn nhất cho giai đoạn tối ưu tiếp theo.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

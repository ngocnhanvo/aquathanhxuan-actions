Đã kiểm tra đúng cửa sổ **7 ngày: 01/12/2026 01:34 → 08/12/2026 01:34 (UTC+7)** trên cả 3 repo Aqua Thanh Xuân: Astro `master`, PHP `master`, Actions `main`. Các thay đổi Visual Builder tập trung gần như toàn bộ vào **05–07/12**; 01–04/12 không thấy đợt tối ưu Builder đáng kể.

| Nhóm | Tối ưu đã triển khai | Kết quả xác minh |
|---|---|---|
| **Cache + loading inspector (05/12)** | Cache đọc theo phiên, gộp request đang chạy, invalidation đúng nguồn sau Save; source đã cache không hiện skeleton lại; ẩn toàn bộ control khi còn loading; tách skeleton theo nguồn để đổi item/section không làm hỏng trạng thái khác. Commit tiêu biểu: `36224944`, `50f7a10d`, `5aba6638`, `99296332`. | Bộ regression cache/skeleton PASS toàn bộ. |
| **Chọn đúng item/field (05/12)** | Bỏ toast heuristic, chỉ mở text editor khi click đúng field editable; item readonly vẫn giữ viền xám, field sửa được viền xanh nét đứt; capability add/edit/remove/reorder hiển thị đúng theo source; toolbar section được thu gọn. | Native-cell/capability QA PASS. |
| **Footer trong Builder (05/12)** | Footer lấy đúng WordPress Info theo locale, cho sửa đúng tiêu đề/nhãn/liên hệ, draft preview + Hủy, mapping chính xác field đang chọn. | Footer source/write guards PASS. |
| **Giảm thời gian mở shell (06/12)** | Không quét toàn bộ Page ngay khi mở; danh sách Page tải rảnh sau. Không scan quyền TablePress hai lần. Builder lấy source bảng ngay từ bootstrap đã xác thực và tái dùng thay vì gọi REST lặp. Commit: `1f7a68ad`, `ea667246`, `6dbfd64d`, `dd6a8182`. | A/B plugin profile: TTFB shell trung bình **~1,74s** so với full stack **~3,49s**, giảm khoảng **50%**. |
| **Giảm plugin/PHP bootstrap (06/12)** | Builder shell chạy plugin profile gọn; endpoint snapshot-version và verify chỉ nạp ESC Table + ESC Visual Builder thay vì WooCommerce/admin stack đầy đủ. Commit: `b2416133`, `ca251216`, `09c8eaa3`. | Verify khoảng **2,92s → 0,93s (-68%)**; backend prepare khoảng **3,25s → 1,35s (-59%)**. |
| **Gom Product + vẫn giữ dữ liệu live (06/12)** | Gom union Product ID của cả Page, normalize một lần; nếu Product thay đổi mà chưa Build thì dùng authenticated `product-batch` POST để lấy dữ liệu canonical, tránh GET/CDN cache cũ. Commit: Astro `af85a82f`, `15fc3f14`; PHP `037d23a4`, `d48aae1f`. | Final benchmark run `47665627335` SUCCESS. Lần mở ổn định thứ hai đạt **~4,91s Builder-ready**. |
| **Không mất click đầu (07/12)** | Preview giữ và replay click/keyboard xảy ra trước khi module Builder/handshake sẵn sàng; PHP giữ selection chờ live editable rules và snapshot quyền cho module load muộn. Commit: Astro `2218e979`; PHP `5d8872c7`, `e9caba0e`. | QA production sau fix PASS; không còn phụ thuộc người dùng phải click lần hai. |

Điểm đáng chú ý còn lại là **cold path khi Product vừa thay đổi**. Ở benchmark cuối, lần đầu phải live-sync Product mất khoảng **5,25s**, làm Builder-ready lên khoảng **11,03s**; lần kế tiếp khi version đã khớp chỉ khoảng **4,91s**. Đây hiện là nút thắt lớn nhất còn có thể tối ưu tiếp, nhưng code đang cố ý ưu tiên **dữ liệu Product mới luôn xuất hiện trong Builder ngay cả khi chưa Build**.

Về độ an toàn: run hợp đồng Visual Builder `47665637974` SUCCESS, browser desktop/mobile PASS, 44 test dữ liệu PASS. Sau các fix click ngày 07/12, run production `47877776792` tiếp tục **Save/readback/reload/restore PASS**, `changed=3`, `restored=3`, `temporary_created=0`, `cleanup_remaining=0`.

**Kết luận:** đợt 05–07/12 đã cải thiện rõ cả **tốc độ, số request, plugin bootstrap, cache inspector và độ tin cậy thao tác**. Hiệu suất steady-state hiện khá tốt; nếu muốn tối ưu tiếp, mình sẽ ưu tiên chính xác **cold live Product sync**, không đụng lại các phần đã PASS.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất
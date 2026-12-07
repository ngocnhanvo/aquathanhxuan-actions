# Checkpoint — 3 trang pháp lý theo luồng đặt hàng/giao hàng

Thời điểm: 2026-12-08 Asia/Ho_Chi_Minh
Project: aquathanhxuan.com
Actions repo: ngocnhanvo/aquathanhxuan-actions@main
Astro production source: 2218e9795f15a3aaf7ba99ba463f190b5920b84f
PHP Builder source: e9caba0e32a41ff4c550c82a342675a052ba8925
Status: PASS

## Phạm vi nội dung
- /privacy — Page 83992 — support_privacy — 31 items.
- /terms — Page 83997 — support_terms — 32 items.
- /protectpolicy — Page 84000 — support_protectpolicy — 32 items.
- Luồng nghiệp vụ: giỏ hàng -> gửi thông tin nhận hàng -> xác nhận -> giao hàng; không thanh toán trực tuyến.
- Không mô tả lưu thẻ/CVV/OTP.
- Có vận chuyển, giới hạn chia sẻ dữ liệu giao nhận.
- Quyền dữ liệu: biết/xem/sửa/rút đồng ý/xóa/hạn chế theo phạm vi pháp luật.
- Marketing không mặc nhiên được gộp vào đồng ý phục vụ đơn hàng.

## Source / CMS
- Writer nội dung + read-before-write + update 3 ESC Table: 556e63a67b0056950e6e587b45b8abba73c06295.
- QA FAQ dùng textContent để kiểm cả nội dung accordion: b055b1b31c7ff4e77bbfc2324dfdec22a9ee1ed2.
- CMS writer run 47875559934 attempt 2: SUCCESS.
- CMS result: 3 tables current, 3 pages current, changed=0 trên verification run, temporary_created=0, cleanup_remaining=0.

## Production
- Build request: 2904095d658697cecd14ae19d28ec7f2dc9af555.
- Production build wrapper run 47876823640: SUCCESS.
- Production deploy run 47877008970: SUCCESS.
- Astro source không đổi; build refresh dữ liệu CMS trên SHA 2218e9795f15a3aaf7ba99ba463f190b5920b84f.

## Final QA
- Final QA request: da9d6a2a4420d940793498909b94a8856a2dac2e.
- Final QA run 47877776792: SUCCESS.
- privacy: public desktop/mobile PASS; Builder save/restore PASS.
- terms: public desktop/mobile PASS; Builder save/restore PASS.
- protectpolicy: public desktop/mobile PASS; Builder save/restore PASS.
- Final audit: changed=3, restored=3, temporary_created=0, cleanup_remaining=0.

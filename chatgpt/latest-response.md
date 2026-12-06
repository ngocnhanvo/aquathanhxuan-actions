Thời điểm: 2026-12-06 22:40 Asia/Ho_Chi_Minh
Project: aquathanhxuan.com
Repository: ngocnhanvo/aquathanhxuan-actions
Branch: main
Trạng thái công việc: DONE

Đã cải thiện bộ đếm thời gian Build Website của Aqua Thanh Xuân theo hướng mượt hơn ESC.vn:

- Đồng hồ hiển thị chạy bằng timer local riêng trong trình duyệt, cập nhật DOM mỗi 250ms nhưng số giây chỉ đổi theo giây thực.
- API trạng thái vẫn poll mỗi 5 giây nên không tăng tải WordPress.
- Không còn reset mốc thời gian sau mỗi lần poll cùng một build, tránh nhảy/giật số giây.
- Giữ nguyên link xem GitHub Actions trong lúc build.
- Bump asset version lên 1.2.7 để tránh cache JS cũ.
- Source PHP master hiện tại: a71d423a76ac25a9dbe93d3fbe2a86b997e8e8e9.
- Production PHP deploy: aquathanhxuan-actions run #117 / 47668123738, kết luận success. Syntax/regression test, FTPS release và readiness probe đều PASS.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

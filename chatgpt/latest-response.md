Thời điểm: 2026-12-07 15:12 Asia/Ho_Chi_Minh
Project: aquathanhxuan.com
Repository: ngocnhanvo/aquathanhxuan-actions
Branch: main
Trạng thái công việc: DONE

Đúng, nó bị vòng lặp CTA ngân sách và mình đã sửa xong trên production.

- Nguyên nhân: logic `asksForBudget()` đọc toàn bộ câu trả lời. Câu có “ngân sách linh hoạt” ở đầu và “cho biết thêm...” ở câu sau bị hiểu nhầm là Agent vẫn đang hỏi ngân sách.
- Đã sửa để chỉ coi là hỏi ngân sách khi **chính mệnh đề có từ ngân sách** đang yêu cầu ngân sách; đồng thời mở rộng nhận diện câu đang yêu cầu thông tin khác.
- PHP `master`: `7fcda565e958a0d5a8db5da982dc21f3b10abb8f`.
- Source QA run **47777042473**: PASS.
- PHP production release run **47777198574**: PASS.
- Live QA run **47778055097** chạy đúng chuỗi: **Tư vấn setup bể → Bể 60–120L → Nuôi cá/tép → Ngân sách linh hoạt** và PASS:
  - `AQUA_AGENT_LIVE_SETUP_BUDGET_NO_LOOP_PASS`
  - `AQUA_AGENT_LIVE_SETUP_COMPLETE_PASS`
  - cleanup lịch sử PASS.
- Sau khi chọn “Ngân sách linh hoạt”, 3 CTA ngân sách **không xuất hiện lại** nữa.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

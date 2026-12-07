Thời điểm: 2026-12-07 16:32 Asia/Ho_Chi_Minh
Project: aquathanhxuan.com
Repository: ngocnhanvo/aquathanhxuan-actions
Branch: main
Trạng thái công việc: DONE

Đúng, nhưng không phải chỉ vì thiếu bài viết tham khảo.

Mình kiểm tra code hiện tại thì nguyên nhân chính là **routing của flow setup**:

- Sau khi đã có **Bể 60–120L + Nuôi cá/tép**, state machine trả lại cho Planner.
- Planner hiện được phép trả `direct_response`.
- Nếu nó chọn `direct_response`, Agent **bỏ qua luôn `knowledge.search`, RAG và WooCommerce Product Skill**.
- Trong khi đó prompt lại cấm tự đoán “lọc này hợp bể 90L”, “đèn này đủ sáng”, “bể nên dùng loại kính nào”… nếu không có evidence.
- Kết quả là câu trả lời an toàn nhưng rất chung chung.

Production RAG hiện **không hề trống**: lần QA gần nhất có **463 tài liệu / 783 chunk tiếng Việt**. Vì vậy vấn đề không phải “không có knowledge”, mà là **nhánh setup hiện tại chưa bắt buộc dùng knowledge đó**. Ngoài ra mình chưa có bằng chứng rằng trong 463 tài liệu đã có bài thật sự chi tiết kiểu “setup bể 60–120L: kích thước bể, kính trong/đúc, lọc, đèn, sưởi, oxy…”; nếu thiếu loại bài này thì ngay cả khi gọi RAG, Agent vẫn không nên bịa.

Muốn nó tư vấn đúng kiểu bạn mong đợi, nên sửa theo hướng:

1. Sau khi có dung tích + mục đích, **không cho `direct_response` chung chung nữa**.
2. Bắt buộc chạy một luồng **Setup Advisor** có cấu trúc:
   - chọn 2–3 kích thước bể khả thi trong khoảng đã chọn;
   - kiểu bể/kính;
   - lọc;
   - đèn;
   - sưởi/oxy/CO₂/nền nếu liên quan;
   - rồi mới map sang sản phẩm WooCommerce thật.
3. Kết hợp **knowledge/RAG cho nguyên tắc setup** + **Product Skill/ProductDetail cho model, giá, thông số thật**.
4. Nếu thiếu dữ liệu thật sự ảnh hưởng quyết định, chỉ hỏi đúng 1 slot kế tiếp, ví dụ **loại cá/tép + số lượng**, chứ không trả lời vòng vo.
5. Nên bổ sung 1–vài bài chuẩn trong WordPress về setup từng nhóm bể để Agent có “xương sống” tư vấn, thay vì trông chờ model tự suy luận.

Tóm lại: **cần sửa flow trước, bổ sung bài viết sau**. Chỉ thêm bài viết mà không sửa routing thì vẫn có khả năng Agent không đọc bài đó.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

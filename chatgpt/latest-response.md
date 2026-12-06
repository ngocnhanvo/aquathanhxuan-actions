Đã kiểm tra hiệu suất trang preview sản phẩm Aqua Thanh Xuân (/preview/san-pham). Kết luận: hiệu suất hiện tại KHÔNG tốt.

- Server timing run 47600198170: preview HTTP/1.1 trả 200 nhưng TTFB 19.66–21.57s, total 19.86–21.77s; curl còn báo partial transfer (code 18). Cùng thời điểm /san-pham production TTFB 1.56–1.80s, total 1.77–2.00s.
- Server timing run 47600295419 với timeout 12s: cả 2 lượt /preview/san-pham chưa nhận byte đầu tiên (code 000, curl 28). /san-pham vẫn 200, TTFB 1.70–2.04s.
- Browser Playwright run 47599956832 fail với ERR_HTTP2_PROTOCOL_ERROR. Run 47600061368 ép HTTP/1.1 vẫn timeout page.goto 120s. Vì vậy không có FCP/LCP browser đáng tin; vấn đề xảy ra trước khi frontend render.
- API timing run 47600393292: WordPress Info 3.23s; Page san-pham 2.77s; categories 3.92s; menus 2.90s; products page 1 5.43s TTFB / 5.90s total; TablePress page 1 3.20s.
- Source diagnosis: src/lib/wordpress/livePreview.ts mỗi request preview chạy no-store, sau phase Info/Page/categories/menu lại gọi getProducts([], ..., true), khiến fetchAllPreviewProducts() quét toàn bộ sản phẩm (50 sản phẩm/trang, nhiều trang, batch 4) rồi getTablePress([], ..., true) tải toàn bộ TablePress và transform. Đây là khác biệt lớn so với /san-pham production vốn dùng deployed cache trong SSR.
- Kết luận kỹ thuật: bottleneck chính là server-side live preview fan-out tới WordPress, đặc biệt toàn bộ Product REST + TablePress; không phải CSS/JS/LCP frontend. Mức chậm khoảng >10x TTFB so với production và có lúc >12s không trả byte đầu tiên.
- Đã thêm QA read-only trong aquathanhxuan-actions: scripts/aqua-product-preview-performance.cjs, aqua-product-preview-performance.yml, aqua-product-preview-server-timing.yml, aqua-product-preview-api-timing.yml. Không sửa Astro/PHP production, không build/deploy.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

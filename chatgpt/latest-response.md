Đã hoàn tất yêu cầu: cho chỉnh sửa các chữ và tiêu đề Footer bằng ESC Visual Builder, không trộn nguồn WordPress Info với ESC Table.

- Project: aquathanhxuan.com.
- Astro production source ngocnhanvo/aquathanhxuan-astro@master: b228c3f8ccaef3b264d4a220db38a301187f3d4e.
- PHP production source ngocnhanvo/aquathanhxuan-php@master: 4a07438bda50fd74b6756a77e4efecaa8d7e7eec.
- PHP release run 47552812991: SUCCESS. WordPress-controlled Astro build run 47553070199: SUCCESS; actual Astro production deployment run 47553180970: SUCCESS.
- Footer WordPress Info cung cấp tám field: footer_title_featured, footer_title_support, footer_title_contact, footer_label_address, footer_label_phone, footer_label_email, footer_tagline, footer_copyright_prefix. Tên công ty/contact từ field Info native; nhãn liên kết thuộc ESC Table pub_aquafooterlinks.
- Live QA read-only run 47553840237: PASS errors=0; cả tám chữ và tên công ty click đúng field, viền xanh dương dashed, sửa nháp/hủy khôi phục, nhãn link ESC Table vào đúng text editor. Footer tagline 104 ký tự trùng WordPress Info nguồn.
- Controlled production Save/REST readback/restore run 47554938049: SUCCESS, screens=2 errors=0. Chỉ field footer_copyright_prefix được ghi thử hai request (giá trị gốc + QA rồi khôi phục gốc), REST readback PASS cả hai chiều, các field khác bất biến, cleanupRemaining=0. Chữ thử nghiệm không còn trên WordPress. Ghi chú: visual QA báo trạng thái role-status trống khi chờ; kiểm thử dựa trên REST xác minh nguồn live, vẫn PASS.
- Existing Visual Builder native PHP write/readback/version/rollback tests PASS, no CMS mutations by unit tests.
- Actions QA script fix: c040da66c105dd797b45dfbb41b37a39ad5f40f3 chọn nút Lưu WordPress duy nhất; e31f1aa3aefb2595fff51f341a6bcd0299bed3f9 dùng WordPress REST làm nguồn sự thật cho tagline; 5ecc3bfb3211740173935009c90b1481996521f1 bổ sung readback diagnostic.
- Không còn deployment đang chờ cho feature Footer; không cần chạy lại build.

Chế độ code: auto-build
Cổng ghi source: bypass
Trạng thái: DONE — hoàn tất

# Kiểm tra PaperFire 0.3.0 — 30/11/2026

Phạm vi: bộ khung/fixture tĩnh và bản đóng gói; chưa triển khai thuật toán cháy hoặc hiệu ứng cuối kỳ.

## Đã thực hiện

- Cài vite-plugin-singlefile 2.3.4, phiên bản hỗ trợ Vite 8 đang dùng; lockfile được cập nhật.
- npm test: **24 test thành công, 0 thất bại**.
- npm run build: thành công, dist chỉ có một index.html, dung lượng khoảng 561 KB; verify-singlefile xác nhận không còn tệp phụ và tham chiếu tĩnh bị cấm.
- Bản HTML đã nhúng JS/Three.js, CSS, shader, fixture và giấy phép Three.js; có chính sách không cho kết nối nạp tài nguyên ngoài tại runtime.
- Sao chép chỉ HTML vào một thư mục phục vụ riêng; kiểm tra HTTP tại /paperfire/ để mô phỏng đường dẫn dự án của GitHub Pages: giấy và lỗ hiển thị; click lỗ trả gone/không thể châm; đổi chế độ coverage hoạt động.
- Không ghi nhận console error/warn trong phiên HTTP kiểm tra bản đóng gói.
- Workflow Pages đã được chuẩn bị để test/build trước khi upload dist và deploy; các PR có workflow kiểm tra riêng.

## Giới hạn xác minh

- Công cụ trình duyệt chặn giao thức file://; chưa tự động kiểm tra thao tác nhấp đúp trực tiếp. Nhóm cần sao chép chỉ dist/index.html ra thư mục riêng, mở trên Chrome/Edge máy trình diễn và kiểm tra theo build-and-deploy.md.
- Chưa có kho GitHub được cấu hình trong phiên này; chưa thực hiện deployment thật. Sau khi đưa source vào kho, cần chọn Settings → Pages → Source → GitHub Actions rồi kiểm tra workflow.
- Kiểm tra tĩnh không phát hiện mọi đường dẫn được tạo động trong JS; CSP và kiểm tra trình duyệt bổ sung cho việc này. Tài nguyên bổ sung sau cần được import/nhúng và thử lại.
- Chưa đo FPS hoặc kiểm tra trên máy thi. Cảnh hiện chỉ dùng fixture, phép chọn chưa thực thi ignite.

Test bao phủ: schema/mask/UV/coverage/front/gone, seed cấu trúc, nguồn khói độc lập, emission theo diện tích/coverage, fixed-step/pause/timeScale/backlog và phát hiện tài nguyên ngoài HTML. Test hành vi mô hình thật vẫn thuộc TV1 khi triển khai.

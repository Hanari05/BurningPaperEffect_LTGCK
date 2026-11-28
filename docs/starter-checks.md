# Kết quả kiểm tra bộ khung

Kiểm tra khi chuẩn bị bàn giao bộ khung, trước khi triển khai mô hình và các hiệu ứng thật.

- `npm install --no-audit --no-fund`: thành công; tạo package-lock.json.
- `npm test`: 13 test thành công, 0 thất bại.
- `npm run build`: thành công; tạo bản dựng Vite.
- Build có thông báo chunk JavaScript lớn hơn 500 kB do phần dựng hình Three.js. Đây chưa phải số đo FPS hoặc kết luận về chất lượng tối ưu.
- Nội dung fixture chỉ là dữ liệu mẫu; không có test nào khẳng định thuật toán cháy hoặc hình ảnh lửa/khói đã hoàn thành.
- Chưa kiểm tra thủ công hình ảnh, thao tác chuột và hiệu năng trên máy trình diễn của nhóm. TV4 cần chạy preview và thực hiện các kiểm tra đó.
- Workflow GitHub đi kèm chưa chạy trên một kho GitHub thực tế; cần commit rồi kiểm tra kết quả Actions của nhóm.

Test bao phủ: miền giá trị snapshot, phiên bản, thứ tự ô, UV, hướng trục, chọn ô tại biên, nguồn chỉ có khói, tính theo diện tích khi đổi độ mịn lưới, bước thời gian ở nhiều FPS, timeScale, pause/reset và giới hạn backlog.

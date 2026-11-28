# Kiểm tra bộ khung PaperFire

Phạm vi: bộ khung dữ liệu và preview tĩnh; không phải nghiệm thu thuật toán cháy hoặc hiệu ứng cuối kỳ.

- npm ci: thành công, dùng package-lock.json đã cập nhật tên dự án.
- npm test: 21 test thành công, 0 thất bại.
- npm run build: thành công.
- Kiểm tra trình duyệt: tờ giấy xuất hiện; lỗ nhìn xuyên xuống nền; chọn lỗ trả gone/không thể châm; chọn phần giấy trả đúng cellId/UV; đổi chế độ coverage vẫn giữ lỗ; không ghi nhận console error/warn trong phiên kiểm tra.
- Build có cảnh báo chunk JavaScript >500 kB do phần dựng hình Three.js. Đây không phải lỗi build; chưa có kết luận FPS hoặc tối ưu trên máy thi.
- Chưa có mô hình cháy, hạt lửa/khói/tàn cháy hoặc UI điều khiển thời gian đầy đủ. Phép chọn hiện chỉ báo trạng thái, chưa thực thi ignite.
- Chưa chạy workflow trên kho GitHub thực tế hoặc thử trên máy trình diễn của nhóm. TV4 thực hiện khi đưa mã vào kho và tích hợp.

Các test mới bao phủ: schema v2, bảy phase, coverage/front, lỗ không còn nhiệt/vật liệu/emission, nguồn chỉ có khói, mask và chọn điểm, ngưỡng byte CPU/GPU, reset mask, UV/biên, rate theo diện tích và coverage đúng một lần. Năm test đồng hồ bước cố định được kế thừa.

Test mô hình thật do TV1 bổ sung: diễn biến theo thời gian, coverage không tăng, gone không truyền nhiệt/cháy lại, seed và trạng thái kết thúc. Hình ảnh tự nhiên và hiệu năng cần đánh giá khi các effect đã có.

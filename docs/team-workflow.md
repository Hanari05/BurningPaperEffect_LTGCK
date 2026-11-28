# Quy trình làm việc nhóm

## Khởi động song song

1. TV4 đưa bộ khung lên kho chung và kiểm tra cả nhóm chạy được cùng một phiên bản.
2. Cả nhóm duyệt data-contract.md. Đọc kỹ mục tọa độ, nguồn phát và thứ tự cập nhật.
3. TV1 bắt đầu CombustionModel từ SurfaceConfig. Trong lúc chờ, TV2/TV3 dùng fixture chung.
4. TV3 cung cấp pool/API hạt tối thiểu sớm cho TV2. Hai người không cùng viết lại ParticleSystem.
5. TV4 dựng bộ điều phối và lệnh UI bằng adapter, không sửa thuật toán các phần khác để “ghép tạm”.

## Các PR đầu tiên

| Nhánh gợi ý | Người | Phạm vi PR đầu | Người kiểm tra |
|---|---|---|---|
| feat/combustion-api | TV1 | CombustionModel khởi tạo/reset/snapshot đúng contract, chưa cần cháy đẹp | TV4 |
| feat/fire-preview | TV2 | FireEffect đọc fixture, có step/sync/reset/dispose | TV3 |
| feat/particle-core | TV3 | Pool, API hạt, WindField tối thiểu; thống nhất cách dùng cho lửa | TV2 |
| feat/scene-controller | TV4 | Chuyển main sang bộ điều phối, giữ chế độ fixture khi mô hình chưa xong | TV1 |

Đây là nhánh theo đầu việc ngắn, không phải bốn nhánh giữ riêng cả tháng. Ghép thường xuyên; sau khi PR vào main thì tạo nhánh mới từ main mới nhất.

## Quyền sở hữu và tránh xung đột

- Chỉ TV4 sửa main.js/SceneController trong một thời điểm. Thành viên khác thay đổi API bằng PR mô-đun kèm hướng dẫn kết nối.
- TV1 điều phối thay đổi shared/contracts, assertSnapshot và fixture. Người nhận dữ liệu phải duyệt.
- TV3 điều phối particles và WindField; TV2 góp yêu cầu qua PR/issue.
- Không tự nâng Three.js/Vite hoặc thay cấu hình surface trên nhánh hiệu ứng. Mở PR cấu hình riêng và cập nhật lockfile.
- Trước khi mở PR, cập nhật nhánh theo main và tự chạy test/build. Nếu chưa có npm dependencies thì npm ci trước.

## Điều kiện ghép PR

- Chạy được npm test và npm run build.
- Có mô tả đầu vào/đầu ra và thay đổi tham số.
- Hiệu ứng có ảnh/video và bước tái hiện. Các thay đổi mô hình có test hành vi phù hợp.
- Không có vòng requestAnimationFrame riêng trong effect.
- Không có phụ thuộc mạng khi chạy ứng dụng.
- Không có node_modules, dist, khóa truy cập hoặc tài nguyên không rõ nguồn.
- Ít nhất một người khác kiểm tra bản chạy; ghi giới hạn còn lại rõ ràng.

## Ghép theo mốc

- Tuần 1: gỗ + lửa + khói từ fixture, từng phần reset được.
- Tuần 2: thay fixture bằng snapshot mô hình thật; chạy một chu trình đủ giai đoạn và điều khiển gió.
- Tuần 3: đủ tính năng cốt lõi, debug và cấu hình chất lượng. Dừng thêm tính năng lớn.
- Tuần 4: sửa lỗi, đo máy trình diễn, hoàn thành báo cáo, thử bộ nộp và tập bảo vệ.

## Nội dung mỗi issue

Mục tiêu cụ thể; người phụ trách; phụ thuộc; file dự kiến sửa; tiêu chí nghiệm thu; ảnh/video hoặc log kiểm tra; liên kết PR.

## Bộ nộp

Commit mã nguồn và tài liệu gốc. Đưa ZIP bản chạy, PDF và video dự phòng vào GitHub Release. Kiểm tra cách mở đã thống nhất với giảng viên: bản build mặc định cần được phục vụ qua máy chủ cục bộ, không mặc định chạy bằng cách nhấp index.html.

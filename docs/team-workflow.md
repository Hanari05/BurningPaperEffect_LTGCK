# Quy trình nhóm — PaperFire

## Bắt đầu

1. TV4 đưa nội dung bộ khung PaperFire vào kho nhóm và xác nhận npm ci/test/dev chạy trên cả bốn máy.
2. Cả nhóm chốt contract v2.0.0; đọc kỹ coverage, gone, front và quy tắc mask CPU/GPU.
3. TV1 làm model theo API; TV2/TV3 dùng fixture, không đợi model thật.
4. TV3 bàn giao pool tối thiểu sớm cho TV2. TV4 lập một SceneController để ghép.
5. Điền tên và người review theo team-assignments.md.

## PR đầu tiên

| Nhánh | Người | Nội dung | Review |
|---|---|---|---|
| feat/paper-combustion | TV1 | Khởi tạo/reset/ignite/snapshot đúng hợp đồng | TV4 |
| feat/paper-fire | TV2 | FireEffect từ fixture; nhận gió; PaperMaterial giữ mask đúng | TV3 |
| feat/particle-core | TV3 | Pool và WindField tối thiểu cho cả nhóm | TV2 |
| feat/paper-controller | TV4 | SceneController, chọn điểm và chặn châm vào lỗ/tro | TV1 |

Nhánh ngắn theo tính năng, cập nhật từ main và ghép thường xuyên. Không giữ bốn bản main riêng tới cuối tháng.

## Quyền sửa và dữ liệu chung

TV4 điều phối main/SceneController/PaperMesh/PaperMask. TV1 điều phối contracts/paperRules/fixture/validator. TV2 sửa PaperMaterial/shader; đổi silhouette phải có TV4 review và cập nhật mask CPU cùng lúc. TV3 điều phối particles/WindField.

Không tự nâng thư viện hoặc đổi đơn vị/surface giữa nhánh hiệu ứng. Thay schema phải sửa cả kiểu, validator, fixture, docs và bên sử dụng. Không giữ fixture v1 bên đường chạy giấy.

## Điều kiện ghép

- npm test và npm run build thành công.
- Có bước tái hiện; thay đổi hình ảnh có ảnh/video.
- Giải thích thay đổi đầu vào/đầu ra và tham số.
- Picking/render cùng mask; không châm hoặc phát hạt ở gone.
- Reset/pause/thời gian/tài nguyên được kiểm tra theo phạm vi thay đổi.
- Không có vòng lặp riêng trong effect hoặc phụ thuộc CDN khi chạy.
- Không có node_modules/dist/bí mật/tài nguyên không rõ nguồn trong PR.
- Một thành viên khác kiểm tra trước khi ghép.

Mỗi issue ghi người làm, phụ thuộc, file sửa, tiêu chí nghiệm thu và PR. Mỗi người ghi báo cáo phần mình trong lúc làm; TV4 tổng hợp, không viết thay cả nhóm.

## Mốc và bộ nộp

Tuần 1 chạy chung fixture; tuần 2 có chu trình giấy cháy thật; tuần 3 đủ chức năng và dừng thêm tính năng lớn; tuần 4 kiểm thử, báo cáo, đóng gói và tập bảo vệ. Chi tiết ở team-assignments.md.

Thống nhất sớm với giảng viên cách mở bộ nộp. Build mặc định dùng máy chủ cục bộ, không mặc định double-click HTML. Commit mã và tài liệu gốc; đính kèm ZIP/PDF/video vào Release; kiểm tra máy trình diễn khi không có mạng sau khi đã cài/đóng gói tài nguyên.

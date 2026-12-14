# Chương 05 — Tích hợp, kết quả và bàn giao

## 5.1 Môi trường và cách chạy

Bản kiểm tra lấy từ nhánh `feat/paper-controller`, dùng bàn giao TV3 ở commit `65aeb69`. Môi trường và số liệu đo thực tế được ghi trong [bảng kiểm TV4](../test-checklist.md).

```powershell
npm ci
npm test
npm run build
```

Mở `dist/index.html` bằng Chrome hoặc Edge hỗ trợ WebGL2. Khi phát triển, dùng `npm run dev`. Khi đóng gói, `dist` chứa một HTML, với toàn bộ mã, shader, CSS, dữ liệu và giấy phép Three.js được nhúng.

## 5.2 Kiểm chứng tích hợp

Cảnh mặc định dùng fixture v2.0.0. Hình bên dưới ghi nhận lửa thử ở vùng có `fireIntensity`, khói từ TV3 và lỗ cho thấy lưới nền. Chế độ coverage làm nổi rõ ô còn giấy. Raycast trả một giao điểm trên hình học nền, vì vậy `PaperMask` kiểm tra cùng ngưỡng byte của shader trước khi cho phép gửi lệnh.

![Cảnh mẫu sau khi hệ khói đã hoạt động](../images/paper/02-fixture-effects.png)

Mọi cập nhật dùng một RAF. Model/snapshot, hiệu ứng, texture, picking và renderer chạy theo thứ tự mô tả trong [chương 01](01-overview.md). Trong bản mẫu, nhấp ô có thể cháy hiển thị kết quả kiểm tra và trạng thái chờ model. Test điều phối dùng model kiểm thử để đi qua cả chấp nhận, từ chối và reset với lệnh đang chờ. Các ca trình duyệt và thống kê GPU được ghi trong [bảng kiểm](../test-checklist.md).

## 5.3 Đóng gói và triển khai

`verify-singlefile.mjs` kiểm tra thư mục đầu ra và tham chiếu tài nguyên. Phép thử `file://` dùng bản sao HTML trong thư mục riêng trên Edge và chặn yêu cầu HTTP(S). Bản này cũng được kiểm tra qua HTTP tại đường dẫn con `/paperfire/`. Kho có workflow build/deploy cho GitHub Pages. Bước ghép `main`, xác minh workflow trên kho nhóm và tạo Release thực hiện sau khi bản chung qua review. Hướng dẫn chi tiết nằm trong [tài liệu đóng gói](../build-and-deploy.md).

## 5.4 Đối chiếu với yêu cầu

| Yêu cầu | Minh chứng hiện có | Phần cần ghép hoặc xác minh |
|---|---|---|
| Tờ giấy, UV, cảnh và hai mặt | Test bốn đỉnh, pháp tuyến, raycast hai phía, hình giấy nguyên | Kiểm tra với vật liệu TV2 trong bản chung |
| Chọn vị trí, chặn lỗ và tro | Test `PaperMask`, kiểm thử trình duyệt và ảnh coverage | Châm với nguồn nhiệt thật sau khi ghép TV1 |
| Gió, khói và tàn | Module TV3, test gió/hạt và cảnh chung | Đo lại với dữ liệu model thật |
| Debug, pause, reset và tốc độ | Bảng kiểm, thống kê và test hàng đợi | Nghiệm thu trên máy trình diễn |
| Lửa, cháy lan và giảm coverage theo thời gian | Fixture có đủ phase, lửa thử đọc nguồn hoạt động | Mô hình TV1, lửa TV2 và kiểm chứng chu trình thật |
| HTML độc lập và GitHub Pages | Build một tệp, `file://`, HTTP đường dẫn con | URL cùng kết quả deploy thật và tệp đính kèm Release |

## 5.5 Giới hạn và hướng phát triển

Mặt giấy giữ phẳng và coverage có độ phân giải theo ô. Khói và tàn dùng hiệu ứng đồ họa, gió ảnh hưởng chuyển động hạt. Khi tiếp nhận `CombustionModel` và `FireEffect`, kiểm tra lại điều kiện biên, lệnh châm tại lỗ mới, biến thiên coverage, khói khi hết lửa và reset sau một lượt cháy. Đo lại quality trên máy dùng để trình diễn. Sau khi nhận đủ chương 02–04 và nghiệm thu Pages, ghép báo cáo PDF, quay video chu trình thật và đính kèm `dist/index.html` cùng bộ ZIP vào Release của nhóm.

# Thư viện và tài nguyên bên thứ ba

## Các phụ thuộc của bộ khung

| Thư viện | Phiên bản đã ghim | Vai trò | Giấy phép | Nguồn chính thức |
|---|---|---|---|---|
| Three.js | 0.187.0 | Dựng hình WebGL | MIT | https://github.com/mrdoob/three.js |
| Vite | 8.4.0 | Phát triển và đóng gói | MIT | https://github.com/vitejs/vite |
| vite-plugin-singlefile | 2.3.4 | Nhúng JS/CSS vào một HTML | MIT | https://github.com/richardtallent/vite-plugin-singlefile |

Phiên bản được kiểm tra từ npm registry khi soạn bộ khung: https://registry.npmjs.org/three/latest và https://registry.npmjs.org/vite/latest. Sau khi tạo lockfile, npm ci dùng phiên bản trong lockfile thay vì truy vấn latest.

Giữ thông báo bản quyền/giấy phép của thư viện khi phân phối. Giấy phép Three.js có trong licenses/three-LICENSE.txt và được nhúng đầy đủ trong script dữ liệu third-party-licenses của HTML đầu ra. Giấy phép công cụ đóng gói được lưu trong licenses/vite-plugin-singlefile-LICENSE.txt. Vite là công cụ phát triển, không phải mã mô phỏng nhóm tự viết. Các phụ thuộc gián tiếp được ghi trong package-lock.json; nếu nhóm phân phối thêm công cụ/dependencies thì cần giữ giấy phép tương ứng.

## Tài nguyên của nhóm

Bộ khung chưa dùng texture, mô hình hoặc âm thanh tải ngoài. Mặt giấy, shader nền và texture dữ liệu preview được tạo bằng mã; không dùng ảnh giấy tải ngoài. Fixture, adapter, đồng hồ và tài liệu là phần soạn cho bộ khung dự án.

Khi bổ sung tài nguyên, ghi tên tệp, tác giả, URL nguồn, giấy phép và thay đổi của nhóm vào bảng sau. Không suy luận rằng mọi ảnh tìm trên mạng đều được phép đóng gói vào sản phẩm.

| Tệp/tài nguyên | Tác giả | Nguồn | Giấy phép/quyền sử dụng | Chỉnh sửa |
|---|---|---|---|---|
| Chưa bổ sung | — | — | — | — |

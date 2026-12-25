# PaperFire — Mô phỏng giấy cháy 3D

**[🔥 Mở PaperFire trên GitHub Pages](https://hanari05.github.io/BurningPaperEffect_LTGCK/)** · **[⬇️ Tải PaperFire.html để chạy offline](https://github.com/Hanari05/BurningPaperEffect_LTGCK/releases/latest/download/PaperFire.html)** · [Cài đặt và đóng gói](#build) · [Tài liệu kỹ thuật](#docs)

PaperFire là đồ án cuối kỳ môn Lập trình game, hướng đến **Level 3**. Nhóm sử dụng JavaScript, Three.js và GLSL để mô phỏng quá trình một tờ giấy bắt lửa, cháy lan, cong mép, tạo lỗ thủng và để lại tro. Bạn có thể châm nhiều điểm, đổi góc nhìn và theo dõi từng giai đoạn từ lúc giấy nóng lên đến khi than nguội.

## Trải nghiệm trong một phút

1. [Mở bản trực tuyến](https://hanari05.github.io/BurningPaperEffect_LTGCK/) bằng Chrome hoặc Edge có hỗ trợ WebGL 2.
2. Nhấp lên giấy hoặc chọn **Châm giữa giấy**. Kéo để xoay camera 360° và cuộn để thu phóng.
3. Chọn **Ngang** để quan sát khói, tàn lửa bay lên và tro rơi xuống. Chọn **Từ trên** để xem vùng cháy lan và phần giấy đã mất.
4. Khi giấy cháy hết, tăng tốc độ gió lên khoảng **0,49 m/s** để thấy các mảnh tro nhẹ bị cuốn lên rồi lắng xuống.
5. Chọn **D · Hai điểm châm** rồi nhấn **Chạy mẫu**. Nhấn **P** để ẩn bảng điều khiển và quan sát hai vùng cháy gặp nhau.

## Các hiệu ứng phối hợp trên tờ giấy

| Thành phần | Cách mô phỏng |
| --- | --- |
| Cháy lan | Lưới nhiệt 64 × 48 theo dõi nhiệt, nhiên liệu, than và tro. Nguồn yếu có thể không bén. Vùng còn nhiên liệu có thể được châm lại sau khi tự tắt. |
| Hình dạng và vật liệu | Mặt giấy cong theo mức hư hại. Mặt nạ 512 × 384 xác định phần còn lại của giấy và chặn thao tác châm vào lỗ. |
| Lửa và ánh sáng | Shader tạo nhiều lớp màu, biến thiên độ cao và chuyển động theo cụm. Marching Squares nội suy đường biên lửa. Ánh sáng trên nền thay đổi theo lửa và than nóng. |
| Khói và tàn lửa | Các hệ hạt có thời gian sống riêng. Khói vẫn có thể sinh ra khi giấy cháy âm ỉ. Tàn lửa bay lên, nguội dần rồi biến mất. |
| Tro rơi | Mảnh tro 3D sinh từ vùng giấy vừa mất, xoay và trôi theo gió. Mảnh lớn có thể vỡ khi chạm nền. Tro nguội đọng lại cho đến khi đặt lại. |

### Bốn kịch bản có sẵn

| Mẫu | Hiện tượng cần quan sát |
| --- | --- |
| **A · Nhiệt yếu** | Nguồn nhiệt không đủ để giấy bắt lửa. |
| **B · Châm giữa giấy** | Toàn bộ quá trình cháy lan, thủng giấy, rơi tro và tắt lửa. |
| **C · Cháy rồi tự tắt** | Đám cháy nhỏ tắt khi giấy vẫn còn nhiên liệu. |
| **D · Hai điểm châm** | Hai vùng cháy lan đồng thời rồi gặp nhau. |

**Chạy mẫu** khôi phục giấy, đưa tốc độ về 1×, tắt gió, chọn lại bề mặt giấy và chạy ngay. **Đặt lại** giữ góc nhìn, gió, tốc độ và trạng thái tạm dừng. Nếu đang dừng, nhấn **Tiếp tục** sau khi châm.

### Điều khiển và trình diễn

| Thao tác | Chức năng |
| --- | --- |
| **P** | Bật hoặc thoát chế độ trình diễn. Di chuột hoặc chạm vào cảnh để hiện thanh công cụ. |
| **F** | Bật hoặc thoát toàn màn hình nếu trình duyệt hỗ trợ. |
| **G** | Ẩn hoặc hiện lưới nền. |
| **H** | Đưa camera về góc chéo mặc định. |
| **Phím cách** | Tạm dừng hoặc tiếp tục khi tiêu điểm ở cảnh. |
| **Ẩn tro / Hiện tro** | Bật tắt riêng lớp tro rơi và tro đọng để so sánh với tàn lửa bay lên. |
| **Trường dữ liệu** | Xem mức nóng, nhiên liệu, than, phần giấy còn lại, biên cháy hoặc trạng thái. |
| **Thống kê** | Theo dõi FPS, thời gian xử lý, số hạt và tài nguyên dựng hình. |

Mức **Cân bằng** được chọn mặc định. Trước khi châm, đổi chất lượng có hiệu lực ngay. Trong hoặc sau một lượt cháy, mức mới sẽ áp dụng khi **Đặt lại** hoặc **Chạy mẫu** để giữ các hạt đang hiển thị. Chọn lại mức hiện tại để hủy thay đổi đang chờ.

<a id="offline"></a>
## Chạy ngoại tuyến bằng một file HTML

[Tải trực tiếp **PaperFire.html**](https://github.com/Hanari05/BurningPaperEffect_LTGCK/releases/latest/download/PaperFire.html) từ [GitHub Releases](https://github.com/Hanari05/BurningPaperEffect_LTGCK/releases/latest). Sau khi tải xong, nhấp đúp vào file để mở bằng Chrome hoặc Edge có hỗ trợ WebGL 2. Không cần Internet, Node.js, máy chủ localhost hay file cài đặt Windows.

| Tệp | Mục đích |
| --- | --- |
| `index.html` ở thư mục gốc của mã nguồn | Điểm vào của Vite khi phát triển. Dùng `npm run dev`. |
| `dist/index.html` sau khi build | Bản chạy độc lập đã nhúng JavaScript, Three.js, CSS, shader và dữ liệu. Có thể sao chép riêng hoặc đổi tên thành `PaperFire.html`. |

**Nếu tải Code → Download ZIP**, bạn nhận mã nguồn. Hãy giải nén và làm theo hướng dẫn bên dưới để tạo bản ngoại tuyến. Khi bàn giao, nên kiểm tra bằng cách sao chép riêng file đã build sang một thư mục trống, ngắt mạng và chạy thử mẫu B.

<a id="build"></a>
## Cài đặt và đóng gói từ mã nguồn

Nhóm dùng Node.js 24 và npm. Các phiên bản thư viện được ghim trong `package-lock.json`. Lần cài đặt đầu tiên cần kết nối mạng nếu máy chưa lưu sẵn các gói.

```sh
git clone https://github.com/Hanari05/BurningPaperEffect_LTGCK.git
cd BurningPaperEffect_LTGCK
npm ci
npm run dev
```

Mở địa chỉ localhost do Vite hiển thị. Để tạo bản bàn giao, chạy các lệnh sau trong thư mục dự án.

```sh
npm test
npm run build:offline
```

Lệnh build tự kiểm tra thư mục `dist` chỉ có một file HTML độc lập. Dùng `npm run verify:singlefile` để kiểm tra lại hoặc `npm run preview` để xem bản build qua máy chủ cục bộ.

### Triển khai GitHub Pages

[Workflow triển khai](.github/workflows/deploy-pages.yml) chạy khi có thay đổi trên `main` hoặc khi kích hoạt thủ công. GitHub Actions cài thư viện, chạy kiểm thử, tạo bản HTML và xuất bản nội dung `dist` lên [GitHub Pages](https://hanari05.github.io/BurningPaperEffect_LTGCK/). Theo dõi [lịch sử các lần triển khai](https://github.com/Hanari05/BurningPaperEffect_LTGCK/actions/workflows/deploy-pages.yml).

## Kiến trúc và giới hạn

`SceneController` cập nhật mô hình theo bước cố định 1/60 giây. Các hiệu ứng cùng đọc trạng thái giấy ở mỗi bước. Hệ thống tái sử dụng hạt và dùng `InstancedMesh` để vẽ nhiều mảnh tro. Cấu hình mặc định cho phép tối đa 832 hạt lửa, 1.280 hạt khói và 64 tàn lửa cùng lúc.

Đây là mô phỏng đồ họa thời gian thực. Gió tác động lên lửa, khói, tàn và tro. Mô hình truyền nhiệt trên giấy hiện độc lập với gió. Khói được dựng bằng hạt, độ dày lớp tro là xấp xỉ và mỗi mảnh tro nhẹ có thể được gió nhấc lên lại một lần.

## Nhóm thực hiện

| Thành viên | Đóng góp chính |
| --- | --- |
| Lan · TV1 | Truyền nhiệt, cháy lan, tiêu hao vật liệu, mặt nạ giấy và kiểm thử vòng đời cháy. |
| Uy · TV2 | Hình dáng và màu lửa, shader giấy, viền than hồng và ánh sáng. |
| Diệp · TV3 | Hệ hạt, khói, tàn lửa bay lên và trường gió. |
| Hân · TV4 | Hình học giấy cong, camera, tương tác, tro rơi, tích hợp hiệu ứng, trình diễn, kiểm thử và đóng gói. |

<a id="docs"></a>
## Tài liệu kỹ thuật

- [Cấu trúc thư mục](docs/project-structure.md) · [Hợp đồng dữ liệu](docs/data-contract.md) · [Kiến trúc và tọa độ UV](docs/report/01-overview.md)
- [Mô hình cháy](docs/combustion-model.md) · [Bảng tham số](docs/parameters.md) · [Ngân sách hạt](docs/particle-budgets.md)
- [Lửa và vật liệu](docs/tv2-handoff.md) · [Khói và tàn lửa](docs/tv3-handoff.md)
- [Kiểm thử tích hợp](docs/test-checklist.md) · [Đóng gói và triển khai](docs/build-and-deploy.md) · [Thông báo thư viện bên thứ ba](THIRD_PARTY_NOTICES.md)
- [Phân công](docs/team-assignments.md) · [Quy trình làm nhóm](docs/team-workflow.md) · [Kết quả tích hợp](docs/report/05-results.md)

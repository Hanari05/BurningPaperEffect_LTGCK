# PaperFire — mô phỏng giấy cháy Level 3

Dự án JavaScript/Three.js cho nhóm 4 người. Đối tượng bắt buộc: **tờ giấy**. Phạm vi: lửa, khói, viền than hồng, tàn cháy, cháy lan và vật liệu bị mất tạo lỗ thủng.

**Bản ghép bốn thành viên · `feat/controller-final`**

Nhấp vào giấy hoặc chọn **Châm giữa giấy**. Giấy cong, đổi màu và thủng theo mặt nạ 512 × 384. Đèn chiếu theo lửa và than nóng. Tàn bay lên và tro rơi là hai hệ riêng. Tro nguội nằm lại trên nền cho tới khi đặt lại. Gió điều khiển hình ảnh lửa, khói, tàn và tro. Mô hình lan nhiệt hiện độc lập với gió.

## Trình diễn

- **Chạy mẫu** bắt đầu lượt mới ở 1×, gió 0, bề mặt giấy và áp dụng chất lượng đang chọn. A thử nguồn nhiệt yếu, B châm tâm, C cháy rồi tự tắt, D châm hai điểm đồng thời.
- **P** chuyển giữa toàn bộ giao diện và cảnh trình diễn. Di chuột hoặc chạm vào cảnh để hiện thanh điều khiển. **G** bật/tắt lưới, **H** về góc chéo, **F** chuyển toàn màn hình nếu trình duyệt hỗ trợ. Phím cách dừng/tiếp tục khi tiêu điểm ở cảnh.
- **Đặt lại** giữ góc nhìn, gió, tốc độ và trạng thái tạm dừng. Khi đang dừng hãy chọn **Tiếp tục** để nguồn nhiệt bắt đầu tác động.
- Trước khi châm, chất lượng thay đổi ngay. Trong hoặc sau lượt cháy, lựa chọn mới chờ **Đặt lại** hoặc **Chạy mẫu**. Chọn lại mức hiện tại để hủy.
- Chọn **Ngang** để quan sát tro rơi, **Từ trên** để kiểm tra lỗ. Khi tàn, tăng gió lên 0,49 m/s để thử cuốn tro nhẹ. Mở **Thống kê** để kiểm tra số hạt và thời gian dựng hình.

## Chạy dự án

Yêu cầu Node.js 24 LTS hoặc Node >=22.12.0 tương thích các dependency đã ghim.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị. Chọn **Châm giữa giấy**, đợi tâm thủng, thử **Từ trên** và **Giấy còn lại**. Xem các ca so sánh trong [bảng kiểm tra TV4](docs/test-checklist.md).

```sh
npm test
npm run build
npm run preview
```

**Phát triển:** dùng localhost qua npm run dev. **Bản chạy bàn giao:** npm run build tạo duy nhất dist/index.html để mở trực tiếp hoặc deploy Pages. Index.html ở gốc là mã nguồn; chỉ bản trong dist đã được đóng gói. Máy nhận bản HTML không cần Node/Vite. Xem docs/build-and-deploy.md để kiểm tra file:// và bật Pages.

## Mở trực tiếp và GitHub Pages

```sh
npm run build:offline
```

Lấy `dist/index.html`, sao chép ra một thư mục riêng rồi nhấp đúp bằng trình duyệt hỗ trợ WebGL2. Bundle nhúng mã, Three.js, CSS, shader và dữ liệu. Xem [bảng kiểm tra TV4](docs/test-checklist.md) để đối chiếu phép thử `file://` và môi trường đo.

GitHub Pages dùng GitHub Actions. Workflow `deploy-pages.yml` chạy khi cập nhật `main` hoặc gọi thủ công. [Chạy trực tiếp GitHub Pages](https://hanari05.github.io/BurningPaperEffect_LTGCK/)

## Tài liệu cần đọc

- [Đóng gói và GitHub Pages](docs/build-and-deploy.md): mở một HTML, quy tắc assets và workflow.
- [Hợp đồng dữ liệu](docs/data-contract.md): tọa độ, mask, cháy lan, nguồn phát và API.
- [Cấu trúc thư mục](docs/project-structure.md): tệp đã có và tệp dự kiến.
- [Phân công chi tiết](docs/team-assignments.md): công việc, tệp bàn giao và mốc nghiệm thu của bốn người.
- [Quy trình làm nhóm](docs/team-workflow.md): chia quyền sửa, PR và tích hợp.
- [Bàn giao lửa và vật liệu](docs/tv2-handoff.md) và [bàn giao hệ hạt](docs/tv3-handoff.md).

## Ai tiếp nhận phần nào?

| Thành viên | Phần chính | Dùng ngay từ bộ khung |
|---|---|---|
| Lan | Cháy lan, tiêu thụ giấy, coverage, biên cháy | contracts, paperRules, validator, SimulationClock |
| Uy | Lửa, vật liệu giấy, viền than hồng và lỗ thủng | PaperMaterial, shader giấy và fixture |
| Diệp | Pool hạt, khói, tàn cháy và trường gió | API pool/effect và fixture/nguồn phát |
| Hân | Tạo hình tờ giấy, UV, cảnh, chọn điểm, điều khiển, tích hợp, đóng gói | PaperMesh, PaperSurface, PaperMask, SceneController |

Trọng tâm hình ảnh: cháy từ nơi châm, đường biên không đều, khói ở vùng âm ỉ, giấy bị mất để lộ nền. Cong giấy, mảnh giấy tách rời, tro rơi có va chạm và mô phỏng chất lưu là phần mở rộng, không thuộc mốc bắt buộc 4 tuần.

## Bàn giao

Xem [kiến trúc và ánh xạ UV](docs/report/01-overview.md), [kết quả tích hợp](docs/report/05-results.md) và [bàn giao TV3](docs/tv3-handoff.md). ZIP bản chạy, báo cáo tổng hợp PDF và video trình diễn cuối được lưu ở GitHub Release sau khi ghép và nghiệm thu bản chung.

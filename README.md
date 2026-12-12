# BurningPaper — bộ khung mô phỏng giấy cháy Level 3

Dự án JavaScript/Three.js cho nhóm 4 người. Đối tượng bắt buộc: **tờ giấy**. Phạm vi: lửa, khói, viền than hồng, tàn cháy, cháy lan và vật liệu bị mất tạo lỗ thủng.

**Bản tích hợp TV4 · `feat/paper-controller`**

`SceneController` điều phối camera, picking, gió, khói và tàn cháy của TV3 cùng lửa thử trên fixture v2.0.0. Có thể đổi góc nhìn, chỉnh gió, tạm dừng, đổi tốc độ, xem các trường dữ liệu và thống kê. **Đặt lại** khôi phục giấy nguyên 64×48. **Nạp mẫu** khôi phục cảnh có lỗ, tro và nguồn hiệu ứng đã định trước.

Khi ghép mô hình `CombustionModel` của TV1, đường chạy chính đọc snapshot thật và gửi lệnh châm vào model. Bản hiện tại chạy trên fixture nên thao tác châm chỉ kiểm thử picking. Lửa đang hiển thị là dấu nguồn thử, chờ `FireEffect` của TV2.

## Chạy dự án

Yêu cầu Node.js 24 LTS hoặc Node >=22.12.0 tương thích các dependency đã ghim.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị. Dùng **Từ trên** và chế độ **Giấy còn lại** để nhấp thử lỗ hoặc ô tro, sau đó **Đặt lại** và chọn lại cùng vị trí. Xem hướng dẫn và kết quả trong [bảng kiểm tra TV4](docs/test-checklist.md).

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

Để deploy: trong kho nhóm, chọn **Settings → Pages → Source → GitHub Actions**. Workflow `deploy-pages.yml` chạy khi ghép `main` hoặc được gọi thủ công. Trạng thái của bản TV4 được ghi trong [chương 05](docs/report/05-results.md).

## Tài liệu cần đọc

- [Đóng gói và GitHub Pages](docs/build-and-deploy.md): mở một HTML, quy tắc assets và workflow.
- [Hợp đồng dữ liệu](docs/data-contract.md): tọa độ, mask, cháy lan, nguồn phát và API.
- [Cấu trúc thư mục](docs/project-structure.md): tệp đã có và tệp dự kiến.
- [Phân công chi tiết](docs/team-assignments.md): công việc, tệp bàn giao và mốc nghiệm thu của bốn người.
- [Quy trình làm nhóm](docs/team-workflow.md): chia quyền sửa, PR và tích hợp.
- [Dữ liệu mẫu](docs/fixtures/paper-snapshot.v2.json): dùng chung cho shader, effect và UI.

## Ai tiếp nhận phần nào?

| Thành viên | Phần chính | Dùng ngay từ bộ khung |
|---|---|---|
| Lan | Cháy lan, tiêu thụ giấy, coverage, biên cháy | contracts, paperRules, validator, SimulationClock |
| Uy | Lửa, vật liệu giấy, viền than hồng và lỗ thủng | PaperMaterial, shader giấy và fixture |
| Diệp | Pool hạt, khói, tàn cháy và trường gió | API pool/effect và fixture/nguồn phát |
| Hân | Tạo hình tờ giấy, UV, cảnh, chọn điểm, điều khiển, tích hợp, đóng gói | PaperMesh, PaperSurface, PaperMask, preview |

Trọng tâm hình ảnh: cháy từ nơi châm, đường biên không đều, khói ở vùng âm ỉ, giấy bị mất để lộ nền. Cong giấy, mảnh giấy tách rời, tro rơi có va chạm và mô phỏng chất lưu là phần mở rộng, không thuộc mốc bắt buộc 4 tuần.

## Bàn giao

Xem [kiến trúc và ánh xạ UV](docs/report/01-overview.md), [kết quả tích hợp](docs/report/05-results.md) và [bàn giao TV3](docs/tv3-handoff.md). ZIP bản chạy, báo cáo tổng hợp PDF và video trình diễn cuối được lưu ở GitHub Release sau khi ghép và nghiệm thu bản chung.

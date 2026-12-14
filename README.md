# PaperFire — mô phỏng giấy cháy Level 3

Dự án JavaScript/Three.js cho nhóm 4 người. Đối tượng bắt buộc: **tờ giấy**. Phạm vi: lửa, khói, viền than hồng, tàn cháy, cháy lan và vật liệu bị mất tạo lỗ thủng.

**Bản tích hợp TV4 · `feat/paper-controller`**

Nhấp vào tờ giấy để châm, hoặc bấm **Châm giữa giấy** để nhóm cùng kiểm tra UV (0.5, 0.5). Ô đã chọn cập nhật trạng thái và độ phủ theo thời gian. Khi ô đó đã thủng, châm lại sẽ bị chặn. **Đặt lại** khôi phục giấy nguyên 64 × 48 và giữ lựa chọn camera, tốc độ, gió, chất lượng và trạng thái tạm dừng.

`SceneController` chạy `CombustionModel` theo bước 1/60 giây. Mỗi bước tạo nguồn từ cùng snapshot cho lửa, khói và tàn. Trước khi vẽ, `FireLight` dùng nguồn mới nhất để chiếu nền theo lửa và than hồng. Mở **Thống kê** để xem cường độ đèn và số hạt từng hệ. Dữ liệu mẫu chỉ dùng cho kiểm thử.

## Bắt đầu vòng cải thiện

Trong bản clone của nhóm, hãy lưu công việc đang làm trước khi chuyển nhánh. Khi bản tích hợp chưa vào `main`, mỗi thành viên tạo nhánh riêng từ cùng mốc. Ví dụ cho Lan

```sh
git fetch origin
git switch -c feat/combustion-v2 origin/feat/paper-controller --no-track
```

Uy và Diệp thay tên nhánh mới bằng `feat/fire-visual-v2` và `feat/particle-v2`. Dùng `git push -u origin HEAD` khi sẵn sàng chia sẻ nhánh của mình. Nếu mở PR trước khi TV4 vào `main`, chọn nhánh đích `feat/paper-controller` để người review chỉ thấy phần cải thiện. Kiểm tra lại nhánh đích khi TV4 đã vào `main`.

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

GitHub Pages dùng GitHub Actions. Workflow `deploy-pages.yml` chạy khi cập nhật `main` hoặc gọi thủ công. Push riêng nhánh TV4 giữ nguyên bản Pages đang công bố.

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

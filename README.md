# BurningPaper — bộ khung mô phỏng giấy cháy Level 3

Dự án JavaScript/Three.js cho nhóm 4 người. Đối tượng bắt buộc: **tờ giấy**. Phạm vi: lửa, khói, viền than hồng, tàn cháy, cháy lan và vật liệu bị mất tạo lỗ thủng.

**Bản bộ khung: 0.3.0.**

**Bộ khung đã có:** hợp đồng dữ liệu v2.0.0, phân công, fixture bảy trạng thái, validator, đồng hồ bước cố định, mặt giấy đúng UV, PaperMask cho phép chọn, shader nền hiển thị giấy/than/viền nóng/lỗ thủng và các test nền tảng. Đã bổ sung build một tệp HTML, kiểm tra bản đóng gói và workflow GitHub Pages.

**Nhóm cần phát triển tiếp:** thuật toán cháy theo thời gian, hệ hạt lửa/khói/tàn cháy, trường gió, SceneController, bảng điều khiển và hình ảnh hoàn chỉnh. Preview hiện tại là **cảnh tĩnh dùng dữ liệu mẫu**, không phải quá trình cháy đã hoàn thành.

## Chạy dự án

Yêu cầu Node.js 24 LTS hoặc Node >=22.12.0 tương thích các dependency đã ghim.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị. Chuyển các chế độ quan sát và nhấp vào giấy/lỗ thủng để kiểm tra. Phần viền đang phát sáng chỉ là giá trị mẫu trong fixture, chưa có hiệu ứng ngọn lửa.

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

Lấy dist/index.html, sao chép ra một thư mục riêng rồi nhấp đúp bằng trình duyệt hỗ trợ WebGL2. Mã/Three.js/CSS/shader/dữ liệu đã nhúng. Kiểm tra tự động xác nhận một tệp; công cụ trình duyệt của phiên bàn giao chặn file:// nên nhóm cần xác minh thao tác nhấp đúp trên máy mình.

Để deploy: đưa source vào gốc kho nhóm, chọn Settings → Pages → Source → GitHub Actions, rồi push/merge main. Workflow deploy-pages.yml tự test, build và xuất bản dist. Chưa có website GitHub Pages nào được tạo trong lần bàn giao này.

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

## GitHub

Đưa nội dung thư mục này vào gốc kho nhóm. Bộ khung chỉ được tạo cục bộ, chưa được đẩy lên GitHub. Commit mã nguồn, docs, tài nguyên hợp lệ, package-lock.json và workflow; không commit node_modules hoặc dist. ZIP bản chạy, PDF báo cáo và video lớn đính kèm Release.

Các mô-đun ghi “dự kiến” trong cấu trúc chưa được tạo. Không import mô-đun chưa có vào main. Thay fixture bằng snapshot thật khi TV1 có mô hình đúng API, không thay cấu trúc dữ liệu để ghép tạm.
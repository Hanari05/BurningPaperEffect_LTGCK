# BurningLog — bộ khung dự án Level 3

Dự án nhóm 4 người mô phỏng khúc gỗ cháy bằng JavaScript và Three.js.

**Đã có:** cấu trúc thư mục, hợp đồng dữ liệu, fixture, validator, ánh xạ mặt gỗ, đồng hồ bước cố định, test và một cảnh Three.js kiểm tra dữ liệu.

**Chưa có:** thuật toán cháy, hệ hạt lửa/khói/tàn lửa, shader hoàn chỉnh, UI điều khiển quá trình cháy. Cảnh hiện tại chỉ hiển thị các ô màu từ dữ liệu mẫu; nhấp mặt trên để kiểm tra UV và cellId. Nó không phải mô phỏng cuối kỳ đã hoàn thành.

## Chạy bộ khung

Cài Node.js 24 LTS hoặc môi trường tương thích Node >=22.12.0.

```sh
npm ci
npm run dev
```

Mở địa chỉ mà Vite hiển thị. Trong bản này, preview chạy bằng máy chủ cục bộ; không nhấp trực tiếp index.html. Trước khi nộp, nhóm phải thống nhất với giảng viên cách mở chương trình và đóng gói tài nguyên tương ứng.

```sh
npm test
npm run build
npm run preview
```

- `npm test`: kiểm tra hợp đồng dữ liệu, tọa độ, diện tích nguồn phát và đồng hồ.
- `npm run build`: tạo bản dựng trong `dist/`.
- `npm run preview`: xem bản dựng bằng trình duyệt.
- Sau lần cài đầu có kết nối mạng, bản chạy không dùng CDN hoặc tài nguyên từ xa. Kiểm thử ngoại tuyến vẫn là một bước nghiệm thu của nhóm.
- Nếu thay dependencies có chủ đích, dùng npm install và commit cả package.json lẫn package-lock.json. Không sửa lockfile thủ công.

## Đọc trước khi bắt đầu

1. [docs/data-contract.md](docs/data-contract.md): thỏa thuận dữ liệu và API.
2. [docs/project-structure.md](docs/project-structure.md): cây thư mục và danh sách tệp cần phát triển.
3. [docs/team-workflow.md](docs/team-workflow.md): chia việc, cách ghép và checklist PR.
4. [docs/fixtures/snapshot.v1.json](docs/fixtures/snapshot.v1.json): dữ liệu để các effect bắt đầu độc lập.

## Phân công

| Thành viên | Sở hữu chính | Bắt đầu từ |
|---|---|---|
| TV1 | simulation/, core/SimulationClock.js | Tạo CombustionModel theo mục 6 của hợp đồng, giữ snapshot đúng cấu trúc |
| TV2 | FireEffect, LogMaterial, FireLight; shader lửa/gỗ | Đọc fixture, dùng LogSurface.createSources để thử hình ảnh |
| TV3 | particles/, environment/, SmokeEffect, EmberEffect; shader khói/tàn lửa | Chốt ParticleSystem với TV2, tạo WindField và các effect |
| TV4 | main.js, scene/, ui/, interaction/, debug/, SceneController | Chuyển preview sang bộ điều phối; ghép API và xây thao tác châm lửa |

Các thư mục rỗng được giữ bằng `.gitkeep`; các mô-đun ghi “dự kiến” chưa có mã và phải do người phụ trách tạo. Không import trước một mô-đun chưa tồn tại vào main.

## Những việc cần thống nhất ngày đầu

- Điền tên thật thay cho TV1–TV4 trong bảng phân công của nhóm.
- Chọn máy trình diễn và trình duyệt mục tiêu.
- Dùng cấu hình mặt phẳng cố định và cùng một quy ước UV trong hợp đồng.
- Bảo đảm cả bốn người đều chạy được npm test và npm run dev.
- TV2/TV3 chốt API hệ hạt; TV4 cung cấp điểm tích hợp thay vì mỗi effect tự có vòng lặp.

## Đưa lên GitHub

Tạo kho GitHub của nhóm và đưa **nội dung thư mục này** vào gốc kho. Bộ khung chưa được đẩy lên tài khoản/kho GitHub nào.

Commit mã nguồn, docs, fixture, tài nguyên có quyền sử dụng, package-lock.json và cấu hình CI. Không commit node_modules, dist hoặc tệp bí mật. Bản phát hành cuối đính kèm ZIP chạy được, báo cáo PDF và video dự phòng qua GitHub Releases.

Mở PR ngắn theo chức năng và ghép thường xuyên; không chờ đủ bốn hệ thống mới ghép. Nhánh main phải luôn chạy được. Chi tiết ở docs/team-workflow.md.

## Thư viện

Three.js 0.187.0 và Vite 8.4.0 được ghim trong package.json. Dùng WebGLRenderer. Nguồn và lưu ý giấy phép ở [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

# Đóng gói một HTML và triển khai GitHub Pages

Bản tích hợp TV4 dùng chung một đầu ra **dist/index.html** để mở trực tiếp và triển khai. Cảnh dùng mô hình cháy, lửa, ánh sáng, khói và tàn thật. Chọn **Châm giữa giấy** để kiểm tra sau khi mở.

## Bản thử TV4 trên feat/controller-final

1. Lấy đúng commit của PR, chạy `npm.cmd ci`, `npm.cmd test`, `node scripts/benchmark-tv4.mjs` và `npm.cmd run build`. Đối chiếu [bảng nghiệm thu](test-checklist.md). Kết quả phải có `Single-file OK`.
2. Chép riêng `dist/index.html` sang thư mục trống, ngắt mạng rồi mở bằng Chrome và Edge. Kiểm tra giao diện **Chưa châm**, gió 0,00 m/s và đồng hồ 0,00 s. Châm giữa giấy, tạm dừng ở 8 s và đổi qua bốn góc nhìn. Tiếp tục tới **Đã tàn**. Đồng hồ dừng nhưng camera vẫn dùng được. Đặt lại rồi thử châm gần mép, chờ tàn và châm lại phần còn nhiên liệu.
3. Nén mã nguồn theo commit đã kiểm thử bằng `git archive --format=zip --output=../PaperFire-TV4-source.zip HEAD`. Giữ file HTML đã build riêng. Không đưa bản build hay file cá nhân vào Git.
4. PR của Hân nhận vào `feat/paper-controller`. Sau khi ghép đủ các nhánh cuối, chạy lại bước 1–3 từ chính commit tích hợp. Chỉ đưa lên `main` và Pages sau khi nhóm chốt phát hành.

## 1. Cài và phát triển

Máy phát triển cần Node.js 24 hoặc môi trường tương thích Node >=22.12.0, cùng npm.

```sh
npm ci
npm run dev
```

Lần đầu cài dependencies cần mạng hoặc cache npm đã có đủ. Người nhận tệp dist/index.html không cần cài Node/npm/Vite. Trình duyệt cần hỗ trợ WebGL2 cho phiên bản Three.js đang dùng.

## 2. Tạo bản một tệp

```sh
npm test
npm run build
```

Các bí danh sau tạo cùng kết quả:

```sh
npm run build:offline
npm run build:pages
```

Mỗi lần build dùng Vite + vite-plugin-singlefile để nhúng JS/CSS và import assets. Sau đó scripts/verify-singlefile.mjs kiểm tra dist chỉ có một index.html, không có script/link/ảnh/CSS tham chiếu tệp bên ngoài hoặc import chưa gộp mà bộ kiểm tra nhận diện được. Nếu không đạt, lệnh trả lỗi, CI dừng.

Bản HTML có chính sách không cho kết nối tải tài nguyên ngoài tại runtime. Đây là lớp phát hiện lỗi phụ thuộc tài nguyên; nó không thay thế việc thử tương tác bằng trình duyệt. Bộ kiểm tra tĩnh không phân tích được mọi URL tạo động trong JavaScript.

Kết quả mong đợi:

```text
dist/
└── index.html
```

## 3. Quy tắc tài nguyên cho cả nhóm

- Đặt ảnh/font/âm thanh cần chạy trong src/assets/, rồi import qua mã nguồn để Vite nhúng vào bundle.
- Ví dụ texture: `import paperUrl from '../assets/textures/paper.png?inline'`; truyền paperUrl cho TextureLoader. Texture chưa có trong bộ khung, đây là ví dụ khi bổ sung.
- Shader tiếp tục import bằng `?raw`, ví dụ `import shader from '../shaders/paper.frag.glsl?raw'`.
- Nếu cần thêm dữ liệu JSON, dùng import tĩnh để nhúng vào bản build.
- Không tải Three.js/font/ảnh từ CDN, không giữ đường dẫn tuyệt đối `/assets/...`, đường dẫn ổ C hoặc địa chỉ localhost trong logic chạy.
- Không dùng public/ cho tài nguyên bắt buộc: cấu hình `publicDir: false` ngăn sao chép ngầm tệp ngoài HTML. Các thư mục public trống cũ chỉ còn là phần dự phòng, không nằm trong bản build.
- Tránh import động, worker hoặc yêu cầu backend nếu chưa có phương án đóng gói và kiểm tra riêng. Với phạm vi dự án hiện tại chúng không cần thiết.
- Không gỡ chính sách chặn kết nối chỉ để bỏ qua lỗi ảnh chưa được nhúng; sửa cách import tài nguyên.
- Khi bổ sung tài nguyên, ghi nguồn và quyền sử dụng trong THIRD_PARTY_NOTICES.md. Giấy phép MIT đầy đủ của Three.js được nhúng vào HTML trong script dữ liệu third-party-licenses.

## 4. Kiểm tra mở trực tiếp

1. Build thành công.
2. Sao chép **chỉ** dist/index.html sang một thư mục mới, không có src, node_modules hoặc assets đi kèm.
3. Nhấp đúp bằng Chrome/Edge hiện đại. Thanh địa chỉ phải là file:///.../index.html, không phải localhost.
4. Kiểm tra giấy, lỗ, chọn điểm, đổi chế độ, khói/tàn, gió, pause và reset theo bảng kiểm.
5. Kiểm tra không có phụ thuộc mạng; có thể tắt mạng rồi mở lại tệp.

Kết quả thử `file://` và HTTP ở đường dẫn con của bản TV4 được ghi trong [bảng kiểm](test-checklist.md). Lặp lại các bước trên máy trình diễn với bản release cuối.

## 5. Triển khai lên GitHub Pages bằng Actions

Workflow đã có: `.github/workflows/deploy-pages.yml`.

1. Đưa **nội dung bộ khung** vào gốc kho GitHub của nhóm (package.json và .github nằm ở gốc kho).
2. Trong kho, mở **Settings → Pages → Build and deployment → Source → GitHub Actions**.
3. Push hoặc ghép PR vào nhánh **main**. Nếu dùng tên nhánh khác, chỉnh `branches: [main]` trong workflow cho khớp và kiểm tra quy tắc môi trường github-pages.
4. Workflow cài bằng npm ci, chạy test và build; chỉ khi build thành công mới tải dist lên và deploy bằng actions/deploy-pages.
5. Xem tab Actions, workflow **Deploy PaperFire to GitHub Pages**. Khi thành công, địa chỉ nằm trong phần deployment/Settings → Pages.
6. Có thể chạy lại bằng Actions → workflow này → Run workflow.

Workflow build chỉ có quyền đọc mã. Job deploy có pages:write và id-token:write theo cơ chế Pages; không cần tạo hay lưu personal access token. Không deploy từ pull request. Workflow test/build riêng chạy cho PR và khi gọi thủ công; push main do workflow deploy tự kiểm tra trước khi xuất bản.

Đầu ra dùng base `./` và tài nguyên nhúng nên HTML dùng được ở trang người dùng hoặc đường dẫn dự án như `/paperfire/`. Workflow cần được kiểm tra trên kho nhóm sau khi bật Pages và ghép bản chung vào `main`.

Nguồn tham khảo: [Vite](https://vite.dev/guide/static-deploy.html#github-pages), [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile).

## 6. Bộ nộp

```text
BaiNop/
├── MaNguon/           mã nguồn nhiều tệp, docs, package-lock, cấu hình
├── BanChay/
│   └── index.html     bản lấy từ dist sau build
├── BaoCao.pdf
└── HuongDan.txt       cách mở và đường dẫn Pages sau khi deploy thật
```

Không sửa trực tiếp HTML đã minify để phát triển tính năng. Sửa src rồi build lại. Trong GitHub, commit source/config/docs/lockfile; không commit node_modules/dist. Workflow tự dựng artifact từ source. Khi nộp ZIP hoặc Release, có thể đính kèm bản HTML đã build.

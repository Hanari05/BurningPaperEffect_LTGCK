# Bảng kiểm tích hợp TV4

## Cảnh chung ngày 13/12/2026

Nhánh `feat/paper-controller` đã ghép `main` tại `fdbad77`. Bản này chạy mô hình thật, seed 2026, giấy 64 × 48. Các kết quả cũ ở phần sau chỉ áp dụng cho cảnh mẫu.

1. Chạy `npm ci`, `npm test`, `npm run build` và `npm run preview`. Mở địa chỉ Vite hiển thị, mở **Thống kê**.
2. Chọn **Cân bằng**, **Tạm dừng**, **Đặt lại**, **Châm giữa giấy**, rồi **Tiếp tục**. Quan sát từ góc chéo, gió mặc định. Dừng sau khi tâm thủng. Phần giấy sát mép lỗ vẫn có thể cháy và đèn chiếu sáng nền.
3. Chọn lại tâm bằng nút hoặc chuột. Cả hai thao tác phải báo lỗ. Thử đổi góc, đổi trường dữ liệu và đổi chất lượng khi dừng. Mỗi lần đổi chất lượng, pool hạt được tạo lại, còn mô hình và đèn được giữ nguyên. Đặt chất lượng trước mỗi lần đo.
4. Tiếp tục tới khi hết nguồn. Mở lượt khác và châm gần UV (0.259, 0.832). So sánh phần than còn sáng sau khi lửa rút. Chạy `node --test tests/paperfire-integration.test.js` để tái hiện hai ca với UV chính xác.

| Nội dung | Kết quả |
|---|---|
| Kiểm thử tự động | 111/111 đạt. Hai test tích hợp dùng model, vật liệu, hạt và đèn thật, không cần ngữ cảnh WebGL. |
| Build | Một tệp HTML, 635.918 byte trong lần build cục bộ. Kiểm tra single-file đạt. |
| Chạy bản build qua HTTP | Châm tâm, ô 1568 chuyển sang lỗ. Khi dừng ở 7,35 s trên đồng hồ, đèn giữ ở 0,1599 và các hệ có 130 hạt lửa, 220 khói, 3 tàn. Châm lại bị chặn. |
| Cuối lượt | Sau khi tiếp tục ở 4×, hết nguồn, đèn và cả ba hệ hạt về 0. Không bỏ lượt sinh hạt ở lần thử này. Đặt lại khi dừng đưa đồng hồ về 0. Không thấy lỗi hay cảnh báo console. |
| Cần kiểm tra khi phát hành | Mở bản mới qua file:// khi ngắt mạng, đo trên máy trình diễn và đối chiếu Pages khi bản chung được ghép vào main. |

### Thông số đang dùng

| Mức | Lửa tối đa | Tốc độ phát lửa/m²/s | Khói tối đa | Tốc độ phát khói/m²/s | Tàn tối đa |
|---|---:|---:|---:|---:|---:|
| Thấp | 128 | 40.000 | 512 | 18.000 | 32 |
| Cân bằng | 384 | 100.000 | 1.024 | 36.000 | 64 |
| Cao | 512 | 100.000 | 1.536 | 50.000 | 128 |

Hân giữ `src/config/qualityPresets.js` và `src/core/createParticleEffects.js` để ghép tham số từ Uy và Diệp. Đèn trong `src/main.js` dùng `intensityScale = 32` và `distance = 0.32` m cho nền gần giấy. Giữ `FireLight` bên ngoài danh sách hạt. Shader giấy tự tô màu, nền nhận ánh sáng của đèn.

## Lưu trữ · Cảnh mẫu ngày 12/12/2026

Ngày 12/12/2026. Nhánh `feat/paper-controller`, bàn giao TV3 `65aeb69`. Snapshot cảnh mẫu dùng lưới `64 × 48` tái lấy mẫu từ fixture `12 × 8`. Ghi chép này dùng bản tích hợp cục bộ, cần lặp trên máy trình diễn với bản chung.

### Tái hiện

1. Chạy `npm test` và `npm run build`. Sao chép `dist/index.html` ra thư mục riêng và mở bằng Edge hoặc Chrome hỗ trợ WebGL2.
2. Nhấn **Từ trên** và chọn **Giấy còn lại**. Nhấp vùng lỗ ở giữa, rồi chọn vùng tro xám và giấy sáng. Kết quả chọn hiển thị phía dưới cảnh.
3. Mở **Thống kê**. Nạp mẫu, giữ tốc độ `1×` và đợi ít nhất 3 giây mô phỏng để khói ổn định. Thử các chế độ debug, gió, pause và đổi tab.
4. Khi đang pause, nhấn **Đặt lại**. Kiểm tra giấy nguyên, `simTime = 0`, nguồn và hạt về 0. Chọn lại vị trí lỗ cũ. **Nạp mẫu** giúp kiểm thử lại cùng kịch bản.

### Kết quả

| Mã | Ca kiểm tra | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| TV4-01 | Hình học, UV và raycast | Hai tam giác, bốn góc đúng kích thước/cao độ, normal +Y và raycast hai phía chọn cùng tâm ô | Đạt qua test |
| TV4-02 | Lỗ, tro và giấy | Lỗ thấy nền lưới và bị chặn. Tro trơ bị từ chối. Ô `unburned` hiển thị thông báo chờ mô hình. [Ảnh picking](images/paper/03-mask-picking.png) | Đạt trên Edge |
| TV4-03 | Nguồn hiệu ứng | Lửa thử ở biên, có khói/tàn, gồm nguồn khói không lửa. Ở preset cân bằng ghi nhận 96 dấu lửa, 620 hạt khói, 4 hạt tàn tại một thời điểm. [Ảnh cảnh mẫu](images/paper/02-fixture-effects.png) | Đạt trên Edge và qua test |
| TV4-04 | Pause, gió, tốc độ | Khi pause, `simTime` và số hạt giữ nguyên sau khi đổi gió. Cùng thời lượng chờ 1,7 giây, `0,5×` tiến khoảng `0,80 s`, `2×` tiến khoảng `3,13 s` theo mẫu UI. Bốn hướng gió được kiểm bằng test TV3 | Đạt trên Edge và qua test |
| TV4-05 | Reset và tài nguyên | Sau reset lúc pause, giờ mô phỏng bằng 0, nguồn/hạt bằng 0, lại chọn được ô giấy. Sau 10 lượt đặt lại rồi nạp mẫu, khi đã làm nóng, trước/sau đều là `6` lượt vẽ, `6` hình học, `3` texture, `7` chương trình. [Ảnh giấy nguyên](images/paper/01-intact-paper.png) | Đạt trên Edge |
| TV4-06 | Đổi tab | `document.hidden` xác nhận tab ẩn. Sau 1,8 giây ẩn, `simTime` giữ nguyên. Khi quay lại, đồng hồ tiếp tục mà không bù 1,8 giây đã ẩn | Đạt trên Edge |
| TV4-07 | Lệnh châm chờ xử lý | Test model kiểm thử nhận lệnh trước substep, chuyển tiếp lý do `hole`, bỏ lệnh châm trước reset và nhận lệnh đến sau reset | Đạt qua test |
| TV4-08 | Build, HTML độc lập và đường dẫn con | `dist` có một `index.html` (624.535 byte). Mở bản sao bằng `file://` trên Edge, chặn HTTP(S), 0 yêu cầu HTTP(S). Cùng HTML chạy tại HTTP `/paperfire/`, không có lỗi JavaScript/WebGL trong phiên kiểm tra | Đạt trên Edge |
| TV4-09 | Giao diện hẹp | Khung trình duyệt rộng 390 CSS px, nội dung không tràn ngang | Đạt trên Edge |
| TV4-10 | Châm và cháy lan bằng mô hình thật | Kiểm tra sau khi ghép `CombustionModel` của TV1 và `FireEffect` của TV2 | Chờ tích hợp |
| TV4-11 | GitHub Pages, báo cáo và Release | Workflow có sẵn. Chờ bản chung qua review, URL deploy thật, chương 02–04 và video chu trình cháy | Chờ bàn giao nhóm |

`npm test` đạt **65/65**. `npm run build` và `npm run verify:singlefile` đều đạt. Các bộ đếm WebGL ở TV4-05 đo số đối tượng mà renderer ghi nhận trong phép thử, chưa đo dung lượng bộ nhớ GPU.

### Đo chất lượng

Môi trường đo cục bộ là Windows, Core i7-6700HQ, Intel HD Graphics 530 qua ANGLE D3D11, Edge 158.0.4370.61 ở chế độ headless, Node 24.19.0. Khung trình duyệt 1366 × 820 CSS px, DPR 1. Camera chéo, gió `0,05 m/s` theo +X, `1×`. Với mỗi preset đợi 1,3 giây sau khi đổi rồi đọc năm cửa sổ thống kê khoảng 0,5 giây. FPS tính từ timestamp RAF. CPU là thời gian điều phối, cập nhật và gửi lệnh render trên luồng chính; phép đo chưa đo thời gian GPU. DPR thiết bị bằng 1 nên cả ba preset dùng cùng kích thước buffer trong lần đo này.

| Chất lượng | Giới hạn DPR | Lửa / khói / tàn tối đa | FPS trung vị | CPU trung vị | Số hạt khói cuối mẫu |
|---|---:|---:|---:|---:|---:|
| Thấp | 1 | 48 / 256 / 32 | 30,0 | 3,91 ms | 256, bỏ 489 lần sinh |
| Cân bằng | 1,5 | 96 / 1.024 / 64 | 30,0 | 3,23 ms | 623, bỏ 0 lần sinh |
| Cao | 2 | 160 / 1.536 / 128 | 30,0 | 3,38 ms | 630, bỏ 0 lần sinh |

Cả ba preset được lấy mẫu ở 30 FPS trong phiên Edge headless này. Kết quả ghi nhận preset thấp chạm ngân sách khói. Kiểm tra lại FPS, DPR và chất lượng hình ảnh trên máy trình diễn sau khi ghép mô hình thật.

### Ghép mô-đun thật

- Giữ cùng snapshot v2.0.0 và cấu hình bề mặt. Tệp `src/simulation/CombustionModel.js` xuất `CombustionModel`. Khi tệp được ghép, Vite chọn model và ẩn nút **Nạp mẫu**. Kiểm tra châm thành công, châm vào lỗ mới và reset trong lúc đang pause.
- Tệp `src/effects/FireEffect.js` xuất `FireEffect` theo API `step/sync/getStats/reset/dispose`. Sau khi ghép, kiểm tra lửa, material và `FireLight` của TV2 với cùng snapshot/nguồn, trước lượt render duy nhất.
- Đổi preset giữ model, camera và gió nhưng tạo lại pool hiệu ứng theo capacity mới. Lặp phép thử preset và reset với mô-đun thật.

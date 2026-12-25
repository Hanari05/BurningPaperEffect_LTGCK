# Bảng kiểm tích hợp TV4

## Bản P1/P2 dựa trên 506541d

- 153/153 test Node. Build HTML độc lập. Trên Chrome ngoại tuyến, châm tâm ở gió 0 và tạm dừng giây 8. Chọn Cao từ Cân bằng giữ nguyên 577 lửa, 513 khói, 14 tàn, 87 tro đang rơi và 71 đã đọng. Sau reset, giới hạn chuyển thành 896/2048/128. Chọn lại mức hiện tại hủy việc đổi.
- Chạy mẫu A không bén. B tàn khoảng 20,8 s, còn 1083 mảnh trên nền. C kiểm tra khói khi nguồn nhỏ. D kiểm tra hai điểm. So các góc nhìn, dùng P, G, H, F và thử điều khiển trên màn hình hẹp.
- Đối chiếu mẫu Node ở commit 506541d, seed 2026, 1/60 s, gió 0, Cân bằng. Đỉnh lửa/khói/tàn của B là 599/992/19, D là 802/1190/23. Không bỏ lượt do đầy. Đây là số liệu nền, cần đo FPS riêng trên máy thi.
- Kết quả và hướng dẫn dưới đây thuộc các phiên bản cũ. Quy tắc đổi chất lượng giữa lượt đã được thay thế như trên.

## Nghiệm thu nhánh feat/controller-final (lịch sử)

Mốc code [6e454d9](https://github.com/Hanari05/BurningPaperEffect_LTGCK/commit/6e454d976e0c4ab46f1d86d4811323f8ebb3b94a) trên nền C 3D `3d5d6d1`. Kết quả này dành cho TV4 trước khi nhận các PR cuối của TV1–TV3. Các mục phía dưới về cảnh cũ chỉ để đối chiếu.

### Tái hiện bằng Node.js 24

Chạy `npm.cmd ci`, `npm.cmd test`, `npm.cmd run build` và `node scripts/benchmark-tv4.mjs`. Bộ test cục bộ đạt 134/134. Script dùng seed 2026, lưới 64 × 48, mask 512 × 384, bước 1/60 s, Cân bằng. A châm tâm yếu (power 0,1 trong 0,1 s), B châm tâm mặc định, C châm UV (0.259, 0.832), D châm đồng thời (0.3, 0.5) và (0.7, 0.5). Mặc định bán kính 0,012 m, power 1 trong 0,75 s. Gió 0,24 dùng góc 99° và độ giật 0,25. Gió 0,05 theo +X.

| Ca | Gió m/s | Bén (s) | Ô gone đầu (s) | Model nghỉ (s) | Hết hạt và phản ứng (s) | Đỉnh lửa/khói/tàn | Lượt bỏ | CPU ms/bước |
|---|---:|---:|---:|---:|---:|---|---|---:|
| A | 0 | — | — | 0,10 | 0,10 | 0/0/0 | 0/0/0 | 6,60 |
| B | 0 | 0,47 | 4,12 | 16,87 | 21,22 | 599/1002/19 | 0/0/0 | 2,40 |
| C | 0 | 0,47 | — | 7,78 | 9,50 | 6/5/0 | 0/0/0 | 1,36 |
| C | 0,24 | 0,47 | — | 7,78 | 9,50 | 6/5/0 | 0/0/0 | 1,15 |
| D | 0 | 0,45 | 3,72 | 13,87 | 17,82 | 802/1201/23 | 0/0/0 | 2,56 |
| B | 0,05 | 0,47 | 4,12 | 16,87 | 21,22 | 599/1002/19 | 0/0/0 | 2,11 |

CPU gồm model, cập nhật bề mặt, nguồn và ba hệ hạt. Chưa tính gửi dữ liệu lên GPU hoặc render. Ca A chỉ 6 bước nên chịu chi phí khởi động. Thời gian trong UI có thể nhỉnh hơn vì controller kiểm tra cả đèn và đợi hết nhóm bước trong khung hình. Lượt B ghi clip dừng ở 21,30 s.

### Ngân sách và WebGL

Tại rate lửa 100.000, khi thử giới hạn 384 / 512 / 768 / 896, số bỏ tương ứng ở B là 1.685 / 382 / 0 / 0 và D là 3.036 / 1.746 / 81 / 0. Khói D bị bỏ 179 lượt ở mức 1.024. Chọn Cân bằng 832 / 1.280 / 64, Cao 896 / 2.048 / 128. Giữ rate của phương án C và gió mặc định 0 để quan sát độ xoáy. Thay đổi chất lượng tạo lại pool nên có thể làm biến mất hạt đang bay. Đổi trước khi châm để so sánh.

- [x] Windows, Intel HD Graphics 530 qua ANGLE D3D11, Edge 159.0.4402.72 chạy ẩn, 1280 × 760, DPR 1. Đo số khung RAF trong cửa sổ 3 giây từ khoảng giây mô phỏng thứ 5, một lượt mỗi mức, ca B. Thấp 59,64 FPS, Cân bằng 60,03 FPS, Cao 59,69 FPS. Đo lại nếu đổi máy, độ phân giải hoặc shader.
- [x] Mở file ngoại tuyến trên Chrome 143.0.7499.40 và Edge, không gặp lỗi console hoặc tải từ HTTP. Chrome kiểm tra kéo và zoom không châm nhầm, nhấp trên và dưới đều khởi động lượt. Test tự động kiểm tra lỗ, tro trơ và hai UV sát nhau thuộc cùng ô ở cả hai mặt.
- [x] Sau khi làm nóng, 10 lượt châm → tạm dừng → đặt lại và chuỗi Thấp → Cân bằng → Cao → Cân bằng giữ 7 geometry, 4 texture, 7 program khi so cùng điều kiện. Đây chỉ là số tài nguyên WebGL quan sát được. Test Node kiểm tra một đèn, reset, đổi tab, châm lại lúc pause và tốc độ 0,25×/4× ở 60 khung/s. Đồng hồ giới hạn 8 bước/khung nên tốc độ 4× có thể hụt khi FPS thấp.
- [ ] Sau khi có PR cuối của các thành viên, chạy lại trên nhánh tích hợp và máy thi. Đối chiếu màu lửa, độ lệch khói ở gió 0 và 0,05, rồi thống nhất preset với Uy và Diệp.

### Minh chứng

[Chéo](images/tv4-final/angled.png) · [Trên](images/tv4-final/top.png) · [Ngang](images/tv4-final/side.png) · [Dưới](images/tv4-final/below.png) · [Màn hình 390 px](images/tv4-final/mobile.png) · [Clip châm tâm đến khi hết khói](images/tv4-final/tv4.mp4)

Bốn ảnh cùng thời điểm tạm dừng 8 s. Clip lấy mẫu canvas mỗi 0,1 s mô phỏng, mã hóa 10 khung/s. Dùng số đo RAF ở trên để đánh giá hiệu năng.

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

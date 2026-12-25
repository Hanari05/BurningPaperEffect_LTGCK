# Bàn giao TV2 — Lửa, vật liệu giấy và ánh sáng

- Người thực hiện: Uy (TV2)
- Cập nhật: 23/12/2026
- Nhánh: feat/fire-final
- Nhánh nền: feat/paper-controller
- Commit nền: 3d5d6d1
- Nhánh nhận PR: feat/paper-controller
- Hợp đồng dữ liệu: v2.0.0
- Phương án: C 3D, Level 3

## 1. Mục tiêu cải thiện

- Giảm vùng trắng do các lớp lửa chồng sáng.
- Tăng sự phân biệt giữa chân, lõi, thân, viền và chóp lửa.
- Tạo biến thiên hình dạng và chiều cao ngọn lửa.
- Hạn chế hình chữ X khi quan sát từ trên.
- Đồng bộ dải chân lửa với WindField chung.
- Bảo đảm hạt lửa không tồn tại tại điểm neo đã mất vật liệu.

## 2. Các file thay đổi trong đợt cải thiện cuối

| File | Nội dung |
|---|---|
| src/effects/FireEffect.js | Cải thiện hình học hạt và blending |
| src/effects/FireFront.js | Đồng bộ độ uốn của dải lửa theo gió |
| src/shaders/fire.vert.glsl | Biến thiên hình dạng, xử lý góc nhìn từ trên |
| src/shaders/fire.frag.glsl | Cải thiện màu, silhouette, noise và alpha |
| src/shaders/fire-front.vert.glsl | Uốn ngọn lửa theo gió, giữ nguyên chân |
| tests/fire-effect.test.js | Cập nhật kiểm thử hình học và bổ sung test mất điểm neo |
| tests/fire-front.test.js | Bổ sung kiểm thử gió và vị trí chân lửa |

FireLight, PaperMaterial và các thành phần tích hợp đã có
trên nhánh nền được giữ nguyên.

Không thay đổi mô hình cháy, khói, tàn, ParticlePool,
WindField, cấu hình preset hoặc hợp đồng dữ liệu chung.

## 3. Giải pháp kỹ thuật

### FireEffect

- Sử dụng ba mặt phẳng giao nhau và một mặt ngang mềm
  hỗ trợ góc nhìn từ trên.
- Chuyển particle lửa sang NormalBlending để hạn chế
  cộng dồn độ sáng quá mức.
- Kết hợp noise theo vị trí, seed, tuổi hạt và simTime
  để tạo các cụm lửa khác nhau.
- Chân lửa giữ tại điểm neo; phần trên biến thiên và
  uốn theo chuyển động của hạt.
- Giữ nguyên cơ chế lấy mẫu điểm phát và kiểm tra
  vật liệu theo FinePaperMask.
- Thu hồi hạt nếu UV tại điểm neo không còn giấy.
- Nguồn hết fireIntensity không phát thêm hạt.

### FireFront

- Giữ cấu trúc ribbon theo cạnh ngoài của cụm ô cháy.
- Loại bỏ cạnh chung giữa các ô đang cháy liền kề.
- Đọc context.wind.sample(position, simTime).
- Độ lệch ngang được giới hạn và tăng theo chiều cao.
- Giữ nguyên vị trí chân ribbon khi thay đổi hướng gió.
- Gió bằng 0 không tạo hướng nghiêng cố định.
- Reset xóa dữ liệu độ lệch và thời gian mô phỏng.

### FireLight

- Giữ nguyên một PointLight đại diện vùng cháy.
- Cường độ phụ thuộc diện tích, coverage,
  fireIntensity và glowIntensity.
- Ánh sáng nhấp nháy theo simTime.
- Than nóng vẫn có thể phát sáng khi không còn lửa.

## 4. Tuân thủ hợp đồng tích hợp

- Lưới nhiệt: 64 x 48.
- FinePaperMask: 512 x 384.
- Bước mô phỏng cố định: 1/60 giây.
- Sử dụng ParticlePool và WindField chung của TV3.
- Sử dụng dữ liệu snapshot và surface từ hệ thống chung.
- Không tạo thêm RAF, SimulationClock hoặc trường gió.
- Emission = rate x areaM2 x coverage x fireIntensity.
- Không nhân thêm frontIntensity hoặc coverage.
- step cập nhật mô phỏng; sync chỉ đồng bộ hiển thị.
- FireFront thuộc quyền quản lý nội bộ của FireEffect.
- Không khởi tạo hoặc cập nhật FireFront lần thứ hai.
- Giữ nguyên API step, sync, reset, dispose và getStats.

## 5. Kiểm thử chức năng

Điều kiện thử:
- Seed 2026.
- Chất lượng Cân bằng.
- Tốc độ mô phỏng 1x.
- Fire capacity 384.
- Fire rate 100000.

| Case | Thời điểm | Alive | Dropped births | Quan sát |
|---|---:|---:|---:|---|
| A - Châm yếu | 4s | 0 | 0 | Không phát lửa |
| A - Châm yếu | 8s | 0 | 0 | Giấy không cháy lan |
| B - Châm giữa | 4s | 169 | 0 | Lửa xuất hiện thành cụm |
| B - Châm giữa | 8s | 371 | 510 | Cháy lan, tạo lỗ |
| C - Gần mép, có gió | 2s | 5 | 0 | Có lửa nhỏ |
| C - Gần mép, có gió | 4s | 0 | 0 | Lửa tự tắt |
| C - Gần mép, có gió | 8s | 0 | 0 | Còn vết sém |
| D - Hai điểm | 4s | 279 | 0 | Hai vùng cháy riêng biệt |
| D - Hai điểm | 8s | 375 | 2227 | Hai vùng cháy gặp nhau |

Case C sử dụng UV (0.259, 0.832), gió 0.24 m/s,
hướng 99°, gust 0.25.
Nguồn lửa nhỏ tự tắt nên chưa đủ để đánh giá trực quan
độ nghiêng của lửa tại case này.
Kiểm tra hướng gió bổ sung bằng video và unit test.

Case D sử dụng hai điểm (0.3, 0.5) và (0.7, 0.5)
trong cùng bước mô phỏng.

## 6. Benchmark giới hạn hạt

- Thời gian đo: 18 giây mô phỏng mỗi lượt.
- Giữ cùng fire rate 100000.
- Chỉ thay capacity trong cấu hình thử tạm thời.
- Gió trong benchmark được đặt bằng 0.
- PeakAlive là giá trị lớn nhất ghi nhận sau mỗi bước.
- FPS được đo trên cùng máy kiểm thử.

| Case | Capacity | PeakAlive | DroppedBirths | FPS trung bình |
|---|---:|---:|---:|---:|
| B | 384 | 380 | 1685 | 89.3 |
| D | 384 | 378 | 3036 | 89.4 |
| B | 512 | 504 | 382 | 88.8 |
| D | 512 | 504 | 1746 | 89.2 |
| B | 768 | 599 | 0 | 88.2 |
| D | 768 | 750 | 81 | 88.8 |

### Đề xuất cho TV4 - Hân

Đề xuất xem xét tăng Fire capacity của preset Cân bằng
lên 768 và giữ fire rate 100000.

So với capacity 384:
- Case B giảm droppedBirths từ 1685 xuống 0.
- Case D giảm droppedBirths từ 3036 xuống 81,
  tương đương khoảng 97.3%.
- FPS trung bình giảm không đáng kể trên máy thử.

Capacity 768 vẫn có thể bỏ hạt khi tải cao.
Kết quả FPS không đại diện cho tất cả thiết bị.

TV2 chỉ đưa ra đề xuất, không thay đổi preset chung.
TV4 quyết định sau khi kiểm tra hiệu năng tích hợp.

## 7. Kiểm thử trực quan

- Đã kiểm tra góc chéo, từ trên, ngang và mặt dưới.
- Hạn chế rõ các vệt chữ X do mặt phẳng giao nhau.
- Lửa bám theo bề mặt giấy cong.
- Không thấy lỗi xuyên giấy rõ rệt khi xoay camera.
- Video kiểm tra Pause giữ thời gian tại 8.00s.
- Thay đổi hướng gió làm thay đổi hướng lửa và khói.
- Đã kiểm tra bố cục tại viewport 390 x 780.

Hạn chế còn lại:
- Lửa nhìn từ trên có độ nổi thấp hơn góc chéo.
- Một số đoạn viền vẫn tương đối đồng đều.
- Capacity 384 bỏ nhiều hạt khi vùng cháy mở rộng.

## 8. Kết quả test và build ngày 23/12/2026

Môi trường: Windows, Node.js v24.21.0.

- FireEffect: 17/17 Pass.
- FireFront: 9/9 Pass.
- FireLight: 12/12 Pass.
- Tổng test TV2: 38/38 Pass.
- Toàn bộ dự án: 132/132 Pass.
- Fail: 0.
- Skipped: 0.
- npm run build: thành công.
- Single-file OK: 667139 bytes.
- git diff --check: không có lỗi whitespace.
- Debug URL dùng để tách lớp lửa đã được loại bỏ.

Artifact build: dist/index.html.

## 9. Bằng chứng và bàn giao

- Ảnh kết quả các case A, B, C, D.
- Bảng benchmark capacity 384, 512 và 768.
- Video 23.12_14h50.mp4: Pause, xoay camera và đổi gió.
- Log unit test, regression test và production build.
- Đã hoàn thành 8 ảnh đối chiếu Before/After cho Case B và D
  tại cùng thời điểm 4s và 8s, ở góc nhìn chéo.
- Bản After giảm rõ vùng trắng sáng, giữ màu vàng cam,
  thể hiện tốt hơn vùng than và mép cháy.
- Hình dạng vùng cháy và lỗ thủng tương ứng với bản nền.
- Cần đính kèm bằng chứng vào PR để thành viên review.

Hân kiểm tra hiển thị, hiệu năng và tích hợp.
Diệp kiểm tra tương thích WindField.
Không push trực tiếp lên main hoặc feat/paper-controller.
Không merge trước khi hoàn tất review và CI.

## 10. Tài liệu tham chiếu

- docs/data-contract.md
- docs/team-assignments.md
- docs/team-workflow.md
- docs/particle-budgets.md
- docs/tv3-handoff.md

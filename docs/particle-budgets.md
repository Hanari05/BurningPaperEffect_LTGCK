# Ngân sách hạt TV3 — khói và tàn cháy

Tài liệu bàn giao cấu hình và giới hạn của `SmokeEffect`, `EmberEffect`, `ParticleEmitter` và `ParticlePool`. Quy ước kết nối theo [hợp đồng dữ liệu v2.0.0](data-contract.md), cách ghép vòng lặp theo [bàn giao TV3](tv3-handoff.md). Đây không phải chương báo cáo cuối kỳ.

## 1. Mặc định mô-đun và preset lịch sử

Mặc định nằm trong từng effect; preset dưới đây là cấu hình **cũ** dùng cho các phép đo lịch sử ở mục 3. Bộ tham số đề xuất mới cho TV4 nằm trong [bàn giao TV3](tv3-handoff.md). TV4 truyền tham số qua constructor khi tích hợp, không cần thêm vòng lặp riêng.

```js
const smoke = new SmokeEffect({
  scene,
  seed,
  capacity: 1024,
  parameters: {
    maxRatePerM2: 80000,
    opacity: 0.08,
    initialSize: 0.03,
    growthRate: 0.02,
    lifetimeMin: 1.8,
    lifetimeMax: 2.8,
  },
});

const embers = new EmberEffect({
  scene,
  seed,
  capacity: 64,
  parameters: { maxRatePerM2: 20000 },
});
```

Các tham số không truyền trong `parameters` giữ mặc định của effect. Cả hai nhận cùng seed của lượt chạy nhưng dùng namespace PRNG riêng; thay đổi/tắt một effect không tiêu thụ chuỗi ngẫu nhiên của effect còn lại hoặc mô hình cháy.

### Khói

| Tham số | Đơn vị | Mặc định mô-đun | Preset cũ đã đo | Ý nghĩa |
|---|---|---:|---:|---|
| `capacity` | slot hạt | 512 | 1024 | Giới hạn số hạt sống, cấp phát khi khởi tạo |
| `maxRatePerM2` | hạt/(m²·s) | 2500 | 80000 | Rate trên diện tích còn vật liệu có intensity bằng 1 |
| `lifetimeMin` | s mô phỏng | 3.2 | 1.8 | Tuổi thọ nhỏ nhất |
| `lifetimeMax` | s mô phỏng | 4.8 | 2.8 | Tuổi thọ lớn nhất, lấy mẫu đều trong khoảng |
| `riseSpeed` | m/s | 0.025 | 0.045 | Vận tốc nâng quy ước |
| `windResponse` | s⁻¹ | 2 | 2 | Hệ số bám gió theo `1-exp(-windResponse*dt)` |
| `initialSize` | m | 0.01 | 0.03 | Kích thước toàn phần của hạt trước kéo dài |
| `growthRate` | m/s | 0.006 | 0.02 | Tốc độ tăng kích thước theo tuổi |
| `opacity` | không đơn vị, (0,1] | 0.1 | 0.08 | Alpha đỉnh trước mật độ mềm trong shader |
| `normalOffset` | m | 0.001 | 0.001 | Dịch điểm sinh khỏi mặt giấy theo normal |
| `stretchTime` | s | 0.5 | 0.08 | Đổi vận tốc chiếu lên màn hình thành độ dài đuôi |
| `maxStretch` | tỷ lệ, ≥1 | 3 | 3 | Giới hạn chiều dài billboard so với kích thước gốc |
| `turbulenceStrength` | m/s | 0.004 | 0.008 | Biên độ từng thành phần vận tốc xoáy mục tiêu, tăng nhẹ theo tuổi |

Khói dùng một quad hai tam giác cho mỗi instance. Kích thước lúc sinh thay đổi từ 72% đến 100% `initialSize`, sau đó tăng theo `growthRate*age`; sự khác biệt này giúp các hạt chồng thành làn thay vì thành các đĩa giống hệt nhau. `stretchTime` mặc định là 0.5 s để kéo hình theo vận tốc chiếu lên camera; chiều dài vẫn không vượt `maxStretch` lần kích thước nền. Với preset cũ, gần cuối tuổi thọ lớn nhất, kích thước nền tối đa xấp xỉ 0.086 m, chiều dài tối đa xấp xỉ 0.258 m. Đây là giới hạn hình vẽ, không phải phần vật liệu bị mất hoặc chiều dài dây nối các nguồn.

Alpha xuất hiện mềm trong 1% đầu tuổi thọ, giữ mức đỉnh đến 55%, sau đó tan dần. Fade-in ngắn giúp hạt đầu tiên dễ thấy sớm hơn khi lửa mới bén; nó không đổi số hạt hoặc thời điểm hạt được phát. Billboard chồng lớp tạo cảm giác làn khói; màu/alpha không phải mật độ vật lý. Quad rộng hoặc nhiều lớp làm tăng số fragment phải xử lý, dù số draw calls không đổi.

Ở bản `feat/particle-final`, xoáy tăng dần trong 1,8 s đầu thay vì 0,3 s và biên độ mặc định giảm từ 0,008 xuống 0,004 m/s. Phép đo Node với một nguồn cố định, seed 2026, gió 0, tuổi hạt 5,5 s và 5 s bước mô phỏng cho thấy hạt lệch ngang khoảng 0,011 m so với 0,023 m ở cấu hình cũ, trong khi cùng bay lên khoảng 0,125 m. Đây là phép đo chuyển động hạt, không phải kết quả đánh giá hình ảnh/FPS trên GPU. Nguồn cháy lan dịch chuyển theo thời gian có thể làm khói cũ nhìn lệch khỏi nguồn mới dù hạt gần gốc bốc lên gần thẳng.

### Đo lại trên mô hình thật của phương án C

Chạy Node 40 s mô phỏng với seed 2026, lưới 64×48, CurvedPaper và mask 512×384, bước 1/60 s, gió 0 trừ ca ghi khác; smokeRate Balanced 16.000, capacity khói 1.024, tàn 64. Hai bộ đếm dưới đây là tổng cuối lượt.

| Ca | Đỉnh khói | Đỉnh tàn | `droppedBirths` khói | `missedSamples` khói/tàn | Hạt sống cuối lượt |
|---|---:|---:|---:|---:|---:|
| A · châm yếu | 0 | 0 | 0 | 0/0 | 0 |
| B · châm tâm | 1.003 | 20 | 0 | 0/0 | 0 |
| C · gần mép, gió 0 | 5 | 0 | 0 | 0/0 | 0 |
| C · gần mép, gió 0,24 m/s hướng 99°, giật 0,25 | 5 | 0 | 0 | 0/0 | 0 |
| D · hai điểm | 1.024 | 24 | 185 | 0/0 | 0 |

Ca B còn nguồn khói tới 17,13 s và hạt khói cuối tắt ở 20,47 s. Ca C còn nguồn tới 6,45 s, hạt cuối tắt ở 9,48 s. Tại ca D, cùng capacity 1.024, thử smokeRate 14.000 cho 32 lượt bỏ; 12.000 cho đỉnh 902 hạt và 0 lượt bỏ. **Đề xuất Hân thử 12.000 cho Balanced** khi có hai điểm châm, rồi quyết định bằng ảnh và FPS trên máy trình diễn. Các con số Node không đo tốc độ dựng hình.

### Tàn cháy

| Tham số | Đơn vị | Mặc định mô-đun | Preset bàn giao | Ý nghĩa |
|---|---|---:|---:|---|
| `capacity` | slot hạt | 64 | 64 | Giới hạn tàn sống đồng thời |
| `maxRatePerM2` | hạt/(m²·s) | 10000 | 20000 | Rate theo diện tích và emberIntensity |
| `lifetimeMin` | s mô phỏng | 0.6 | 0.6 | Tuổi thọ nhỏ nhất |
| `lifetimeMax` | s mô phỏng | 1.2 | 1.2 | Tuổi thọ lớn nhất, lấy mẫu đều trong khoảng |
| `launchSpeed` | m/s | 0.07 | 0.07 | Vận tốc bật lên, thực tế nhân hệ số ngẫu nhiên [0.8,1.2) |
| `lateralSpeed` | m/s | 0.012 | 0.012 | Độ lớn tối đa của từng thành phần vận tốc ngang ban đầu |
| `gravity` | m/s² | 0.08 | 0.08 | Gia tốc hướng xuống trong mô hình đồ họa |
| `windResponse` | s⁻¹ | 1 | 1 | Hệ số bám gió ngang |
| `initialSize` | m | 0.002 | 0.002 | Kích thước toàn phần, thực tế nhân hệ số [0.75,1.25) |
| `opacity` | không đơn vị, (0,1] | 0.9 | 0.9 | Alpha ban đầu, giảm theo tuổi |
| `normalOffset` | m | 0.001 | 0.001 | Dịch điểm sinh theo normal |

Tàn dùng `THREE.Points`, màu cam nguội dần sang đỏ và additive blending. Kích thước được chiếu từ mét ra pixel, tối thiểu một pixel; điểm nhỏ vẫn chịu giới hạn kích thước point của GPU. Không có trail dài, ánh sáng riêng theo hạt hoặc chuyển tàn thành khói. Tuổi thọ kết thúc hoặc tâm hạt đi xuống y≤0 thì thu hồi; chưa có nảy, va chạm mặt giấy hay tro đọng. Trọng lực 0.08 là tham số đồ họa quy ước, không phải gia tốc trọng trường thực 9.81 m/s².

### Gió dùng chung

| Tham số | Đơn vị | Mặc định | Miền / lưu ý |
|---|---|---:|---|
| `speed` | m/s | 0.05 | [0,0.5], tốc độ nền |
| `angleDeg` | độ | 0 | [0,360), nơi gió thổi tới: 0=+X, 90=+Z |
| `gustStrength` | không đơn vị | 0 | [0,1], hệ số giật theo hàm trơn |
| `seed` | uint32 | 2026 | Cùng seed/vị trí/thời gian cho cùng kết quả trong cùng môi trường |

Gain gió nằm trong `[1-gustStrength, 1+gustStrength]`; khi `speed=0.5` và `gustStrength=1`, tốc độ tức thời có thể đến 1 m/s. Đây không phải lý do nhân thêm rate phát hạt. Tốc độ nền bằng 0 vẫn cho phép lực nâng của effect hoạt động. Gió hiện chỉ ảnh hưởng hình ảnh, không thay tốc độ cháy của mô hình.

## 2. Công thức ngân sách và xử lý quá tải

Với nguồn hợp lệ còn vật liệu, đặt:

```text
weight_i = source.areaM2 * source.coverage * source.<effectIntensity>
rate = maxRatePerM2 * sum(weight_i)                 // hạt/s
birthBudget += rate * dt                          // dt là giây mô phỏng
births = floor(birthBudget)
birthBudget -= births
accepted = min(births, capacity - alive)
droppedBirths += births - accepted
```

Khói dùng `smokeIntensity` độc lập với fireIntensity; tàn dùng `emberIntensity`. Không nhân coverage hoặc front lần nữa. `ParticleEmitter` giữ phần lẻ chung cho mỗi effect, chọn ô theo trọng số và lấy điểm còn giấy qua `surface.sampleEmission` khi có bề mặt cong. Helper kiểm tra presence trong snapshot, kể cả khi nhận source cũ. Không phát tại gone.

Phần sinh vượt capacity bị bỏ ngay, không giữ backlog để xả khi có chỗ trống. Phần lẻ dưới một hạt vẫn được giữ đến step sau; reset xóa phần lẻ và thống kê. Sinh trước rồi mới cập nhật/thu hồi hạt: chỗ trống xuất hiện do hạt hết đời trong step hiện tại được dùng từ step tiếp theo. `getStats().droppedBirths` đếm số births bị bỏ vì đầy pool; `getStats().missedSamples` đếm lượt đã được nhận nhưng `surface.sampleEmission()` trả `null` vì không tìm được điểm giấy hợp lệ. Hai số đếm độc lập và đều về 0 sau reset.

Các effect vẫn cập nhật hạt cũ khi `sources=[]`. Pause phải được bộ điều phối xử lý bằng cách ngừng `step`; `sync` chỉ tải dữ liệu lên GPU, không tăng tuổi/phát hạt. Pool cấp phát trước và tái sử dụng slot; đổi capacity cần khởi tạo lại effect, không mở rộng pool giữa lượt chạy.

## 3. Ước lượng lịch sử cho fixture đã kiểm tra

Nguồn: [paper-snapshot.v2.json](fixtures/paper-snapshot.v2.json), giấy 0.297×0.21 m, lưới 12×8. Bảng dưới dùng preset **cũ** với khói phát độc lập lửa và giữ fixture không đổi theo thời gian. Bản C dùng preset và mô hình cháy mới nên cần đo lại trên cảnh thật.

| Hệ | Ô có intensity >0 | Tổng trọng số m² | Rate hạt/s | Tuổi thọ trung bình s | Ước lượng sống ổn định `rate*meanLifetime` | Ước lượng bảo thủ `rate*lifetimeMax` |
|---|---:|---:|---:|---:|---:|---:|
| Khói | 34 | 0.0034251525 | 274.0122 | 2.3 | 630.228 | 767.234 |
| Tàn | 15 | 0.0002338875 | 4.67775 | 0.9 | 4.210 | 5.613 |

Đây là ước lượng lý thuyết không nguyên, không phải số đo FPS hoặc cam kết số hạt ở từng step. Chọn nguồn/tuổi thọ ngẫu nhiên, bước thời gian rời rạc, thời gian khởi động và việc thu hồi tàn dưới nền làm số sống thực tế khác ước lượng. Capacity 1024/64 đủ khoảng dự phòng cho fixture đã thử; tàn chỉ khoảng vài hạt mỗi giây, tránh mưa tia lửa.

Không áp dụng kết luận này cho toàn bộ tờ giấy cùng intensity=1. Với diện tích 0.06237 m² và coverage=1 trên mọi ô, giới hạn rate theo preset là:

| Hệ | Rate khi toàn giấy intensity=1 | `rate*lifetimeMax` | Capacity hiện tại |
|---|---:|---:|---:|
| Khói | 4989.6 hạt/s | 13970.88 hạt | 1024 |
| Tàn | 1247.4 hạt/s | 1496.88 hạt | 64 |

Các trường hợp cực đại này có thể đầy pool và tăng `droppedBirths`; capacity cố định đảm bảo không tràn, không đảm bảo nhận đủ births hoặc giữ hình ảnh như fixture. Mô hình thật cần xuất intensity phù hợp; khi ghép, TV4 đo trên cảnh thật trước khi chọn ngân sách khác. Có thể giảm rate/tuổi thọ hoặc đổi capacity qua constructor theo thống nhất của nhóm. Không tự nhân rate với độ phân giải lưới/gió hoặc sửa công thức mô phỏng để che quá tải.

## 4. Chi phí vẽ và kết quả kiểm tra đã có

Khói ghép các instance trong một mesh, tàn trong một Points object: mỗi effect có thể vẽ theo một batch trong đường dựng hình thường. Ở capacity tối đa, phần khói có 1024 quad = 2048 tam giác và phần tàn có tối đa 64 point; tổng số hạt sống không vượt 1088. Buffer được tạo theo capacity và giữ tham chiếu khi sync/reset, không tạo geometry/material mới cho từng hạt.

Trong trang thử riêng trước khi gỡ để bàn giao, sau khi cả hai effect đã được vẽ, bộ đếm Three.js được ghi nhận là **6 geometry, 3 texture, 5 shader program**; sau **đúng 10 lần reset**, các số đếm này không tăng. Đây là số liệu của toàn cảnh thử, gồm giấy/nền/lưới/trục và tài nguyên renderer, không phải số tài nguyên riêng của TV3 hoặc mục tiêu bắt buộc của cảnh tích hợp.

FPS khi đó được tính từ khoảng thời gian thực giữa các callback RAF, trung bình theo cửa sổ ít nhất 0.5 s; ms/khung hình là khoảng cách RAF trung bình, không phải thời gian CPU/GPU vẽ cảnh. Bộ đếm geometry/texture/program không đo MB VRAM và việc ổn định sau 10 reset chưa chứng minh không có mọi loại rò rỉ. Draw calls phụ thuộc object được vẽ trong khung hiện tại; thay đổi draw calls không tự chứng minh thay đổi bộ nhớ.

Suite kiểm tra lịch sử có 59 test đạt, gồm rate/FPS mô phỏng/độ mịn lưới, capacity, reset/seed, vòng đời và sync/dispose. Khi tách emitter dùng chung, checksum toàn bộ dữ liệu pool khói sau 180 bước cố định cũng trùng bản trước tách. Các kiểm tra này không phải cam kết FPS dựng hình hoặc chất lượng shader trên mọi GPU.

TV4 vẫn cần đo trên máy trình diễn sau khi ghép mô hình cháy thật, camera/UI và các hiệu ứng còn lại: FPS/khoảng cách khung hình, `alive/capacity/droppedBirths`, độ che phủ khói, hướng gió, pause/reset/đổi tab và số tài nguyên sau reset. Chưa có mức FPS tối thiểu hoặc ngân sách VRAM được nghiệm thu cho bản tích hợp. Bộ tham số mới cho TV4 nằm ở [bàn giao TV3](tv3-handoff.md); số liệu lịch sử trong tài liệu này không phải kết quả đo của bộ mới.

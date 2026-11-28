# Hợp đồng dữ liệu LogFire

**Phiên bản:** `1.0.0` · **Phạm vi:** một mặt chẻ phẳng, cố định của một khúc gỗ.

Tài liệu này là thỏa thuận chung để bốn thành viên phát triển độc lập rồi tích hợp. Các từ **phải** và **không được** là yêu cầu kết nối; các giá trị ghi **gợi ý** có thể hiệu chỉnh mà không đổi cấu trúc dữ liệu.

Đây là mô hình đồ họa game xấp xỉ. `heat` là mức nóng quy ước, không phải độ C. Kích thước dùng mét để các hệ thống có cùng thang đo; không khẳng định tốc độ cháy hoặc lượng khói đúng vật lý.

## 1. Phân quyền và hướng phụ thuộc

| Phần | Chủ sở hữu | Được đọc từ | Không làm trong phần này |
|---|---|---|---|
| `simulation/`, `core/SimulationClock.js` | TV1 | Cấu hình, kiểu dùng chung, yêu cầu châm lửa | Không tạo mesh/material và không nhập Three.js |
| `effects/FireEffect.js`, `LogMaterial.js`, `FireLight.js`; shader lửa/gỗ | TV2 | Snapshot, nguồn phát, hệ hạt, trường gió | Không thay đổi nhiên liệu, nhiệt hoặc tự quyết định cháy lan |
| `particles/`, `environment/`, hiệu ứng khói/tàn lửa và shader tương ứng | TV3 | Snapshot, nguồn phát, trường gió | Không tự sửa vùng cháy; không dùng bộ đếm riêng theo số khung hình |
| `main.js`, `scene/`, `interaction/`, `ui/`, `debug/`, `SceneController.js` | TV4 | API của các phần trên | Không nhúng công thức cháy hoặc vòng đời hạt vào giao diện |
| `shared/`, tài liệu này, cấu hình chung | Cả nhóm; TV1 điều phối | Không nhập các hiệu ứng hoặc giao diện | Mọi thay đổi cấu trúc phải được người dùng dữ liệu duyệt |

Luồng chuẩn:

```text
UI -> hàng đợi lệnh -> Simulation -> Snapshot
                                     |
                       LogSurface.createSources()
                                     |
                        Fire / Smoke / Ember

Snapshot -> LogMaterial / DebugView
WindField -> Fire / Smoke / Ember
SceneController -> điều phối tất cả các phần trên
```

Mô hình cháy và hạt dùng JavaScript thuần cho dữ liệu trao đổi. Không đưa `THREE.Vector3`, mesh, material, hàm hoặc DOM vào snapshot/lệnh. `StepContext` là đối tượng chạy nội bộ, có thể chứa `WindField`; không phải dữ liệu để lưu JSON.

## 2. Tọa độ và mặt mô phỏng

- Hệ trục: **Y hướng lên**, X theo chiều dài gỗ, Z theo chiều rộng mặt chẻ.
- Mặt đất tại `y = 0`. Mặt chẻ tại `y = topY`.
- Bản 1 dùng gỗ cố định, không quay/di chuyển vật thể trong khi mô phỏng. Camera có thể thay đổi độc lập.
- 1 đơn vị tọa độ = 1 mét quy ước.
- Mặt chẻ có tọa độ logic `(u, v)` thuộc `[0, 1] × [0, 1]`.
- `u = 0` ở đầu `-X`, `u = 1` ở đầu `+X`; `v = 0` ở mép `-Z`, `v = 1` ở mép `+Z`.

`SurfaceConfig`:

```js
{
  id: 'log-top',
  length: 2.4, // mét, > 0
  width: 0.8,  // mét, > 0
  topY: 0.5,   // mét, > 0; đồng thời là chiều cao khối gỗ mẫu
  cols: 32,   // số cột theo u, nguyên dương
  rows: 16    // số hàng theo v, nguyên dương
}
```

Ánh xạ thống nhất:

```js
x = (u - 0.5) * length;
y = topY;
z = (v - 0.5) * width;
normal = { x: 0, y: 1, z: 0 };
```

TV4 cung cấp `LogSurface.toWorld(u, v)`, `worldToUV(position)` và `cellIdAt(u, v)`. Mã mẫu có sẵn trong `src/scene/LogSurface.js`.

`worldToUV()` trả `null` nếu điểm không thuộc mặt chẻ. `cellIdAt()` chấp nhận cả biên `u/v = 1` và đưa vào cột/hàng cuối. Giá trị ngoài `[0,1]` là lỗi, không tự bọc sang đầu kia.

**Không mặc định UV của mesh do Three.js tạo trùng UV logic.** Khi châm lửa, chuyển điểm giao thế giới sang UV bằng `worldToUV()`. Khi tô bề mặt, TV2 và TV4 phải dùng đúng công thức trên hoặc chủ động tạo UV tương ứng.

## 3. Lưới vùng cháy

Lưu theo hàng, cột chạy nhanh hơn hàng:

```js
id = row * cols + col;
col = id % cols;
row = Math.floor(id / cols);
u = (col + 0.5) / cols;
v = (row + 0.5) / rows;
cellWidth = length / cols;
cellDepth = width / rows;
areaM2 = cellWidth * cellDepth;
```

`cells[id].id` phải bằng `id`, không dùng mảng thưa. `cells.length = cols * rows`. Mọi vùng, kể cả chưa cháy, đều có trong snapshot.

TV1 có thể dùng bốn hoặc tám vùng lân cận cho truyền nhiệt nhưng phải ghi lựa chọn và điều kiện biên trong tài liệu thuật toán. Biên mặc định không nối vòng. Tính trạng thái mới từ trạng thái cũ, tránh để thứ tự duyệt quyết định hướng lan.

Thay đổi độ phân giải lưới chỉ thực hiện khi khởi tạo/đặt lại toàn hệ thống, không thay nóng giữa một lượt cháy. Hệ số truyền nhiệt cần xét kích thước vùng để không vô tình thay đổi mô hình khi tăng số ô.

## 4. CellSnapshot

| Trường | Kiểu / miền | Ý nghĩa |
|---|---|---|
| `id` | Số nguyên >= 0 | Mã vùng ổn định trong một lượt chạy |
| `u`, `v` | Số thuộc [0,1] | Tâm vùng theo mục 3 |
| `heat` | Số thuộc [0,1] | Mức nóng quy ước |
| `fuel` | Số thuộc [0,1] | Phần gỗ chưa cháy còn lại so với vật liệu ban đầu của vùng |
| `char` | Số thuộc [0,1] | Phần than còn lại so với vật liệu ban đầu |
| `ash` | Số thuộc [0,1] | Phần tro còn lại so với vật liệu ban đầu |
| `phase` | Chuỗi liệt kê bên dưới | Trạng thái ngữ nghĩa do mô hình cháy quyết định |
| `fireIntensity` | Số thuộc [0,1] | Mức phát lửa cục bộ |
| `smokeIntensity` | Số thuộc [0,1] | Mức phát khói cục bộ |
| `glowIntensity` | Số thuộc [0,1] | Mức phát sáng than hồng trên mặt gỗ |
| `emberIntensity` | Số thuộc [0,1] | Mức phát tàn lửa bay |

Tất cả các số phải hữu hạn; không `NaN`, `Infinity`, `undefined` hoặc `null`. Các phần vật liệu không âm; `fuel + char + ash <= 1 + 1e-6`. Phần thiếu hụt đại diện vật liệu đã thoát khỏi vật thể, không phải lỗi bắt buộc phải bù về 1. Đây là quy ước kế toán vật liệu đơn giản, không phải mô hình khối lượng hóa học chính xác.

Trạng thái:

| `phase` | Diễn giải |
|---|---|
| `unburned` | Gỗ còn nguyên, chưa đủ nóng để chuyển sang giai đoạn khác |
| `heating` | Đang được nung nóng nhưng chưa có ngọn lửa |
| `flaming` | Đang cháy có ngọn lửa |
| `smoldering` | Cháy âm ỉ, còn than phản ứng; có thể có khói/than hồng |
| `cooling` | Phản ứng đã ngừng hoặc không còn tự duy trì; nhiệt đang giảm |
| `spent` | Đã cháy hết phần có thể cháy theo ngưỡng mô hình và đã nguội |

TV1 công bố ngưỡng chuyển trạng thái trong cấu hình. Một vùng gỗ nung chưa đủ cháy có thể nguội rồi về `unburned`. Nếu còn gỗ/than và đủ điều kiện, vùng đã nguội có thể được châm lại. Các phần hiển thị **không tự phân loại lại phase bằng ngưỡng riêng**.

Các intensity là dữ liệu chuẩn cho hiệu ứng; `phase` phục vụ giải thích và quan sát. Khi mô hình thật hoàn thiện, TV1 bảo đảm chúng nhất quán. `smoldering` có `fireIntensity = 0`; `spent` có cả bốn intensity bằng 0. `cooling` vẫn có thể có glow hoặc khói giảm dần. Không yêu cầu `smokeIntensity === fireIntensity`: có thể có khói khi lửa bằng 0.

## 5. SimulationSnapshot và quyền sở hữu

```js
{
  contractVersion: '1.0.0',
  seed: 2026,       // số nguyên uint32, 0..4294967295
  revision: 0,      // nguyên không âm; tăng 1 sau mỗi bước mô phỏng
  simTime: 0,       // giây mô phỏng; tăng đúng fixedDt mỗi bước
  surface: { /* SurfaceConfig */ },
  cells: [ /* CellSnapshot, đủ tất cả các vùng */ ]
}
```

- TV1 sở hữu snapshot. Phần khác chỉ được đọc, không sửa cell hoặc mảng.
- `getSnapshot()` trả một **view được mượn**: có thể bị cập nhật ở bước `step()` hoặc `reset()` kế tiếp. Không giữ view để so sánh lịch sử; nếu cần ghi lại, tự sao chép.
- Không dùng JSON stringify/parse trên toàn lưới mỗi khung hình. Snapshot mẫu lưu JSON được; dữ liệu thời gian chạy có thể tái sử dụng bộ nhớ theo cùng cấu trúc công khai.
- `revision` bắt đầu lại ở 0 sau reset. Bộ nhớ đệm phải được reset cùng hệ thống, không giả định revision tăng vĩnh viễn.
- Các effect không dùng revision để quyết định có phát hạt hay không. Nếu snapshot chưa đổi, một bước thời gian vẫn phải được xử lý theo lệnh điều phối.
- Snapshot chỉ mô tả vật thể, không chứa danh sách hạt.

Ví dụ hoàn chỉnh có ở `docs/fixtures/snapshot.v1.json`. Fixture dùng lưới 4×2 cho dễ đọc; cấu hình mục tiêu vẫn là 32×16. Không được hard-code kích thước fixture trong thuật toán.

## 6. API của mô hình cháy — TV1

```js
const simulation = new CombustionModel({ surface, seed, parameters });
simulation.ignite({ u, v, radius, power, duration });
simulation.step(dt);
const snapshot = simulation.getSnapshot();
simulation.reset({ seed });
simulation.dispose();
```

- Constructor nhận cấu hình surface dạng dữ liệu, không nhận mesh. Snapshot ban đầu: thời gian 0, revision 0, fuel 1; heat/char/ash và bốn intensity bằng 0; phase `unburned`.
- `step(dt)` đồng bộ, không có `await`, cập nhật vật liệu, phase và intensity; tăng simTime/revision. Trong bản 1, SceneController luôn truyền `dt = 1/60`.
- `ignite(request)` chỉ đăng ký nguồn nhiệt có thời hạn; không tự chạy bước thời gian và không đặt toàn bộ gỗ sang `flaming`.
- `reset({seed})` giữ cấu hình surface/parameters, xóa mọi nguồn nhiệt đang hoạt động và khôi phục trạng thái ban đầu.
- `dispose()` giải phóng tài nguyên do chính mô-đun sở hữu; gọi lặp lại không gây lỗi. Không dùng dispose thay cho reset.
- `parameters` là cấu hình nội bộ có tài liệu; không đưa ngưỡng cháy vào UI trước khi có giá trị mặc định ổn định.

`IgnitionRequest`:

| Trường | Đơn vị / miền | Mặc định gợi ý |
|---|---|---|
| `u`, `v` | [0,1], vị trí tâm trên mặt chẻ | Từ thao tác người dùng |
| `radius` | Mét, > 0, <= 0.5 | 0.08 |
| `power` | Cường độ cấp nhiệt quy ước [0,1] | 1 |
| `duration` | Giây mô phỏng, > 0, <= 5 | 0.75 |

Phạm vi cấp nhiệt là hình tròn theo khoảng cách **trên mặt gỗ**, không phải khoảng cách UV chưa hiệu chỉnh tỉ lệ. Tâm vùng có khoảng cách `sqrt(((uCell-u)*length)^2 + ((vCell-v)*width)^2)`. Nếu bán kính nhỏ đến mức không chứa tâm ô nào, ít nhất cấp nhiệt cho ô chứa điểm được chọn. Không có khái niệm vượt từ một mép sang mép đối diện.

Nguồn nhiệt hoạt động từ thời điểm lệnh được áp dụng đến hết duration theo đồng hồ mô phỏng. Nhiều nguồn có thể cùng tồn tại; TV1 giới hạn tổng nhiệt một cách có tài liệu. Châm lửa yếu/ngắn có thể không tạo được cháy tự duy trì; dữ liệu đề xuất cần được hiệu chỉnh để thao tác mặc định trình diễn được.

API phải kiểm tra dữ liệu đầu vào và ném `RangeError` cho giá trị ngoài miền. UI chỉ gửi dữ liệu hợp lệ; bộ điều phối xử lý lỗi để thông báo thay vì làm mất toàn bộ cảnh.

## 7. Nguồn phát EffectSource — TV4 ánh xạ, TV2/TV3 sử dụng

Sau mỗi bước mô phỏng, `LogSurface.createSources(snapshot)` trả mảng nguồn phát theo thứ tự cellId tăng dần:

```js
{
  cellId: 3,
  position: { x: 0.9, y: 0.5, z: -0.2 }, // tọa độ thế giới, tâm vùng
  normal: { x: 0, y: 1, z: 0 },           // vector đơn vị
  areaM2: 0.24,                           // diện tích vùng, > 0
  fireIntensity: 0.8,
  smokeIntensity: 0.45,
  glowIntensity: 0.7,
  emberIntensity: 0.15
}
```

Chỉ xuất vùng có ít nhất một intensity > 0. Mảng có thể rỗng. Mất nguồn không có nghĩa phải xóa ngay các hạt đã sinh. Nguồn có glow nhưng không có fire vẫn là dữ liệu hợp lệ.

Snapshot và LogSurface phải có cùng cấu hình surface. Không âm thầm bỏ qua sai lệch lưới. Adapter mẫu kiểm tra điều này.

Tốc độ sinh hạt dùng đơn vị **hạt / m² / giây**:

```js
rateForSource = maxRatePerM2 * source.areaM2 * source.smokeIntensity;
birthBudget += rateForSource * dt;
births = Math.floor(birthBudget);
birthBudget -= births;
```

Thay intensity phù hợp cho fire/ember. Cách tính theo diện tích ngăn việc tăng số ô vô tình tăng tổng hạt. Đây không phải cam kết mọi hình ảnh ở các độ phân giải sẽ giống hệt nhau.

Mỗi effect sở hữu bộ tích lũy phần lẻ của mình. Nếu theo từng cell, giữ phần lẻ khi nguồn tạm biến mất, chỉ reset khi bắt đầu lượt mới; tránh làm mất phần lẻ mỗi lần một nguồn tắt/bật. Nếu số ô nhiều và rate nhỏ gây sinh hạt quá chậm, có thể tích lũy ngân sách tổng rồi chọn nguồn theo trọng số diện tích × intensity. Phương án nào cũng phải giữ tổng rate theo diện tích và tài liệu hóa.

Điểm sinh được phân bố trong ô nguồn bằng kích thước ô từ `context.snapshot.surface`; không chỉ sinh tại tâm. Dịch theo normal một khoảng nhỏ để tránh cắt bề mặt. Offset hiển thị không thay đổi vị trí nguồn trong hợp đồng.

## 8. Trường gió chung — TV3

```js
const wind = new WindField({ speed: 0.6, angleDeg: 0, gustStrength: 0, seed: 2026 });
wind.setSettings({ speed, angleDeg, gustStrength });
const velocity = wind.sample(position, simTime);
wind.reset({ seed });
```

- `speed`: tốc độ gió nền, m/s quy ước, [0,5].
- `angleDeg`: hướng **gió thổi tới**, trong [0,360). 0° = +X; 90° = +Z; 180° = -X; 270° = -Z.
- `gustStrength`: biên độ biến thiên tương đối [0,1]. Để 0 khi tích hợp lần đầu.
- Gió nền: `{x: speed*cos(angle), y: 0, z: speed*sin(angle)}` với angle đổi sang radian.
- `sample()` trả vận tốc không khí `{x,y,z}` cùng đơn vị tọa độ/giây; không trả lực hay độ dịch chuyển mỗi frame.
- Khi speed = 0, gió bằng 0; lực nâng do nhiệt vẫn được hiệu ứng tính riêng.
- `sample(position, simTime)` không được tăng bộ đếm hoặc rút một số ngẫu nhiên mới theo thứ tự gọi. Với cùng dữ liệu đầu vào và seed, phải trả cùng kết quả. Gust nên dùng hàm nhiễu liên tục theo tọa độ/thời gian.
- Mọi effect đọc cùng instance WindField. Mức bám theo gió có thể khác nhau theo loại hạt. Không gán thẳng vận tốc hạt bằng gió ở mọi bước.
- Bản 1: gió tác động chuyển động hiệu ứng, chưa tác động tốc độ cháy/truyền nhiệt. Nếu bổ sung tương tác này phải cập nhật mô hình và tài liệu.
- `reset({seed})` khởi tạo lại phần ngẫu nhiên của gió nhưng giữ settings hiện tại.

## 9. API hệ hạt và hiệu ứng — TV2/TV3

API chung của FireEffect, SmokeEffect và EmberEffect:

```js
const effect = new SmokeEffect({ scene, capacity, seed, parameters });
effect.step(dt, context);   // sinh hạt và cập nhật trạng thái theo thời gian mô phỏng
effect.sync(alpha);         // chỉ chuyển dữ liệu lên GPU; không làm thay đổi tuổi hạt
effect.getStats();          // { alive, capacity, droppedBirths }
effect.reset({ seed });     // xóa hạt, phần lẻ emission, thống kê và trạng thái ngẫu nhiên
effect.dispose();           // gỡ object và hủy geometry/material/texture do nó sở hữu
```

`StepContext`:

```js
{
  simTime,  // thời gian cuối bước, cùng giá trị snapshot.simTime
  snapshot, // view chỉ đọc
  sources,  // view chỉ đọc, khớp snapshot của chính bước này
  wind      // runtime service có sample(position, simTime)
}
```

Các quy tắc bắt buộc:

1. `dt` tính bằng giây mô phỏng; không nhân timeScale thêm lần nữa.
2. Tuổi hạt tăng bằng dt; vận tốc m/s và gia tốc m/s². Nhiễu hoạt ảnh lấy từ simTime/tuổi hạt, không lấy trực tiếp Date.now hoặc performance.now.
3. Không có nguồn mới vẫn phải cập nhật các hạt đang sống.
4. Tuổi thọ hết hoặc alpha giảm về ngưỡng kết thúc thì trả slot về pool.
5. Không vượt capacity. Khi đầy, bỏ phần sinh mới vượt chỗ trống, tăng droppedBirths; không giữ backlog hạt để xả một đợt sau đó. Ngân sách phần lẻ < 1 được giữ riêng.
6. Không tự tạo requestAnimationFrame hoặc vòng lặp riêng trong effect.
7. `sync(alpha)` có thể bỏ qua nội suy ở bản đầu; alpha trong [0,1). Không spawn/update đời sống trong sync/render.
8. Mỗi effect có luồng số ngẫu nhiên riêng, bắt nguồn từ seed chung và tên effect. Thêm khói không được làm thay đổi chuỗi ngẫu nhiên của mô hình cháy.
9. Hạt lửa hết đời không mặc định biến thành hạt khói. Các effect sinh độc lập từ cùng mô hình gỗ.

TV3 cung cấp ParticlePool/ParticleSystem sớm; TV2 dùng chung nền tảng nhưng sở hữu shader và tham số lửa. Cả hai thống nhất tối thiểu các trường nội bộ: position, velocity, age, lifetime, size, alpha. Đây là API nội bộ TV2/TV3, không làm phình SimulationSnapshot.

### 9.1. Giao diện pool tối thiểu để TV2/TV3 bắt đầu độc lập

Trong bản 1 chốt sẵn API sau; TV3 triển khai, TV2 viết FireEffect theo API này:

```js
const pool = new ParticlePool(capacity);
const id = pool.acquire();       // số nguyên slot, hoặc -1 nếu đầy
const a = pool.arrays;           // đối tượng chứa các TypedArray cố định
pool.forEachAlive(id => { /* cập nhật slot đang sống */ });
pool.release(id);                // trả true nếu đã thu hồi, false nếu slot không sống
pool.reset();                   // aliveCount = 0; xóa dữ liệu và khôi phục danh sách trống
pool.aliveCount;                // số nguyên hiện đang sống
pool.capacity;                  // số nguyên cố định, > 0
```

`pool.arrays` có các `Float32Array(capacity)`: `x`, `y`, `z`, `vx`, `vy`, `vz`, `age`, `lifetime`, `size`, `alpha`. Các mảng giữ nguyên tham chiếu đến khi dispose/thay cả pool. `size` là kích thước cơ sở toàn phần của hạt tính bằng mét quy ước; shader có thể suy ra chiều cao/chiều rộng từ tỷ lệ riêng của effect. Alpha thuộc [0,1].

`acquire()` đánh dấu slot sống, đưa tất cả trường của slot về 0. Effect phải gán lifetime > 0 và dữ liệu khởi tạo trước khi cập nhật/render. ID chỉ có ý nghĩa trong chính pool đó, được tái sử dụng sau release và không được giữ như mã hạt vĩnh viễn.

Trong `forEachAlive`, được release chính slot đang duyệt; pool phải bảo đảm các slot còn lại không bị bỏ sót hoặc duyệt hai lần. Không acquire slot mới bên trong callback này. Trình tự effect: sinh hạt trước, sau đó cập nhật toàn bộ hạt sống. Thuộc tính bổ sung như góc xoay/noise seed do từng effect giữ trong TypedArray riêng theo cùng slot; khi acquire phải khởi tạo lại.

`ParticleSystem` là lớp trợ giúp nội bộ do TV3 phát triển, không bắt buộc FireEffect kế thừa. Phần kết nối công khai vẫn là step/sync/getStats/reset/dispose. TV2 có thể dùng pool giả trong nhánh thử theo đúng API này trong lúc TV3 triển khai, nhưng không ghép hai ParticlePool khác nhau vào main.

`LogMaterial` và `FireLight` không cần vòng đời hạt:

```js
logMaterial.sync(snapshot);
fireLight.sync(snapshot, sources);
```

Chúng chỉ đọc dữ liệu. Ánh sáng tổng nên dùng cường độ có trọng số diện tích, tránh tăng độ sáng chỉ vì chia lưới mịn hơn. Nếu TV2 dùng DataTexture RGBA cho vật liệu, thứ tự kênh là **R=heat, G=char, B=ash, A=fuel**, miền [0,1]. Với byte dùng round(value*255). Texel có chỉ số id đúng mục 3; hàng 0 ứng với v thấp, không tự đảo trục; cấu hình texture phải được kiểm tra bằng fixture.

## 10. Thời gian và thứ tự cập nhật — TV1/TV4

- Đơn vị thời gian chung là giây. Bước cố định `fixedDt = 1/60`.
- `wallDt` lấy từ chênh lệch timestamp của requestAnimationFrame rồi chia 1000.
- `timeScale` thuộc [0.25,4], chỉ áp dụng tại SimulationClock.
- Giới hạn wallDt nhận mỗi frame là 0.1 giây và tối đa 8 substep. Nếu quá tải, bỏ phần backlog nguyên bước, giữ phần lẻ và báo số giây mô phỏng bị bỏ. Khi đó mô phỏng có thể chậm hơn thời gian thật; đây là giới hạn bảo vệ, không phải nhảy thời gian.
- Có sẵn `src/core/SimulationClock.js` cho cơ chế trên.

Thứ tự chuẩn trong SceneController:

```js
// 1. Đọc lệnh UI trước khi chạy các bước thời gian.
drainCommands();

// 2. Clock là nơi duy nhất áp dụng pause/timeScale.
const frame = clock.advance(wallDt, runtimeSettings, (dt, nextTime) => {
  simulation.step(dt);
  const snapshot = simulation.getSnapshot();
  // snapshot.simTime phải gần nextTime, sai số <= 1e-6 trong phiên thử.
  const sources = surface.createSources(snapshot);
  const context = { simTime: nextTime, snapshot, sources, wind };
  fire.step(dt, context);
  smoke.step(dt, context);
  embers.step(dt, context);
});

// 3. Dựng hình đúng một lần sau tất cả substep.
const snapshot = simulation.getSnapshot();
const sources = surface.createSources(snapshot);
logMaterial.sync(snapshot);
fireLight.sync(snapshot, sources);
fire.sync(frame.alpha);
smoke.sync(frame.alpha);
embers.sync(frame.alpha);
debugView.sync(snapshot, { fire: fire.getStats(), smoke: smoke.getStats(), embers: embers.getStats() });
renderer.render(scene, camera);
```

Đây là ví dụ tích hợp khi đủ mô-đun, **không phải mã đang chạy trong preview bộ khung**. Có thể tái sử dụng nguồn phát/bộ nhớ sau này mà không đổi ý nghĩa hợp đồng.

Không nhân intensity với FPS. Các animation shader phải lấy simTime để dừng đúng khi pause.

## 11. Lệnh UI, pause, reset và đổi tab

TV4 giữ hàng đợi lệnh. Bộ lệnh bản 1:

```js
{ type: 'ignite', payload: { u: 0.25, v: 0.5, radius: 0.08, power: 1, duration: 0.75 } }
{ type: 'set-wind', payload: { speed: 0.6, angleDeg: 90, gustStrength: 0 } }
{ type: 'set-paused', payload: { paused: true } }
{ type: 'set-time-scale', payload: { timeScale: 2 } }
{ type: 'set-debug-mode', payload: { mode: 'heat' } }
{ type: 'reset', payload: { seed: 2026 } }
```

Mode hợp lệ: `off`, `heat`, `fuel`, `char`, `phase`. Preview hiện tại chỉ kiểm tra một số trường fixture, chưa thực hiện bộ lệnh này.

- Lệnh được xử lý theo thứ tự tới, trước substep kế tiếp; không sửa state giữa một step.
- Khi pause, camera và UI vẫn dùng được, nhưng simTime, nhiệt, nguồn nhiệt có thời hạn, tuổi hạt, phát hạt và nhiễu hoạt ảnh đều dừng.
- Lệnh ignite khi pause có thể được đăng ký vào mô hình nhưng nguồn chỉ bắt đầu tiêu thụ duration khi bước mô phỏng tiếp theo chạy; không tự hiện lửa ngay lúc pause.
- Pause không tích lũy thời gian chờ; xóa phần lẻ clock khi pause.
- Reset thực hiện nguyên khối: đặt lại simulation và clock, reset ba effect và wind theo seed, xóa nguồn phát/bộ đệm/texture cũ, reset bộ đếm debug.
- Reset giữ nguyên camera, settings gió, timeScale, chất lượng và trạng thái pause. Nếu đang pause thì hiển thị gỗ nguyên và vẫn pause. Seed lấy từ payload, không tự sinh ngẫu nhiên.
- Khi gặp reset trong hàng đợi, bỏ tất cả lệnh ignite chưa áp dụng trước reset. Lệnh tới sau reset được xử lý cho lượt mới. Không để nguồn nhiệt cũ sống qua reset.
- Khi tab bị ẩn: bỏ qua cập nhật thời gian. Khi hiện lại: đồng bộ lại timestamp và gọi clock.clearBacklog(); không bù thời gian tab bị ẩn. Không tự thay đổi lựa chọn pause của người dùng.

## 12. Seed, dữ liệu mẫu và phát triển song song

Với cùng cấu hình, seed, số bước và lệnh ở cùng bước, mô hình cháy phải cho kết quả lặp lại trong cùng môi trường. Không cam kết hình ảnh GPU giống từng pixel trên mọi thiết bị.

Fixture `snapshot.v1.json` có các vùng nguyên, nóng, có lửa, âm ỉ và nguội; dùng để phát triển shader/khói trước khi mô hình cháy xong. `assertSnapshot()` kiểm tra cấu trúc, miền số, thứ tự ô và tổng vật liệu; không chứng minh thuật toán cháy đúng hoặc cường độ phù hợp với phase. Việc kiểm tra ngữ nghĩa đó thuộc TV1.

Cách làm độc lập:

| Thành viên | Bắt đầu ngay từ | Đầu ra tuần đầu |
|---|---|---|
| TV1 | SurfaceConfig và kiểu CellSnapshot | Mô hình có API mục 6; snapshot thật vượt qua assertSnapshot |
| TV2 | Fixture và LogSurface.createSources | Lửa và vật liệu đọc đúng intensity/heat/char |
| TV3 | Fixture, nguồn phát và API mục 8–9 | Hệ hạt, khói và trường gió dùng cùng đơn vị |
| TV4 | Preview hiện có và bộ lệnh mục 11 | SceneController, chọn điểm và UI; ghép các API khi sẵn sàng |

Không viết lại fixture thủ công theo cấu trúc riêng của mỗi thành viên. Không giả vờ dữ liệu mẫu đã thể hiện quá trình cháy.

## 13. Checklist kiểm tra tích hợp

- [ ] Cả nhóm dùng cùng contractVersion và cấu hình surface.
- [ ] Bốn góc mặt gỗ khớp UV logic; u/v=1 chọn đúng vùng cuối.
- [ ] Snapshot có đủ vùng và không chứa NaN hoặc số ngoài miền.
- [ ] Châm một vùng làm các hiệu ứng xuất hiện đúng vùng; không bị lật hàng/đầu gỗ.
- [ ] Vùng có smokeIntensity > 0 và fireIntensity = 0 vẫn phát khói.
- [ ] Mảng sources rỗng vẫn cho hạt cũ tiếp tục sống.
- [ ] Gió 0°, 90°, 180°, 270° phản ứng theo đúng quy ước hướng thổi tới.
- [ ] 30/60/120 FPS cho số bước và lượng phát hạt tương đương khi chưa chạm giới hạn quá tải.
- [ ] Cùng intensity đồng đều, đổi lưới 16×8 sang 32×16 không nhân bốn tổng rate phát hạt.
- [ ] Pause/continue không làm hạt già đi hoặc nguồn châm hết hạn trong thời gian chờ.
- [ ] timeScale chỉ được nhân một lần.
- [ ] Reset lặp lại không tích lũy hạt, nguồn sáng, listener hoặc nguồn nhiệt.
- [ ] Đổi tab không khiến mô phỏng nhảy qua một đoạn lớn.
- [ ] Hết nguồn cháy thì hạt còn lại tan hết; không sinh thêm vì backlog cũ.
- [ ] npm test và npm run build thành công trước khi ghép vào main.

Các test hiện có chỉ xác minh fixture, ánh xạ, diện tích nguồn và đồng hồ. TV1 bổ sung test cho mô hình; TV2/TV3/TV4 cùng kiểm tra hình ảnh trên máy trình diễn.

## 14. Thay đổi hợp đồng và giới hạn bản 1

Người đề xuất đổi cấu trúc phải mở PR sửa cùng lúc tài liệu này, kiểu JSDoc, fixture, validator và các phần đang dùng trường thay đổi. TV1 và ít nhất một người tiêu thụ dữ liệu duyệt PR.

Phiên bản được so khớp chính xác. Thêm trường công khai nâng minor (ví dụ 1.1.0); đổi tên, đơn vị hoặc ý nghĩa trường nâng major (2.0.0). Sửa văn phong không đổi dữ liệu không cần đổi contractVersion. Không tự bỏ qua sai phiên bản để chương trình tiếp tục chạy.

Giới hạn đã chốt: một mặt phẳng cố định; chưa mô phỏng cháy bên trong thể tích gỗ, biến dạng/gãy, nước, oxy hay độ ẩm. Shader bề mặt và hướng nguồn phải tuân theo mặt phẳng này. Muốn mở rộng sang bề mặt cong/mesh di động cần hợp đồng ánh xạ mới và dữ liệu surfaceId phù hợp.

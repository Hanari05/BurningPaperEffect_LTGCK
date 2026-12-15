# Chương 03 — Hiệu ứng lửa, vật liệu giấy và viền than hồng

**Người thực hiện:** Uy — TV2
**Phạm vi:** Hiển thị vật liệu giấy, particle lửa, chân lửa dạng ribbon và ánh sáng vùng cháy.
**Hợp đồng dữ liệu:** v2.0.0.

## 3.1. Phạm vi và ranh giới trách nhiệm

TV2 tiếp nhận `snapshot`, `sources`, `simTime` và `wind` từ các mô-đun chung. TV2 không tự tính truyền nhiệt, tiêu thụ nhiên liệu, lượng than/tro, `coverage`, `frontIntensity` hoặc thời điểm chuyển phase. Các giá trị này do CombustionModel của TV1 quyết định.

TV2 chịu trách nhiệm trình bày dữ liệu thành hình ảnh, bao gồm màu sắc và vân giấy, vùng cháy sém, than, tro, viền nóng, lửa, chân lửa và ánh sáng vùng cháy.

PaperMask/picking và hình học giấy do TV4 quản lý. Khi cần thay đổi silhouette hoặc quy tắc hiện diện vật liệu, TV2 phải phối hợp TV4 để bảo đảm mask CPU, shader và picking không bị sai lệch.

SmokeEffect và EmberEffect thuộc phạm vi TV3. TV2 chỉ phối hợp thông qua nguồn dữ liệu và API chung, không tự triển khai hoặc thay đổi thuật toán của hai hiệu ứng này.

## 3.2. Đường dữ liệu vật liệu giấy

`PaperMaterial` tạo hai `DataTexture` RGBA theo đúng kích thước lưới của snapshot. Texture sử dụng `NearestFilter`, không flipY và không tạo mipmap để phép lấy ô trong shader khớp với quy tắc byte của CPU.

| Texture | Kênh R | Kênh G | Kênh B | Kênh A |
|---|---|---|---|---|
| `stateMap` | `heat` | `char` | `ash` | `fuel` |
| `maskMap` | `coverage` | `frontIntensity` | `glowIntensity` | `phaseIndex` |

Các trường trạng thái và cường độ được chuẩn hóa thành byte bằng quy tắc `round(value × 255)`. Riêng `phaseIndex` được lưu trực tiếp theo chỉ số phase từ 0 đến 6 trong `BURN_PHASES`.

Shader lấy trạng thái tại tâm ô để giữ lookup nhất quán với dữ liệu mô phỏng. Hàm `sampleSmoothState()` chỉ nội suy trạng thái màu giữa các ô còn hiện diện, không nội suy `coverage` để thay đổi hình dạng lỗ. Fragment shader thực hiện `discard` khi byte coverage không vượt ngưỡng presence chung. Vì vậy, shader vật liệu không tự tạo lỗ và không làm sống lại ô `gone`.

Màu nền giấy được tạo thủ tục từ noise nhiều tần số và vân sợi có hướng. Khi `heat` tăng, giấy chuyển dần sang dải màu nâu cháy sém. Trường `char` điều khiển màu than đen/nâu đen; `ash` điều khiển sắc xám của tro. `frontIntensity` và `glowIntensity` được sử dụng để hiển thị vùng cháy hoạt động và viền nóng.

Những lớp màu này chỉ là cách hiển thị các trường do mô hình cung cấp, không làm thay đổi dữ liệu mô phỏng.

Viền cháy quanh lỗ được tạo bằng cách đọc `maskMap` của các ô lân cận theo tám hướng: trái, phải, trước, sau và bốn đường chéo. Khoảng cách tới vùng mất vật liệu được dùng để tạo chuyển tiếp màu than không đều trên phần giấy còn hiện diện.

Đây là hiệu ứng màu sắc, không thay đổi hình học lỗ. Hình dạng lỗ vẫn tuân theo mask lưới và quy tắc presence chung. Nếu cần thay đổi silhouette thật, TV2 phải phối hợp TV4 để cập nhật đồng bộ geometry, mask và picking.

## 3.3. Particle lửa — FireEffect

`FireEffect` sử dụng `ParticlePool` chung của TV3 để quản lý vòng đời particle. Nguồn phát được lọc theo các điều kiện:

- Vật liệu còn hiện diện.
- Phase không phải `gone`.
- `fireIntensity` của ô và nguồn phát lớn hơn 0.

Trọng số của từng nguồn được tính theo:

```text
weight = areaM2 × coverage × fireIntensity
```

Tổng trọng số các nguồn:

```text
totalWeight = sum(weight)
```

Tốc độ phát và ngân sách particle:

```text
rate = maxRatePerM2 × totalWeight
birthBudget += rate × dt
births = floor(birthBudget)
```

Phần lẻ của `birthBudget` được giữ cho bước mô phỏng tiếp theo. Nếu số birth vượt capacity còn trống, các birth vượt giới hạn bị bỏ ngay và được ghi nhận trong `droppedBirths`, không giữ backlog để phát bù ở bước sau.

Các particle đã sinh tiếp tục được cập nhật khi nguồn phát ngừng cho đến khi hết lifetime. Gió sử dụng `WindField` chung và chỉ ảnh hưởng chuyển động hiển thị, không tác động ngược vào mô hình cháy.

### Cấu trúc hình học và shader

Mỗi particle được vẽ bằng ba mặt phẳng giao nhau trong một `InstancedBufferGeometry`. Ba mặt phẳng giúp duy trì thể tích biểu kiến khi camera thay đổi góc nhìn, nhưng không phải mô hình thể tích hoặc mô phỏng chất lưu thực sự.

Vertex shader điều chỉnh tỷ lệ rộng/cao của particle và áp dụng độ uốn cho phần thân/ngọn. Fragment shader tạo silhouette bằng profile thân lửa, bụng, vai và crown bo tròn; kết hợp noise, độ bất đối xứng và các lớp màu từ viền cam sẫm qua thân cam đến lõi vàng.

Các giá trị tỷ lệ hiện tại trong `fire.vert.glsl`:

| Thành phần | Hệ số nhân với `aSize` |
|---|---:|
| Chiều rộng | 1.32–1.54 |
| Chiều cao | 1.28–1.52 |

Các hệ số được biến thiên theo `aSeed` để tạo khác biệt kích thước giữa các particle mà không cần thay đổi PRNG của mô phỏng.

Trong `fire.frag.glsl`, silhouette được tạo bằng profile chiều rộng theo chiều cao, noise broad/detail, độ bất đối xứng hai bên và các chuyển tiếp `smoothstep`. Màu sắc được phối theo các lớp viền, thân, lớp trong và lõi sáng. Alpha được điều chỉnh theo `vLife` để particle xuất hiện mềm, duy trì trong vòng đời rồi tan dần.

### Chân lửa và buffer hiển thị

Vị trí gốc của mỗi particle được lưu trong `anchorPositions`, đánh chỉ số theo slot của `ParticlePool`.

Hai mảng `positions` và `drifts` là buffer GPU được pack lại theo thứ tự instance đang sống trong `sync()`. Việc tách hai loại chỉ số này giúp tránh tình trạng anchor bị lệch khi slot particle được thu hồi, tạo lỗ trong pool hoặc được tái sử dụng.

Particle vẫn tiếp tục di chuyển trong mô phỏng. Khi render, `aCenter` sử dụng anchor cố định trên mặt giấy, còn `aDrift` biểu diễn độ lệch đã được giới hạn. Vertex shader áp dụng độ uốn tăng dần theo chiều cao: chân lửa giữ nguyên vị trí, phần thân và ngọn nhận chuyển động.

`sync()` chỉ đồng bộ buffer và cập nhật uniform `uTime`; không tăng tuổi hoặc sinh particle. `uTime` lấy từ `simTime`, do đó hiệu ứng shader dừng khi mô phỏng pause và trở về 0 khi reset.

Cách tổ chức này giúp giữ chân lửa bám vào bề mặt giấy trong khi vẫn duy trì chuyển động vươn lên và uốn cong của phần ngọn.

## 3.4. Chân lửa liên tục — FireFront

`FireFront` dựng ribbon đứng tại các cạnh ngoài của cụm ô đang cháy. Cạnh chung giữa hai ô đang cháy liền kề được bỏ qua để tránh tạo hai lớp ribbon chồng lên nhau.

Các ô không còn vật liệu, ô `gone` hoặc ô chỉ có glow mà không có `fireIntensity` không tạo ribbon.

Mỗi cạnh được biểu diễn bằng hai tam giác, tương ứng sáu đỉnh. Vị trí các cạnh được tính từ tâm ô, kích thước bề mặt và độ phân giải lưới.

Shader sử dụng tọa độ thế giới để tạo mẫu sóng liên tục, không khởi động lại họa tiết tại từng cạnh ô.

### Cấu trúc shader

Shader `fire-front.frag.glsl` kết hợp:

- `baseBand`: dải lửa nền liên tục, tạo cảm giác chân lửa bám vào giấy.
- `tongueMask`: mặt nạ xác định vùng xuất hiện các lưỡi lửa.
- `tipHeight`: chiều cao của từng lưỡi lửa.
- `broadNoise` và `detailNoise`: tạo biến thiên hình dạng theo tọa độ thế giới.
- `flicker`: điều chỉnh độ sáng theo thời gian mô phỏng.

Các lưỡi lửa được tạo từ ba sóng sin dọc theo tọa độ thế giới `along`, với các hệ số hiện tại là 104, 166 và 60. Ba sóng được kết hợp theo trọng số 0.50, 0.25 và 0.25 để tạo biến thiên hình dạng và chiều cao.

Chiều cao lưỡi lửa thay đổi theo `lobe`, `detailNoise` và `intensity`. Các chuyển tiếp đứng sử dụng `smoothstep` để nối lưỡi lửa với dải nền.

Đây là mô tả cấu trúc shader hiện tại, không phải khẳng định rằng tần số hoặc số lượng đỉnh đã giảm so với mọi phiên bản trước.

Fragment shader phải có entry point `void main()` hợp lệ. Kiểm thử Node xác nhận sự hiện diện của entry point này, nhưng không thay thế việc kiểm tra biên dịch shader trên GPU.

### Vòng đời FireFront

`FireEffect` sở hữu FireFront và quản lý vòng đời của nó:

- `FireEffect.step(dt, context)` gọi `fireFront.update(context)`.
- `FireEffect.sync()` gọi `fireFront.sync()`.
- `FireEffect.reset()` reset cả FireEffect và FireFront.
- `FireEffect.dispose()` giải phóng cả hai hiệu ứng.

SceneController không tạo hoặc cập nhật FireFront riêng để tránh cập nhật hoặc giải phóng tài nguyên hai lần.

## 3.5. Ánh sáng vùng cháy — FireLight

`FireLight` sử dụng một `PointLight` chung cho cảnh, không tạo một đèn riêng cho mỗi ô và không bật shadow.

Trọng số nguồn được tính theo diện tích, coverage và tổng cường độ lửa cộng một phần glow còn lại:

```text
strength = fireIntensity + 0.35 × glowIntensity

weight = areaM2 × coverage × strength
```

Vị trí đèn được xác định bằng trung bình có trọng số của các nguồn phù hợp. Cường độ ánh sáng được nhân với `intensityScale`, có flicker xác định theo `snapshot.simTime` và bị giới hạn bởi `maxIntensity`.

Khi không còn nguồn lửa hoặc glow phù hợp, đèn được tắt và vị trí được đưa về 0.

Đèn không được tạo theo từng ô, do đó việc tăng số ô cháy không tự động tạo thêm nhiều PointLight trong scene.

## 3.6. Tham số chính

### FireEffect

| Tham số | Giá trị mặc định trong module |
|---|---:|
| `capacity` | 512 |
| `maxRatePerM2` | 100000 |
| `lifetimeMin` / `lifetimeMax` | 0.25 / 0.65 s |
| `initialSize` | 0.018 m |
| `riseSpeed` | 0.10 m/s |
| `lateralSpeed` | 0.015 m/s |
| `windResponse` | 2.5 |
| `normalOffset` | 0.001 m |

### FireFront

| Tham số | Giá trị mặc định |
|---|---:|
| `heightOffset` | 0.002 m |
| `maxHeight` | 0.04 m |

### FireLight

| Tham số | Giá trị mặc định |
|---|---:|
| `maxIntensity` | 3.0 |
| `intensityScale` | 120 |
| `distance` | 0.45 m |
| `decay` | 2 |
| `heightOffset` | 0.045 m |
| `flickerStrength` | 0.08 |

Các giá trị trên là mặc định trong từng module. Khi khởi tạo, các tham số có thể được truyền qua `parameters` nếu cần cân chỉnh theo cấu hình đã thống nhất của nhóm.

### Preset chất lượng

Preset chất lượng do TV4 quản lý trong `src/config/qualityPresets.js`. TV2 tiếp nhận `capacity` và `fireRate` thông qua constructor của FireEffect, không tự thay đổi cấu hình chung.

| Preset | Fire capacity | Fire rate |
|---|---:|---:|
| Low | 128 | 40000 |
| Balanced | 384 | 100000 |
| High | 512 | 100000 |

Khi đổi preset, SceneController tạo lại các effect theo capacity và rate được truyền vào.

Mật độ phát được tính theo `areaM2 × coverage × fireIntensity`. Không nhân thêm `frontIntensity` vào công thức emission.

## 3.7. Kiểm thử và cách tái hiện

Các kiểm thử liên quan trực tiếp đến TV2 hiện có:

| File kiểm thử | Số lượng | Nội dung |
|---|---:|---|
| `tests/fire-effect.test.js` | 16 | Emission, FPS, vị trí sinh, chuyển động, gió, capacity, đồng bộ buffer, slot reuse, seed, reset và dispose |
| `tests/fire-front.test.js` | 8 | Số cạnh, bỏ cạnh chung, lọc gone/glow-only, reset, dispose và entry point shader |
| `tests/fire-light.test.js` | 12 | Khởi tạo, trọng số, vị trí, giới hạn cường độ, reset và dispose |
| `tests/paperfire-integration.test.js` | 3 | Tích hợp vật liệu, mask, ánh sáng, vòng đời gone/smoldering/spent và reset |

### Kết quả kiểm thử

Trong lần chạy trực tiếp trên source ZIP hiện tại:

```text
ℹ tests 122
ℹ suites 0
ℹ pass 122
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

Tất cả 122 kiểm thử đều Pass, không có test thất bại hoặc bị bỏ qua.

Các kiểm thử bao gồm cả những phần ngoài phạm vi TV2 như SimulationClock, CombustionModel, SmokeEffect, EmberEffect, PaperMask, PaperSurface và WindField. Vì vậy, kết quả 122/122 là kết quả của toàn bộ bộ kiểm thử dự án, không chỉ riêng TV2.

### Cách tái hiện trên máy phát triển

Chạy lần lượt:

```powershell
npm ci

node --test tests/fire-effect.test.js tests/fire-front.test.js tests/fire-light.test.js tests/paperfire-integration.test.js

npm test

npm run build

npm run dev
```

Trong lần rà soát ZIP trên môi trường Linux, `npm test` đã chạy thành công với 122/122 test. Tuy nhiên, `npm run build` dừng với thông báo `vite: Permission denied` khi khởi chạy Vite từ bộ `node_modules` có sẵn trong ZIP. Do đó chưa thể dùng kết quả này để kết luận production build thành công hoặc thất bại.

Cần chạy lại `npm ci` và `npm run build` trên máy Windows để xác nhận quy trình build và Single-file verification trước khi bàn giao chính thức.

Không đưa `node_modules/` hoặc `dist/` vào PR.

## 3.8. Giới hạn và bằng chứng hình ảnh

Ba mặt phẳng giao nhau của FireEffect là billboard particle, không phải mô phỏng thể tích hoặc chất lưu. Khi nhìn từ một số góc camera, các mặt phẳng trong suốt có thể chồng lên nhau và tạo ra giới hạn về chiều sâu biểu kiến.

FireFront là ribbon được dựng theo các cạnh của ô đang cháy. Độ chính xác vị trí và hình dạng vùng cháy vẫn phụ thuộc vào lưới snapshot. Shader chỉ tạo biến thiên màu sắc và hình dạng hiển thị, không thay đổi dữ liệu cháy hoặc hình học lỗ thủng.

Viền cháy trong PaperMaterial làm mềm chuyển tiếp màu than quanh lỗ, không thay đổi quy tắc coverage hoặc hình học mất giấy. Muốn thay đổi silhouette thật phải phối hợp TV4 để cập nhật geometry, mask và picking đồng bộ.

Khói và tàn cháy thuộc TV3, không nằm trong phạm vi hiệu chỉnh của chương này.

TV2 đã chọn phiên bản hình ảnh hiện tại làm baseline sau khi đối chiếu các video render được cung cấp trong quá trình tinh chỉnh. Thư mục `docs/images/fire/` được dành cho ảnh và video nghiệm thu. Cần bổ sung ảnh hoặc video được ghi trực tiếp từ bản chạy cuối trên máy Windows vào thư mục này trước khi tạo PR để người review có bằng chứng đối chiếu.

Kiểm thử Node xác nhận logic mô phỏng, vòng đời particle, buffer và các điều kiện tích hợp. Những kiểm thử này không xác nhận chất lượng render GPU và không thay thế việc kiểm tra shader trên máy trình diễn.

# Chương 04 — Hệ hạt, khói, tàn lửa và gió

**Người thực hiện:** Diệp — TV3  
**Phạm vi:** Hệ hạt dùng chung, khói, tàn lửa bay lên và trường gió.  
**Hợp đồng dữ liệu:** v2.0.0.

## 4.1. Phạm vi và vị trí trong hệ thống

TV3 nhận `snapshot`, danh sách `sources`, `simTime`, bề mặt giấy và trường gió từ vòng lặp chung của `SceneController`. Mô hình cháy của TV1 quyết định trạng thái vật liệu và các cường độ `smokeIntensity`, `emberIntensity`; TV3 chỉ chuyển chúng thành hiệu ứng nhìn thấy. TV4 quản lý vòng lặp, chất lượng và tích hợp; TV2 tái sử dụng lớp `ParticlePool` cho lửa. Tro rơi và tro đọng là hiệu ứng khác do TV4 phụ trách, không phải tàn lửa nhỏ của chương này.

Trong mỗi bước cố định `1/60 s`, mô hình cập nhật trước, `PaperSurface.createSources(snapshot)` tạo nguồn theo trạng thái mới, rồi các hiệu ứng gọi `step(dt, context)`. `sync()` chỉ chuyển dữ liệu hạt sang GPU để render. Nhờ vậy, pause không tăng tuổi hạt hoặc sinh hạt mới; camera và giao diện vẫn có thể cập nhật. Không có vòng lặp RAF riêng cho khói hay tàn lửa.

## 4.2. Pool và quy tắc phát hạt

`ParticlePool` cấp phát trước các mảng `Float32Array` cho vị trí, vận tốc, tuổi, tuổi thọ, kích thước và độ trong suốt. Mỗi hạt dùng một slot; `acquire()` lấy slot trống và `release()` trả slot để tái sử dụng. Capacity cố định, nên lượng hạt sống không vượt giới hạn cấu hình. `reset()` xóa trạng thái và đưa toàn bộ slot về danh sách trống; `dispose()` của từng effect còn giải phóng geometry và material trên GPU.

`ParticleEmitter` dùng chung thuật toán phát cho khói và tàn lửa, nhưng mỗi effect có pool và chuỗi giả ngẫu nhiên riêng theo seed. Với từng nguồn còn vật liệu:

```text
weight_i = areaM2_i × coverage_i × intensity_i
rate = maxRatePerM2 × sum(weight_i)
birthBudget += rate × dt
births = floor(birthBudget)
accepted = min(births, capacity - alive)
```

`intensity` là `smokeIntensity` hoặc `emberIntensity` tương ứng. Phần lẻ của ngân sách được giữ sang bước sau; số hạt vượt capacity bị bỏ ngay và cộng vào `droppedBirths`, không xả bù về sau. Bộ phát chọn nguồn theo trọng số, rồi dùng `surface.sampleEmission()` để tìm điểm còn giấy trên bề mặt cong và dịch ra ngoài theo pháp tuyến. Nếu không tìm được điểm hợp lệ, lượt đó được ghi vào `missedSamples`. Ô đã `gone` không phát hạt. Hạt cũ tiếp tục sống theo tuổi thọ khi nguồn phát biến mất.

Đoạn cốt lõi trong [`ParticleEmitter.emit()`](../../src/particles/ParticleEmitter.js) cho thấy phép lọc nguồn và cách xử lý giới hạn hạt:

```js
if (!cell || !isMaterialPresent(cell) || source[this.field] <= 0) continue;
const weight = source.areaM2 * source.coverage * source[this.field];
totalWeight += weight;
this._birthBudget += maxRatePerM2 * totalWeight * dt;
const births = Math.floor(this._birthBudget + 1e-10);
this._birthBudget = Math.max(0, this._birthBudget - births);
const accepted = Math.min(births, available);
this.droppedBirths += births - accepted;
```

Trích đoạn đã lược phần chọn nguồn và cấp phát để tập trung vào ngân sách; trong hàm thật, tổng trọng số được tính xong trước khi cập nhật `_birthBudget`. Mỗi effect khởi tạo emitter với `field` riêng, nên cùng công thức nhưng dùng đúng cường độ khói hoặc tàn. Pool chỉ quản lý slot; thuật toán chuyển động nằm trong từng effect.

## 4.3. Khói

`SmokeEffect` vẽ mỗi hạt bằng một quad trong `InstancedBufferGeometry`. Vertex shader hướng và kéo dài quad theo vận tốc chiếu lên camera; fragment shader tạo biên mềm, biến thiên nhẹ bên trong và màu xám. `depthTest` bật, `depthWrite` tắt để các lớp khói trong suốt chồng lên nhau mà không ghi đè độ sâu của giấy.

Hạt khói được nâng lên theo `riseSpeed`, nhận vận tốc ngang từ `WindField` và một trường xoáy trơn. Độ xoáy tăng dần trong 1,8 giây đầu để khói gần gốc ít trôi ngang. Kích thước tăng theo `growthRate`; alpha hiện nhanh trong 1% đầu tuổi thọ và tan từ 55% tuổi thọ trở đi. Các hạt có khác biệt nhỏ về kích thước, tốc độ bay và alpha để làn khói bớt đều. Khói sinh trong phase `smoldering` vẫn hoạt động khi không có lửa: hạt loại này bay chậm hơn, ít xoáy hơn và được shader hiển thị rõ hơn.

Trong [`SmokeEffect.step()`](../../src/effects/SmokeEffect.js), hạt bám dần vào tổng vận tốc gió và xoáy bằng hệ số mượt `1 - exp(-windResponse × dt)`. Xoáy được tính theo tọa độ và thời gian, vì vậy các hạt gần nhau có chuyển động liên tục thay vì mỗi frame nhận một cú đẩy ngẫu nhiên:

```js
const follow = 1 - Math.exp(-p.windResponse * dt);
const eddyStrength = p.turbulenceStrength * (this._smoldering[id] ? 0.5 : 1)
  * smoothstep(0, 1.8, a.age[id]);
const eddyX = eddyStrength * Math.sin(phaseX) * Math.cos(phaseZ);
const eddyZ = -eddyStrength * Math.cos(phaseX) * Math.sin(phaseZ);
a.vx[id] += (velocity.x + eddyX - a.vx[id]) * follow;
a.vz[id] += (velocity.z + eddyZ - a.vz[id]) * follow;
a.x[id] += a.vx[id] * dt;
a.y[id] += a.vy[id] * dt;
a.z[id] += a.vz[id] * dt;
```

`phaseX` và `phaseZ` trong code gốc phụ thuộc vào vị trí hạt, `simTime` và pha tạo từ seed. Sau khi di chuyển, kích thước tăng thêm `growthRate × dt`; alpha được nhân với hai đường `smoothstep` để hiện nhanh và tan mềm. Shader nhân alpha của hạt âm ỉ với hệ số riêng, còn thời gian sống và tốc độ phát vẫn do cùng quy tắc quản lý.

Bản tích hợp còn có `SmokeRibbon`: các dải hình học ngắn nối các mẫu khói liên tiếp, uốn theo gió và tan dần giữa lớp hạt khuếch tán. Đây là lớp bổ sung trong cảnh chung; ngân sách và vòng đời của nó tách khỏi `SmokeEffect`. Theo README, mức Cân bằng cho phép tối đa 14 dải.

**Ghi chú ảnh 1 — cần bổ sung:** Chụp cận cảnh khói trong bản v1.0.0 ở góc **Ngang**, một ảnh khi giấy đang cháy có lửa và một ảnh khi giấy chỉ còn âm ỉ. Giữ cùng góc camera và mức chất lượng để người đọc thấy khói vẫn sinh khi lửa đã tắt, đồng thời phân biệt dải khói với lớp hạt khuếch tán. Ảnh `smoke-calm.png` hiện có là ảnh trang thử nguồn tĩnh, chưa chứng minh được ca âm ỉ trên cảnh cuối.

## 4.4. Tàn lửa bay lên

`EmberEffect` dùng `THREE.Points` để vẽ các đốm sáng nhỏ. Mỗi hạt bật lên với vận tốc và độ lệch ngang biến thiên, bị gió kéo theo mặt phẳng X/Z, chịu trọng lực quy ước và giảm alpha theo tuổi. Shader đổi sắc từ cam sáng sang đỏ sẫm khi nguội. Hạt được thu hồi khi hết tuổi thọ hoặc đi xuống dưới mặt nền. Hiệu ứng này không mô phỏng va chạm, nảy hay lớp tro đọng.

[`EmberEffect.step()`](../../src/effects/EmberEffect.js) dùng tích phân theo bước thời gian: lấy vận tốc hiện tại để cập nhật vị trí, trừ `0.5 × gravity × dt²` cho độ cao, rồi giảm vận tốc đứng. Vận tốc ngang tiến dần về vận tốc gió:

```js
const follow = 1 - Math.exp(-p.windResponse * dt);
a.vx[id] += (velocity.x - a.vx[id]) * follow;
a.vz[id] += (velocity.z - a.vz[id]) * follow;
a.x[id] += a.vx[id] * dt;
a.y[id] += a.vy[id] * dt - 0.5 * p.gravity * dt * dt;
a.z[id] += a.vz[id] * dt;
a.vy[id] -= p.gravity * dt;
if (a.y[id] <= 0) { this.pool.release(id); return; }
a.alpha[id] = p.opacity * (1 - a.age[id] / a.lifetime[id]) ** 1.5;
```

Tuổi hạt được tăng trước đoạn này; nếu đạt `lifetime`, slot đã được thu hồi ngay. Khi render, `particleHeat = 1 - age/lifetime` làm màu chuyển từ cam sáng lúc mới sinh sang đỏ sẫm trước khi tắt. `gravity = 0,08 m/s²` là tham số tạo hình, không phải gia tốc trọng trường thực.

**Ghi chú ảnh 2 — cần bổ sung:** Chụp một khung hình cận vùng cháy ở góc **Ngang** hoặc **Chéo** khi tàn lửa đang bay lên. Chú thích rõ các đốm sáng bay lên là `EmberEffect`, còn mảnh rơi xuống là tro của TV4. Có thể dùng hai khung hình cùng góc cách nhau một khoảng ngắn để thấy tàn lửa nguội và biến mất.

## 4.5. Trường gió dùng chung

`WindField.sample(position, simTime)` trả về vận tốc trên mặt phẳng X/Z từ tốc độ, góc hướng và cường độ gió giật. Hướng `0°` là `+X`, `90°` là `+Z`; gió giật biến thiên trơn theo vị trí và thời gian mô phỏng. Cùng seed, vị trí và thời gian cho cùng kết quả. `setSettings()` cập nhật các tham số từ giao diện; `reset()` khôi phục pha theo seed. Gió ảnh hưởng chuyển động của lửa, khói, tàn lửa và tro trong cảnh, nhưng không thay đổi thuật toán truyền nhiệt hoặc tốc độ cháy của TV1.

Trong [`WindField.sample()`](../../src/environment/WindField.js), gió giật là sóng sin có chu kỳ thời gian 4 giây và bước sóng không gian 0,5 m; `_phase` được tạo từ seed khi reset:

```js
const wave = simTime * (2 * Math.PI / 4)
  + position.x * (2 * Math.PI / 0.5)
  + position.z * (2 * Math.PI / 0.5) + this._phase;
const gain = 1 + gustStrength * Math.sin(wave);
return { x: speed * Math.cos(angle) * gain,
  y: 0, z: speed * Math.sin(angle) * gain };
```

Vì `gain` nằm trong khoảng `1 ± gustStrength`, gió giật thay đổi vận tốc tức thời nhưng không tăng số hạt được phát. Khi `speed = 0`, hàm trả vận tốc ngang bằng 0; khói vẫn bay lên nhờ `riseSpeed` của chính effect.

| Không gió | Gió 0,05 m/s theo +Z |
|---|---|
| ![Làn khói đứng trên trang thử TV3](../images/particles/smoke-calm.png) | ![Làn khói nghiêng theo gió trên trang thử TV3](../images/particles/smoke-wind.png) |

*Hình 4.1. So sánh trang thử TV3 cùng nguồn đứng yên và seed 2026 sau khoảng 7 s; ảnh trái có 64 hạt, ảnh phải có 62 hạt. Gió hướng +Z. Cặp ảnh kiểm tra hướng và hình khói, không đo FPS.*

| Cảnh tích hợp C, gió 0 | Cảnh tích hợp C, gió 0,05 m/s theo +X |
|---|---|
| ![Cảnh tích hợp C khi không có gió](../images/particles/integrated-calm.png) | ![Cảnh tích hợp C khi có gió](../images/particles/integrated-wind.png) |

*Hình 4.2. Ảnh Edge headless sau khi châm tâm: bên trái tại 11,57 s mô phỏng, bên phải tại 13,02 s. Hai ảnh khác thời điểm và nguồn cháy đang lan, nên chỉ minh họa cảnh tích hợp và tác động gió tổng thể, không dùng để đo độ lệch của từng hạt hoặc thay bằng chứng bản v1.0.0.*

**Ghi chú ảnh 3 — cần bổ sung cho bản cuối:** Chụp cùng một kịch bản, seed, thời điểm mô phỏng và góc **Ngang** trên bản v1.0.0 với gió `0` và gió `0,05 m/s`; ghi hướng gió trong chú thích. Hình 4.1 dùng nguồn đứng yên của trang thử; hình 4.2 dùng cảnh tích hợp C nhưng khác thời điểm mô phỏng. Chưa cặp nào thay thế được phép so sánh kiểm soát trên bản cuối.

## 4.6. Tham số và ngân sách bản tích hợp

Các giá trị dưới đây lấy từ `createParticleEffects.js` và `qualityPresets.js`; đây là cấu hình cảnh chung, khác một số giá trị mặc định trong từng module.

| Mức chất lượng | Khói tối đa | Tốc độ khói / m² / s | Tàn lửa tối đa | Dải khói tối đa |
|---|---:|---:|---:|---:|
| Thấp | 512 | 8.000 | 32 | 7 |
| Cân bằng | 1.280 | 16.000 | 64 | 14 |
| Cao | 2.048 | 24.000 | 128 | 20 |

Trong cảnh chung, khói có tuổi thọ `4,5–5,5 s`, tốc độ nâng `0,024 m/s`, kích thước đầu `0,012 m`, tăng `0,007 m/s` và opacity cơ sở `0,065`. Tàn lửa phát tối đa `20.000 hạt/(m²·s)`, tuổi thọ mặc định `0,6–1,2 s`. Capacity được chọn lúc tạo effect; khi đổi mức chất lượng cho lượt chạy tiếp theo, controller tạo lại các effect theo preset mới.

## 4.7. Kiểm thử và bằng chứng

Các test TV3 gồm `particle-pool.test.js`, `wind-field.test.js`, `smoke-effect.test.js`, `ember-effect.test.js` và `smoke-ribbon.test.js`. Chúng kiểm tra giới hạn và tái sử dụng slot, seed/reset, hướng gió, phát theo nguồn, hạt sống tiếp sau khi nguồn mất, quá tải capacity, đồng bộ buffer và giải phóng tài nguyên. Test Node kiểm tra logic và dữ liệu GPU được chuẩn bị; hình ảnh thực tế vẫn cần xem trên trình duyệt/WebGL.

Chạy trực tiếp năm file test trên ở bản mã hiện tại bằng `node --test`: **47 test đạt, 0 thất bại, 0 bỏ qua**. Kết quả này chỉ áp dụng cho năm file TV3, không bao gồm kiểm thử tích hợp hay dựng hình trên GPU.

README bản v1.0.0 ghi 168 kiểm thử tự động cho **toàn dự án**, không phải riêng TV3. [Bảng kiểm tích hợp](../test-checklist.md) ghi một phép đo Node với seed 2026, mức Cân bằng và gió 0: ca B đạt đỉnh 992 hạt khói, 19 tàn lửa; ca D đạt 1.190 khói, 23 tàn lửa, không có lượt bỏ do đầy. Đây là số đếm mô phỏng, không phải FPS. [Tài liệu ngân sách](../particle-budgets.md) còn lưu các phép đo lịch sử với capacity và cấu hình cũ; không dùng các số đó làm kết quả của bản v1.0.0.

Khi nghiệm thu trên máy trình diễn, cần quan sát thêm độ che lửa, pause/reset, các góc camera và số hạt sống so với capacity. Các hình 4.1–4.2 là bằng chứng của trang thử và cảnh tích hợp C đã lưu trong kho; ba ghi chú ảnh ở trên đánh dấu phần hình ảnh bản v1.0.0 vẫn cần chụp để nghiệm thu cuối.

## 4.8. Giới hạn và tài liệu liên quan

Khói và tàn lửa là hiệu ứng đồ họa thời gian thực, không phải mô phỏng chất lưu hay hóa học của khói. Hình khói phụ thuộc góc nhìn, độ trong suốt và số lớp chồng; giới hạn hạt giữ hiệu năng nhưng có thể bỏ lượt sinh khi nguồn quá mạnh. Gió chưa tác động ngược vào mô hình cháy. Số liệu test Node không chứng minh FPS trên GPU hoặc chất lượng render ở mọi máy.

Chi tiết hợp đồng dữ liệu, API, công thức và phép đo nằm trong [bàn giao TV3](../tv3-handoff.md), [ngân sách hạt](../particle-budgets.md), [bảng kiểm tích hợp](../test-checklist.md) và [README](../../README.md).

### Nguồn tham khảo và đối chiếu

| Nguồn trong kho | Nội dung sử dụng trong chương |
|---|---|
| [`ParticlePool.js`](../../src/particles/ParticlePool.js), [`ParticleEmitter.js`](../../src/particles/ParticleEmitter.js) | Cấu trúc slot, cấp phát/thu hồi, công thức phát hạt và xử lý quá tải |
| [`SmokeEffect.js`](../../src/effects/SmokeEffect.js), [`SmokeRibbon.js`](../../src/effects/SmokeRibbon.js), [`EmberEffect.js`](../../src/effects/EmberEffect.js) | Chuyển động, tuổi thọ và cách vẽ khói, dải khói, tàn lửa |
| [`WindField.js`](../../src/environment/WindField.js), [`SceneController.js`](../../src/core/SceneController.js) | Trường gió và thứ tự cập nhật trong cảnh chung |
| [Bàn giao TV3](../tv3-handoff.md), [ngân sách hạt](../particle-budgets.md), [bảng kiểm TV4](../test-checklist.md) | Điều kiện chụp ảnh lịch sử, tham số và phép đo tích hợp |
| [README dự án](../../README.md), [phân công nhóm](../team-assignments.md) | Phạm vi TV3 và cấu hình bản v1.0.0 |

Thuật toán và hình ảnh được đối chiếu với mã nguồn và tài liệu nội bộ của nhóm; chương này không sử dụng tài sản hoặc thuật toán chép từ nguồn ngoài.

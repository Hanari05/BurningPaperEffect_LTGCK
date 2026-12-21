# Bàn giao TV3 — pool, khói, tàn cháy và gió

Bản tích hợp C 3D dùng chung SceneController và CurvedPaper. Xem mục 3 để kiểm tra khi ghép.

`npm.cmd run dev` mở cảnh chính. Trang smoke-preview.html chỉ để thử riêng.

Đọc cùng [hợp đồng dữ liệu v2.0.0](data-contract.md) và [ngân sách, tham số hạt](particle-budgets.md). Hợp đồng là nguồn chuẩn về tọa độ, đơn vị và trách nhiệm các bên.

## 1. Thành phần và phạm vi sử dụng

| Tệp | Bên dùng | Trách nhiệm |
|---|---|---|
| `src/particles/ParticlePool.js` | TV2, TV3 | Slot cố định, dữ liệu hạt, cấp phát và thu hồi |
| `src/environment/WindField.js` | TV2, TV3, TV4 | Vận tốc gió chung tại vị trí và thời gian mô phỏng |
| `src/effects/SmokeEffect.js` | TV4 | Khói: sinh, bay lên, bám gió, tản nhẹ, nở và tan |
| `src/effects/EmberEffect.js` | TV4 | Tàn nhỏ: bật lên, chịu gió/trọng lực quy ước, nguội và tắt |
| `src/particles/ParticleEmitter.js` | Nội bộ TV3 | Quy tắc phát hạt, phần lẻ, chọn nguồn và PRNG riêng mỗi hệ |

TV4 chỉ cần constructor và các hàm công khai dưới đây. Không cần sửa mã TV3 để đổi mật độ, tuổi thọ hoặc sức gió: truyền `parameters` lúc tạo effect và gọi `wind.setSettings()` khi UI thay đổi. Đổi capacity hoặc tham số effect hiện cần hủy effect rồi tạo lại ở ranh giới lượt chạy; chưa có API cập nhật chúng trực tiếp.

Các thuộc tính `mesh`, `points`, `geometry`, `material`, `pool`, `emitter`, buffer GPU và tên attribute là chi tiết nội bộ của effect, không phải giao diện để SceneController phụ thuộc vào. Riêng `ParticlePool.arrays` là API công khai khi TV2 tự viết hiệu ứng lửa.

## 2. TV4: tạo module trong cảnh chung

Ví dụ import dưới đây tính từ module đặt trong `src/core/`, chẳng hạn SceneController mà TV4 sẽ triển khai. `scene` phải là `THREE.Scene` hiện có. `simulation` là mô hình thật của TV1 theo mục 7 của hợp đồng; không phải module đã được tạo trong hướng dẫn này.

```js
import { SmokeEffect } from '../effects/SmokeEffect.js';
import { EmberEffect } from '../effects/EmberEffect.js';
import { WindField } from '../environment/WindField.js';
import { SimulationClock } from './SimulationClock.js';
import { PaperSurface } from '../scene/PaperSurface.js';
import { assertSnapshot } from '../shared/assertSnapshot.js';

const initialSnapshot = simulation.getSnapshot();
assertSnapshot(initialSnapshot);
if (Math.abs(initialSnapshot.simTime) > 1e-6) {
  throw new Error('Khởi tạo đồng hồ cùng lượt mô phỏng mới có simTime = 0');
}

let seed = initialSnapshot.seed;
const surface = new PaperSurface(initialSnapshot.surface);
const clock = new SimulationClock();
const wind = new WindField({ speed: 0.05, angleDeg: 0, gustStrength: 0, seed });
const smoke = new SmokeEffect({
  scene, seed, capacity: 1024,
  parameters: {
    maxRatePerM2: 16000, opacity: 0.065,
    initialSize: 0.012, growthRate: 0.007,
    riseSpeed: 0.024, lifetimeMin: 4.5, lifetimeMax: 5.5,
  },
});
const embers = new EmberEffect({
  scene, seed, capacity: 64,
  parameters: { maxRatePerM2: 20000 },
});
```

Đây là điểm bắt đầu TV3 đề xuất sau khi Diệp duyệt làn khói trên trang thử. `16000` là mức khởi đầu cho cảnh thật, chưa được đo FPS hoặc độ che lửa trên cảnh tích hợp. Những tham số không ghi tiếp tục dùng defaults của từng effect. Mật độ thực tế còn phụ thuộc diện tích, coverage và intensity do TV1 cung cấp; preset không bảo đảm số hạt cố định với mọi snapshot.

Hai constructor tự thêm object vào `scene`; TV4 không gọi `scene.add()` lần nữa. Mỗi effect tự tạo một pool riêng, dùng chung **thiết kế/class** `ParticlePool`, không dùng chung một instance pool. `wind` là một instance chung để mọi effect đọc cùng trường gió.

Nếu controller đã có `clock`, `surface` hoặc `wind`, dùng lại instance đó thay vì tạo bản thứ hai. Mô hình và đồng hồ phải bắt đầu cùng thời điểm. Khi đổi cấu hình mặt giấy hoặc độ phân giải, khởi tạo lại các thành phần liên quan theo hợp đồng.

## 3. TV4: một vòng lặp điều phối

Đoạn sau minh họa vòng lặp duy nhất của controller. Các biến `renderer`, `camera`, `paperMaterial`, `mask` là tài nguyên TV4 đã tạo; `paperMaterial` và `mask` lần lượt theo API `PaperMaterial` và `PaperMask` hiện có. Nếu controller đã có RAF, ghép phần thân vào RAF đó, không đăng ký thêm RAF cho khói hoặc tàn.

```js
const runtimeSettings = { paused: false, timeScale: 1 };
let previousTimestamp = null;
let rafId = 0;

function animate(timestamp) {
  if (document.hidden) {
    previousTimestamp = null;
    clock.clearBacklog();
    rafId = requestAnimationFrame(animate);
    return;
  }

  const wallDt = previousTimestamp === null ? 0 : (timestamp - previousTimestamp) / 1000;
  previousTimestamp = timestamp;
  // TV4 áp dụng hàng đợi lệnh trước clock.advance(), không sửa cell giữa substep.
  const frame = clock.advance(wallDt, runtimeSettings, (dt, nextTime) => {
    simulation.step(dt);
    const snapshot = simulation.getSnapshot();
    if (!Number.isFinite(snapshot.simTime) || Math.abs(snapshot.simTime - nextTime) > 1e-6) {
      throw new Error('Mô hình và SimulationClock đang lệch simTime');
    }
    const sources = surface.createSources(snapshot);
    const context = { simTime: nextTime, snapshot, sources, wind, surface };
    smoke.step(dt, context);
    embers.step(dt, context);
  });

  const snapshot = simulation.getSnapshot();
  paperMaterial.sync(snapshot);
  mask.sync(snapshot);
  smoke.sync(frame.alpha);
  embers.sync(frame.alpha);
  renderer.render(scene, camera);
  // UI thống kê có thể đọc smoke.getStats() và embers.getStats().
  rafId = requestAnimationFrame(animate);
}

rafId = requestAnimationFrame(animate);
```

`dt` đã là giây mô phỏng do đồng hồ tính; không nhân `timeScale` lần nữa. `context.simTime` là cuối substep và phải bằng `snapshot.simTime`. Khi mô hình thật lệch thời gian, sửa phía điều phối/mô hình; không gán lại `snapshot.simTime` để che lỗi. Snapshot thuộc TV1, bên nhận chỉ đọc.

Tạo `sources` mới ở **mỗi substep** bằng `PaperSurface.createSources(snapshot)` vì coverage/intensity có thể đổi. Chỉ cache nguồn khi dùng fixture tĩnh để kiểm thử, không cache nguồn của mô hình thật qua nhiều bước.

Khi pause, `clock.advance()` không gọi callback bước; `sync()` và render vẫn chạy, nên UI/camera còn dùng được. `sync(alpha)` hiện không nội suy nhưng nhận `alpha` trong `[0,1)`; hàm không sinh hạt, tăng tuổi hoặc đổi seed.

FireEffect và FireLight đã được ghép vào cảnh chính.

### Ghép khói với lửa trên cảnh TV4 hiện có

Nhánh `feat/paper-controller` của Hân đã có `src/core/createParticleEffects.js`, `src/config/qualityPresets.js` và `SceneController`. Trong `SceneController.frame()`, mô hình chạy trước, `PaperSurface.createSources(snapshot)` tạo nguồn mới trong mỗi substep, rồi cả lửa và khói nhận cùng `context`. Giữ trình tự này. Không tạo RAF, đồng hồ hoặc danh sách nguồn riêng cho khói; `Object.values(this.effects)` đã gọi `step()` và `sync()` cho cả ba effect.

`SmokeEffect.step()` dùng smokeIntensity độc lập với lửa. Khi giấy âm ỉ, khói vẫn sinh nếu ô còn vật liệu và smokeIntensity > 0. Truyền surface trong context để cả ba hệ dùng sampleEmission. Khói mới tăng độ xoáy chậm trong 1,8 s đầu và dùng biên độ xoáy mặc định 0,004 m/s; giữ `riseSpeed = 0.024` m/s do factory truyền cho đến khi kiểm tra hình ảnh trên cảnh chung. Trước khi đánh giá khói nghiêng, đặt gió và giật về 0 rồi reset: cảnh mở mặc định với gió 0,05 m/s, còn hạt cũ giữ vận tốc đã nhận trước đó.

Fade-in của hạt khói nay hoàn tất trong 1% tuổi thọ thay vì 8%. Với ca châm tâm seed 2026 và preset Balanced, phép đo Node cho thấy hạt khói đầu tiên vẫn sinh ở 1,20 s mô phỏng nhưng đạt ngưỡng alpha 0,015 ngay ở 1,20 s (trước đây khoảng 1,32 s). Lửa bắt đầu ở khoảng 0,47 s; phần trễ còn lại do rate nguồn khói ở đầu lượt, không thuộc fade-in. Không đổi công thức phát, dữ liệu mô hình hay preset của Hân.

Cấu hình C trong createParticleEffects.js dùng bộ thông số ở mục 2. Các mức Low, Balanced và High có smokeRate lần lượt 8.000, 16.000 và 24.000, capacity 512, 1.024 và 1.536.

Đo Node trên ca D hai điểm châm cho thấy Balanced 16.000 đạt đỉnh 1.024 và bỏ 185 lượt; thử 12.000 đạt đỉnh 902, không bỏ lượt. TV3 đề xuất Hân thử 12.000 trong `qualityPresets.js` cho Balanced rồi đối chiếu ảnh/FPS trên cảnh chung trước khi chốt. Xem bảng số liệu ở [ngân sách hạt](particle-budgets.md).

`SmokeEffect.getStats()` và `EmberEffect.getStats()` nay có `missedSamples` bên cạnh `alive`, `capacity`, `droppedBirths`. `missedSamples` tăng khi mask mịn không còn điểm sinh hợp lệ trong ô được chọn; `droppedBirths` chỉ tăng khi pool đầy. Không phát bù các lượt này. TV4 có thể đưa hai trường vào thống kê/debug và kiểm tra chúng về 0 sau reset. Tên trường là `missedSamples` ở cả hai effect.

Ảnh so sánh cùng nguồn đứng yên, seed 2026, sau khoảng 7 s trên Edge headless: [gió 0](images/particles/smoke-calm.png) và [gió 0,05 m/s](images/particles/smoke-wind.png). Trang thử dùng 64/62 hạt tại hai thời điểm chụp; đây là ảnh kiểm tra hướng và hình khói, không phải phép đo FPS của cảnh tích hợp. Gió trong trang thử hướng +Z; xem từ trên để xác nhận hướng thế giới khi đánh giá trên cảnh chính.

Clip 5 s cùng nguồn thử: [gió 0](images/particles/smoke-calm.webm) và [gió 0,05 m/s](images/particles/smoke-wind.webm). Clip ghi trực tiếp canvas bằng MediaRecorder trên Edge headless sau 2 s khởi động.

Trên cảnh chung phương án C, ảnh [gió 0](images/particles/integrated-calm.png) và [gió 0,05 m/s theo +X](images/particles/integrated-wind.png) được chụp bằng Edge headless ở cửa sổ 1000×800 sau khi châm tâm. Lần chụp gió 0 ở 11,57 s mô phỏng có 981/1024 khói, 0 lượt bỏ vì đầy, báo 144,0 FPS và 2,70 ms CPU/khung; lần gió 0,05 ở 13,02 s có 1000/1024 khói, 0 lượt bỏ, báo 144,1 FPS và 2,11 ms CPU/khung. Đây là hai thời điểm quan sát, chưa phải FPS trung vị hay phép đo GPU trên máy trình diễn; nguồn lửa đang lan nên không dùng ảnh này để đo riêng độ lệch của một hạt.

Nghiệm thu cùng Uy và Hân: châm một điểm, xem khói bắt đầu ở đúng vùng có lửa và không che chân lửa; tắt nguồn khói tại ô đó, kiểm tra số hạt ngừng tăng do ô ấy rồi về 0 trong tối đa `5.5 s` mô phỏng khi không còn nguồn nào; bật gió từ 0 lên 0.05 m/s và kiểm tra lửa, khói cùng lệch theo hướng gió nhưng có thể bám gió khác mức. Đo `smoke.getStats()` ở lúc mới bén, vùng cháy rộng nhất và sau khi tắt lửa, rồi chỉnh rate/opacity theo ảnh và FPS thực tế.

## 4. UI, đổi tab, reset và hủy cảnh

Gió đổi bằng API công khai:

```js
wind.setSettings({ speed: 0.1, angleDeg: 90, gustStrength: 0.2 });
```

`speed` thuộc `[0,0.5]` m/s quy ước, `angleDeg` thuộc `[0,360)`, `gustStrength` thuộc `[0,1]`. Hướng là nơi gió thổi tới: `0°=+X`, `90°=+Z`, `180°=−X`, `270°=−Z`. Gió giật có thể đạt hai lần tốc độ nền; không gió vẫn có lực nâng khói do effect. Gió bản này không thay tốc độ cháy hoặc làm cong giấy.

UI pause sửa `runtimeSettings.paused`; đổi tốc độ sửa `runtimeSettings.timeScale` trong `[0.25,4]`. Khi thay trạng thái pause hoặc tab đổi visibility, đặt `previousTimestamp = null` và gọi `clock.clearBacklog()`. Khi quay lại từ BFCache cũng xóa mốc thời gian; không bù thời gian đã ẩn và không tự đổi lựa chọn pause của người dùng.

Nếu cần công tắc nguồn thử riêng, truyền `sources: []` cho effect tương ứng nhưng vẫn gọi `step()`: hạt cũ cần tiếp tục bay và tắt. Không bỏ cả `step()` hoặc xóa pool để thực hiện thao tác tắt nguồn.

Ví dụ reset ở ranh giới trước bước mô phỏng, sau khi TV4 đã loại các lệnh châm cũ chưa áp dụng:

```js
function resetRun(nextSeed = seed) {
  simulation.reset({ seed: nextSeed });
  clock.reset();
  smoke.reset({ seed: nextSeed });
  embers.reset({ seed: nextSeed });
  wind.reset({ seed: nextSeed });
  seed = nextSeed;
  previousTimestamp = null;

  const snapshot = simulation.getSnapshot();
  assertSnapshot(snapshot);
  if (Math.abs(snapshot.simTime) > 1e-6) throw new Error('Reset mô hình phải đưa simTime về 0');
  paperMaterial.sync(snapshot);
  mask.sync(snapshot);
  smoke.sync(0);
  embers.sync(0);
}
```

Reset dùng cùng seed cho mô hình và các hệ; mỗi effect tự tách luồng PRNG theo tên hệ. `wind.reset()` giữ settings gió. Controller giữ camera, chất lượng, timeScale, trạng thái pause và các lựa chọn UI; đồng thời reset thống kê/nguồn hoặc hiệu ứng bổ sung do controller quản lý. Không tạo lại effect mỗi lần reset.

Khi controller thật sự bị hủy, dừng RAF và gỡ listener/observer do controller đăng ký, rồi gọi:

```js
cancelAnimationFrame(rafId);
smoke.dispose();
embers.dispose();
```

Hai effect tự gỡ object và hủy geometry/material mà chúng sở hữu; gọi `dispose()` lặp được. Chúng không hủy scene, renderer, giấy, model hoặc tài nguyên TV2. Controller xử lý các tài nguyên còn lại theo quyền sở hữu của mình; `WindField` không có GPU/resource và không có `dispose()`. Không dùng lại effect đã dispose; tạo instance mới nếu mở lại cảnh.

## 5. TV2: dùng pool và gió cho lửa

Import pool từ module của TV2, ví dụ `src/effects/FireEffect.js` khi tệp đó được triển khai:

```js
import { ParticlePool } from '../particles/ParticlePool.js';

const pool = new ParticlePool(128);
const a = pool.arrays;
const id = pool.acquire();
if (id !== -1) {
  a.lifetime[id] = 0.8;
  a.size[id] = 0.006;
  a.alpha[id] = 1;
  // Gán x/y/z, vx/vy/vz từ nguồn lửa trước cập nhật/dựng hình.
}
pool.forEachAlive(slot => {
  // Cập nhật bằng dt của step; có thể pool.release(slot) ngay tại đây.
});
```

`arrays` có đúng 10 `Float32Array(capacity)`: `x,y,z,vx,vy,vz,age,lifetime,size,alpha`. Vị trí/kích thước dùng mét, vận tốc m/s, tuổi/thời gian sống dùng giây, alpha thuộc `[0,1]`. `size` là kích thước cơ sở toàn phần. `acquire()` xóa dữ liệu slot về 0, trả `-1` khi đầy; effect phải gán `lifetime > 0` trước cập nhật/render.

`release(id)` trả `true` khi thu hồi hạt sống, `false` nếu không thu hồi được. `aliveCount` và `capacity` cho biết số sống và sức chứa. `reset()` xóa dữ liệu và hạt sống nhưng giữ nguyên tham chiếu các mảng. ID được tái sử dụng, không phải mã hạt vĩnh viễn.

Sinh trước, cập nhật sau. Không gọi `acquire()` trong `forEachAlive()`; pool sẽ ném lỗi. Được thu hồi chính slot đang duyệt; các slot còn lại không bị bỏ sót hoặc duyệt hai lần. Nếu TV2 có trường phụ theo slot, tự khởi tạo lại khi acquire và xóa khi reset. Effect lửa tự quản lý bộ đếm số sinh bị bỏ khi đầy; pool không sở hữu thống kê emission hay tài nguyên GPU.

Lửa đọc `context.wind.sample({ x, y, z }, context.simTime)` để nhận `{x,y,z}` vận tốc gió, không sửa WindField hoặc gọi `reset()` mỗi frame. Dùng hệ số bám gió riêng của lửa, giữ cùng instance gió từ TV4. Không lấy thời gian từ `Date.now()` hoặc tạo RAF riêng. `ParticleEmitter` hiện là helper nội bộ TV3; TV2 chỉ dựa vào API pool/gió đã chốt, trao đổi trước nếu muốn dùng helper này.

## 6. TV1: dữ liệu đầu vào phải giữ đúng hợp đồng

TV1 quyết định `phase`, coverage và bốn intensity, xuất snapshot v2.0.0 đầy đủ cùng `surface`, seed và simTime. Khói dùng `smokeIntensity` để tính rate độc lập với fireIntensity; tàn dùng `emberIntensity`. Không nhân `frontIntensity` lần nữa.

```text
rate = maxRatePerM2 × areaM2 × coverage × intensity
```

`areaM2` là diện tích ô chưa nhân coverage; intensity là cường độ trên phần vật liệu còn lại. Coverage chỉ nhân một lần. `PaperSurface` đã thực hiện ánh xạ vị trí/diện tích đúng quy ước +X/+Z; effect không tự mô phỏng cháy lan hoặc quyết định mất giấy.

Nguồn chỉ đến từ ô còn vật liệu có intensity hoạt động. Ô `gone` có coverage, vật liệu, nhiệt và các intensity bằng 0. Khi smokeIntensity tại ô về 0, khói mới ngừng sinh; khói đã sinh vẫn bay và tan theo tuổi. Nguồn biến mất không xóa hạt đã sinh. TV1 không đưa hạt, mesh hoặc đối tượng Three.js vào snapshot.

## 7. Kiểm tra trước khi ghép

Từ gốc dự án trên PowerShell, khi dependency hiện có đã được cài:

```powershell
node --test tests/particle-pool.test.js tests/wind-field.test.js tests/smoke-effect.test.js tests/ember-effect.test.js
npm.cmd test
npm.cmd run build
```

Các test TV3 kiểm tra capacity/thu hồi, reset, hướng gió và seed, emission theo diện tích/coverage/intensity, độ mịn lưới/FPS, nguồn mất, không backlog, vòng đời khói/tàn, buffer và dispose. Test Node không biên dịch shader bằng WebGL và không chứng minh mô hình cháy thật đã ghép thành công. Build hiện đóng gói đường chạy chính; module chưa được import vào cảnh chính thì thành công của build chưa xác nhận phần tích hợp TV3.

TV4 cần nghiệm thu trên cảnh chung: thấy cả hai effect; không phát tại lỗ; ô âm ỉ còn smokeIntensity vẫn sinh khói; tắt nguồn còn hạt cũ; pause/timeScale/reset/đổi tab đúng; gió bốn hướng với speed 0 và 0.5, gust 0 và 1; không có lỗi shader. Cho cả hai hệ chạy để làm nóng tài nguyên, ghi baseline `renderer.info`, reset **10 lần**, dựng hình trở lại cùng điều kiện rồi so số geometry/texture/program. Số lượng ổn định chỉ chứng minh các bộ đếm đó không tăng trong phép thử, không phải số MB VRAM hoặc bằng chứng hết mọi rò bộ nhớ.

Giới hạn hiện tại: khói là billboard xấp xỉ, chưa có solver chất lưu hoặc sắp xếp từng hạt trong suốt; tàn dùng gia tốc quy ước, chưa có khối lượng/nhiệt độ vật lý, va chạm giấy, nảy hoặc tro đọng. `sync()` chưa nội suy. Báo cáo chương TV3 và PDF cuối vẫn chờ yêu cầu riêng; không coi tài liệu bàn giao này là báo cáo hoàn chỉnh.

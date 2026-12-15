# Bàn giao TV2 — Lửa, vật liệu giấy và ánh sáng

**Người thực hiện:** Uy (TV2)
**Nhánh hiện tại:** `feat/fire-visual-v2` (trên nền `feat/paper-controller`)
**Ngày cập nhật:** 14/12/2026
**Hợp đồng:** [data-contract.md](data-contract.md), v2.0.0

Tài liệu dành cho Hân (TV4) và các thành viên khi review, merge và tích hợp. Đây là hướng dẫn kỹ thuật, không thay thế báo cáo cuối kỳ.

## 1. Phạm vi và danh sách file

| File | Nội dung |
|---|---|
| `src/effects/FireEffect.js` | Phát hạt lửa từ nguồn cháy, cập nhật vòng đời, gió, buffer hiển thị; sở hữu FireFront |
| `src/effects/FireFront.js` | Dựng dải lửa dạng ribbon theo các cạnh ngoài của cụm ô đang cháy; bỏ cạnh chung giữa hai ô cháy liền kề |
| `src/effects/FireLight.js` | Một PointLight đại diện cho vùng cháy và than nóng |
| `src/shaders/fire.vert.glsl` | Vị trí và kích thước điểm lửa |
| `src/shaders/fire.frag.glsl` | Profile silhouette, noise theo thời gian mô phỏng, màu và alpha theo tuổi |
| `src/shaders/fire-front.vert.glsl` | Truyền UV, cường độ và tọa độ thế giới cho dải lửa |
| `src/shaders/fire-front.frag.glsl` | Dải chân lửa liên tục, các lưỡi lửa biến thiên theo sóng/noise và có entry point GLSL `main()` |
| `src/shaders/paper.frag.glsl` | Vân giấy, sém, than, tro, viền nóng, mask lỗ |
| `tests/fire-effect.test.js` | 16 test hệ hạt lửa, gồm kiểm tra anchor khi slot được thu hồi/tái sử dụng |
| `tests/fire-front.test.js` | 8 test hình học, nối cạnh, lọc ô và vòng đời FireFront |
| `tests/fire-light.test.js` | 12 test ánh sáng |
| `tests/helpers/glsl-loader.mjs` | Hỗ trợ import GLSL trong Node test |

Giữ nguyên `PaperMaterial.js` và `paper.vert.glsl` của bộ khung. Không đổi API chung, cấu hình build hay mã nguồn TV1/TV3/TV4. TV2 không tính nhiệt hoặc cháy lan.

## 2. Thành phần tiếp nhận và phụ thuộc

| Thành viên | Thành phần | Cách sử dụng |
|---|---|---|
| TV1 — Lan | CombustionModel, BurnGrid, tham số mô hình | Kiểm thử dữ liệu cháy thật; TV2 đọc snapshot, không gọi trực tiếp BurnGrid |
| TV1 — Lan (chủ trì theo contract) | SimulationClock | Điều phối bước thời gian cố định trong preview tích hợp; SceneController sử dụng clock chung |
| TV1 / cả nhóm | contracts, paperRules, fixture, validator | Quy tắc dữ liệu, presence, phase và kiểm thử chung |
| TV3 — Diệp | `src/particles/ParticlePool.js` | Import trực tiếp trong FireEffect; quản lý slot hạt |
| TV3 — Diệp | `src/environment/WindField.js` | Dịch vụ gió truyền qua StepContext; không tạo gió riêng |
| TV3 — Diệp | SmokeEffect, EmberEffect | Kiểm thử phối hợp; không phải import trực tiếp của FireEffect |
| TV4 — Hân | PaperSurface, createPaperMesh, PaperMask, bộ khung cảnh | Tọa độ, UV, nguồn phát, mask CPU và hình học giấy |

Three.js và Vite sử dụng phiên bản sẵn có trong repo. Không bổ sung dependency hoặc texture bên ngoài.

Source ZIP hiện tại được tạo trên nền nhánh tích hợp `feat/paper-controller` và có các thay đổi đang làm của TV2 trong working tree. FireEffect phụ thuộc trực tiếp vào ParticlePool của TV3 và WindField dùng chung; FireFront là module nội bộ do FireEffect sở hữu. Không sao chép hoặc tạo pool/gió thay thế. Khi bàn giao, TV4 cần review phần tích hợp chung và các thành viên cần xác nhận các thay đổi thuộc phạm vi của mình trước khi merge.

## 3. API tích hợp

### Khởi tạo

```js
import { FireEffect } from './effects/FireEffect.js';
import { FireLight } from './effects/FireLight.js';
import { PaperMaterial } from './effects/PaperMaterial.js';

// scene, seed, snapshot, surface, wind do SceneController quản lý.
const paperMaterial = new PaperMaterial(snapshot);
const fire = new FireEffect({ scene, seed, capacity: 512 });
const fireLight = new FireLight({ scene });
// Tạo mesh bằng createPaperMesh(snapshot.surface, paperMaterial.material).
```

FireEffect và FireLight tự gắn đối tượng hiển thị của mình vào scene. Không add lại. FireFront được FireEffect khởi tạo và quản lý nội bộ; không khởi tạo FireFront riêng khi tích hợp. Đường dẫn import ví dụ tương đối từ thư mục src; điều chỉnh theo vị trí SceneController.

### Bước mô phỏng và render

Ví dụ phần điều phối cần ghép vào vòng lặp chung, không phải một SceneController hoàn chỉnh:

```js
const frame = clock.advance(wallDt, runtimeSettings, (dt, nextTime) => {
  model.step(dt);
  snapshot = model.getSnapshot();
  const sources = surface.createSources(snapshot);
  const context = { simTime: nextTime, snapshot, sources, wind };
  fire.step(dt, context); // cập nhật FireEffect và FireFront nội bộ
  smoke.step(dt, context);
  embers.step(dt, context);
});

paperMaterial.sync(snapshot);
// Đồng bộ PaperMask và debug view từ cùng snapshot tại đây.
fire.sync(frame.alpha); // đồng bộ particle lửa và FireFront nội bộ
smoke.sync(frame.alpha);
embers.sync(frame.alpha);
fireLight.sync(snapshot, surface.createSources(snapshot));
// Render scene bằng renderer và camera của TV4.
```

Giữ một RAF, một clock, bước cố định 1/60 s. simTime của context phải khớp snapshot. Không nhân timeScale lần nữa. sync không sinh hạt hoặc tăng tuổi. Nguồn rỗng vẫn step để hạt cũ hết đời. Gió lấy từ cùng WindField; không tác động ngược tới mô hình cháy. Khi pause không tiến thời gian mô phỏng; ánh sáng nhấp nháy theo simTime, không theo wall time.

### Reset và giải phóng

Khi reset lượt chạy, reset model, clock và wind theo API của từng module; lấy snapshot mới và đồng bộ lại material/mask. Phần TV2:

```js
fire.reset({ seed }); // reset cả FireEffect và FireFront nội bộ
fireLight.reset();
paperMaterial.sync(snapshot); // snapshot mới sau reset model
```

Reset cả smoke và embers theo bàn giao TV3. Giữ cấu hình runtime theo contract. Khi đóng cảnh:

```js
fire.dispose(); // dispose cả FireEffect và FireFront nội bộ
fireLight.dispose();
paperMaterial.dispose();
```

TV4 chịu trách nhiệm dừng RAF và giải phóng mesh, renderer, các module khác. Đổi độ phân giải lưới cần tạo lại PaperMaterial. Không truy cập buffer hoặc pool nội bộ để điều phối.

## 4. Tham số và quy tắc hiệu ứng

### FireEffect

| Tham số | Mặc định |
|---|---:|
| capacity | 512 |
| maxRatePerM2 | 100000 |
| lifetimeMin / lifetimeMax (s) | 0.25 / 0.65 |
| initialSize (m) | 0.018 |
| riseSpeed (m/s) | 0.1 |
| lateralSpeed (m/s) | 0.015 |
| windResponse | 2.5 |
| normalOffset (m) | 0.001 |

Truyền tham số qua `parameters` khi khởi tạo nếu cần cân chỉnh có thống nhất. Mật độ phát = maxRatePerM2 × areaM2 × coverage × fireIntensity. Không nhân frontIntensity thêm lần nữa. Nguồn gone hoặc không có fireIntensity không sinh lửa. Phát theo ngân sách phần lẻ, không tích backlog khi đầy pool. Hạt cũ tiếp tục cập nhật khi nguồn tắt. Dùng seed để tái hiện kết quả. Shader lửa dùng additive blending, depthTest=true, depthWrite=false.

### Hình dạng particle và vị trí chân lửa

- Mỗi particle giữ `anchorPositions` theo slot của `ParticlePool`; `positions` và `drifts` là buffer GPU được pack theo thứ tự instance đang sống. Không dùng chung một mảng vừa làm anchor theo pool slot vừa làm buffer compact. Điều này tránh lệch chân lửa sau khi slot bị release và tái sử dụng.
- `FireEffect.step()` vẫn cập nhật vị trí mô phỏng của particle và gió. `FireEffect.sync()` chỉ lấy độ lệch đã giới hạn để uốn phần trên; chân mesh được đặt tại anchor gốc. `sync()` không tăng tuổi hoặc thay đổi số particle.
- `fire.vert.glsl` giữ ba mặt phẳng giao nhau; chiều rộng dùng hệ số 1.32–1.54 và chiều cao dùng hệ số 1.28–1.52 nhân với `aSize`. Độ uốn tăng theo chiều cao nên chân mesh giữ tại anchor, phần trên nhận độ lệch.
- `fire.frag.glsl` tạo profile gồm thân, bụng, vai và crown; noise broad/detail, độ bất đối xứng theo seed, màu nhiều lớp và alpha fade theo `vLife`. Flicker dùng `uTime` đồng bộ với simulation; pause không làm shader tự chạy theo wall-clock và reset đưa `uTime` về 0.
- `fire-front.frag.glsl` kết hợp dải nền liên tục với các lưỡi lửa tạo bởi ba sóng sin dọc tọa độ thế giới (hệ số 104, 166, 60) và broad/detail noise. Shader phải có `void main()` hợp lệ. Kiểm thử Node xác nhận entry point tồn tại, nhưng không thay thế kiểm tra biên dịch shader trên GPU.

### FireFront (được FireEffect sở hữu nội bộ)

FireFront không có vòng đời độc lập ở SceneController. `FireEffect.step(dt, context)` gọi `fireFront.update(context)`; `FireEffect.sync()` gọi `fireFront.sync()`; `FireEffect.reset()` và `FireEffect.dispose()` cũng quản lý reset/dispose của FireFront. Không gọi thêm các hàm này từ SceneController để tránh cập nhật hoặc giải phóng hai lần.

- Chỉ nhận ô present có `fireIntensity > 0` từ `context.sources` và snapshot tương ứng. Ô `gone`, ô không có lửa và nguồn chỉ có glow/khói không tạo ribbon.
- Tạo ribbon đứng tại cạnh ngoài của cụm ô đang cháy; cạnh chung giữa hai ô đang cháy liền kề được bỏ qua.
- Mỗi cạnh dùng 2 tam giác (6 đỉnh). `getStats()` trả `activeEdges` và `vertices` để kiểm tra.
- Mặc định `heightOffset=0.002 m`, `maxHeight=0.04 m`. Shader tạo biến thiên chiều cao/độ sáng; đây là hiệu ứng hình học bề mặt, không phải mô phỏng thể tích hoặc chất lưu.
- Khi sources rỗng, FireFront đặt draw range về 0; các particle cũ của FireEffect vẫn tiếp tục hết lifetime theo quy tắc riêng.

### FireLight

| Tham số | Mặc định |
|---|---:|
| maxIntensity | 3 |
| intensityScale | 120 |
| distance (m) | 0.45 |
| decay | 2 |
| heightOffset (m) | 0.045 |
| flickerStrength | 0.08 |

Một PointLight, không bật shadow. Trọng số theo diện tích × coverage × (fireIntensity + 0.35 × glowIntensity). Vị trí theo trung tâm có trọng số; độ sáng giới hạn bởi maxIntensity, nhấp nháy theo simTime, tắt khi không còn nguồn phù hợp. PaperMaterial là ShaderMaterial tự tô màu, không tự nhận ánh sáng Three.js như MeshStandardMaterial; PointLight chủ yếu chiếu sáng môi trường có material nhận sáng.

## 5. Vật liệu giấy và mask

| Texture | R | G | B | A |
|---|---|---|---|---|
| stateMap | heat | char | ash | fuel |
| maskMap | coverage | frontIntensity | glowIntensity | phaseIndex |

Hai texture byte RGBA theo lưới, nearest, không flipY/mipmap. Phase lưu byte 0–6; trường chuẩn hóa dùng round(value × 255). Shader nội suy màu vật liệu giữa ô còn hiện diện để giảm ranh giới ô; không nội suy coverage để thay đổi silhouette. Lỗ discard theo quy tắc presence chung: round(coverage × 255) > 2 mới còn vật liệu. Debug mode off/heat/fuel/char/coverage/front/phase giữ dữ liệu gốc và không tô lỗ. Dùng `paperMaterial.setDebugMode(mode)` nếu UI cần.

Vân giấy, màu sém, than, tro và viền nóng được tạo bằng shader procedural; không cần asset bổ sung. UV, mask CPU và picking giữ nguyên contract. Không thay silhouette nếu chưa phối hợp TV4.

## 6. Kết quả kiểm thử và tái hiện

Trên nhánh tích hợp local có TV1 + TV2 + TV3:

- `npm test`: lần chạy trực tiếp trên source ZIP hiện tại có **122 test: 121 pass, 1 fail, 0 skipped**. Test lỗi là `tests/quality-presets.test.js`, do expected Fire capacity `[48, 96, 144]` và fire rate `[6000, 10000, 16000]` không khớp `src/config/qualityPresets.js` hiện tại (`[128, 384, 512]` và `[40000, 100000, 100000]`). Cần đồng bộ test với preset đã thống nhất trước khi ghi nhận toàn bộ suite Pass. Các suite TV2 gồm 16 test FireEffect, 8 FireFront, 12 FireLight và 3 integration test.
- `npm run build`: lần chạy trong môi trường Linux rà soát dừng với `vite: Permission denied`, vì vậy chưa có kết quả build hợp lệ. Trên máy Windows, chạy `npm ci`, `npm test` sau khi sửa test preset, rồi `npm run build` để xác nhận Single-file. Không đưa `node_modules/` hoặc `dist/` vào PR.
- TV2 đã chọn visual hiện tại làm baseline sau khi đối chiếu các video render đã cung cấp trong quá trình tinh chỉnh. Video/ảnh nghiệm thu cần được chép vào `docs/images/fire/` trước PR. Test Node xác nhận logic và buffer, không xác nhận chất lượng render GPU.
- FPS ghi nhận 90 tại các thời điểm đo trên máy cá nhân. Tại simTime 9.78 s: lửa 186/512, khói 910/1024, tàn 4/64, tổng 1100/1600; dropped births ghi nhận 0. Đây là ảnh chụp thời điểm, không phải FPS trung bình hoặc tải cực đại.
- Preset khói/tàn giữ theo `tv3-handoff.md` và `particle-budgets.md` của Diệp, không sửa module TV3.

Preview tạm đã xóa trước khi cherry-pick. Để tái hiện hình ảnh trên cảnh chính, TV4 ghép module theo mục 3, chạy `npm ci` (nếu chưa cài), `npm test`, `npm run dev`, châm lửa và kiểm tra các trường hợp trên; sau đó `npm run build`. Không kỳ vọng trang main hiện tại tự hiển thị đủ hiệu ứng trước khi ghép SceneController. Ảnh/video kiểm thử cần đính kèm PR hoặc bổ sung theo quy trình nhóm.

## 7. Trạng thái và lưu ý khi review

- Các commit TV2 trước đây: `749b166`, `39eaf95`, `c107470`, `9399705`.
- Source ZIP hiện ở nhánh `feat/fire-visual-v2`, trên nền tích hợp `feat/paper-controller`; working tree trong ZIP có các thay đổi chưa commit. Không push trực tiếp lên `feat/paper-controller`; tạo/đẩy nhánh feature riêng và mở PR theo hướng dẫn của Hân.
- TV4 review và merge theo thứ tự phụ thuộc, không merge nhánh thử local vào main.
- Cần kiểm thử lại cảnh chính sau khi ghép và trên máy trình diễn chính thức. Khói có thể che một phần lửa, tàn có lúc ít; giữ preset hiện tại theo quyết định kiểm thử, không tự sửa phần TV3.
- Trước PR, cập nhật `tests/quality-presets.test.js` để expected khớp preset hiện hành sau khi nhóm xác nhận giữ cấu hình 22h02; chạy lại toàn bộ test. Đồng thời chạy `npm ci` và `npm run build` trên Windows để xác nhận Single-file.
- Báo cáo chuyên môn TV2 nằm tại `docs/report/03-fire-and-materials.md`. Thư mục `docs/images/fire/` đã được tạo; cần chép ảnh/video render cuối từ máy Windows vào đây trước PR để làm bằng chứng hình ảnh. Chất lượng render được đánh giá bằng video/ảnh trên GPU, không chỉ bằng test Node.

Tham chiếu: `docs/data-contract.md`, `docs/team-workflow.md`, `docs/tv3-handoff.md`, `docs/particle-budgets.md` (hai tài liệu TV3 có trên nhánh TV3 trước khi merge).

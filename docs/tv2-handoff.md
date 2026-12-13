# Bàn giao TV2 — Lửa, vật liệu giấy và ánh sáng

**Người thực hiện:** Uy (TV2)  
**Nhánh:** `feat/paper-fire`  
**Ngày:** 13/12/2026  
**Hợp đồng:** [data-contract.md](data-contract.md), v2.0.0

Tài liệu dành cho Hân (TV4) và các thành viên khi review, merge và tích hợp. Đây là hướng dẫn kỹ thuật, không thay thế báo cáo cuối kỳ.

## 1. Phạm vi và danh sách file

| File | Nội dung |
|---|---|
| `src/effects/FireEffect.js` | Phát hạt lửa từ nguồn cháy, cập nhật vòng đời, gió, buffer hiển thị |
| `src/effects/FireLight.js` | Một PointLight đại diện cho vùng cháy và than nóng |
| `src/shaders/fire.vert.glsl` | Vị trí và kích thước điểm lửa |
| `src/shaders/fire.frag.glsl` | Hình dạng, màu, độ sáng và độ trong suốt của lửa |
| `src/shaders/paper.frag.glsl` | Vân giấy, sém, than, tro, viền nóng, mask lỗ |
| `tests/fire-effect.test.js` | 15 test hệ hạt lửa |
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

Đã ghép thử TV1 (`e4313f6`) và TV3 (`65aeb69`) vào nhánh local `test/fire-particle-integration`. Nhánh chính thức chỉ chứa thay đổi TV2. ParticlePool của TV3 là phụ thuộc trực tiếp cần có khi chạy test FireEffect. Không sao chép hoặc tạo pool thay thế. TV4 cần review và ghép các phụ thuộc trước khi nghiệm thu toàn bộ.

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

FireEffect và FireLight tự gắn đối tượng hiển thị của mình vào scene. Không add lại. Đường dẫn import ví dụ tương đối từ thư mục src; điều chỉnh theo vị trí SceneController.

### Bước mô phỏng và render

Ví dụ phần điều phối cần ghép vào vòng lặp chung, không phải một SceneController hoàn chỉnh:

```js
const frame = clock.advance(wallDt, runtimeSettings, (dt, nextTime) => {
  model.step(dt);
  snapshot = model.getSnapshot();
  const sources = surface.createSources(snapshot);
  const context = { simTime: nextTime, snapshot, sources, wind };
  fire.step(dt, context);
  smoke.step(dt, context);
  embers.step(dt, context);
});

paperMaterial.sync(snapshot);
// Đồng bộ PaperMask và debug view từ cùng snapshot tại đây.
fire.sync(frame.alpha);
smoke.sync(frame.alpha);
embers.sync(frame.alpha);
fireLight.sync(snapshot, surface.createSources(snapshot));
// Render scene bằng renderer và camera của TV4.
```

Giữ một RAF, một clock, bước cố định 1/60 s. simTime của context phải khớp snapshot. Không nhân timeScale lần nữa. sync không sinh hạt hoặc tăng tuổi. Nguồn rỗng vẫn step để hạt cũ hết đời. Gió lấy từ cùng WindField; không tác động ngược tới mô hình cháy. Khi pause không tiến thời gian mô phỏng; ánh sáng nhấp nháy theo simTime, không theo wall time.

### Reset và giải phóng

Khi reset lượt chạy, reset model, clock và wind theo API của từng module; lấy snapshot mới và đồng bộ lại material/mask. Phần TV2:

```js
fire.reset({ seed });
fireLight.reset();
paperMaterial.sync(snapshot); // snapshot mới sau reset model
```

Reset cả smoke và embers theo bàn giao TV3. Giữ cấu hình runtime theo contract. Khi đóng cảnh:

```js
fire.dispose();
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

- `npm test`: 103/103 pass, gồm 15 FireEffect và 12 FireLight; 0 fail.
- `npm run build`: Single-file OK, 565447 bytes, 17 modules. Build này kiểm tra đường chạy hiện có của bộ khung, chưa chứng minh cảnh chính đã ghép toàn bộ effect.
- Preview tích hợp tạm: châm giấy, quan sát cháy lan, sém/than/tro, lỗ, lửa/khói/tàn/ánh sáng; kiểm tra gió, pause, reset, vòng đời và console. Người thực hiện xác nhận checklist phối hợp đạt.
- FPS ghi nhận 90 tại các thời điểm đo trên máy cá nhân. Tại simTime 9.78 s: lửa 186/512, khói 910/1024, tàn 4/64, tổng 1100/1600; dropped births ghi nhận 0. Đây là ảnh chụp thời điểm, không phải FPS trung bình hoặc tải cực đại.
- Preset khói/tàn giữ theo `tv3-handoff.md` và `particle-budgets.md` của Diệp, không sửa module TV3.

Preview tạm đã xóa trước khi cherry-pick. Để tái hiện hình ảnh trên cảnh chính, TV4 ghép module theo mục 3, chạy `npm ci` (nếu chưa cài), `npm test`, `npm run dev`, châm lửa và kiểm tra các trường hợp trên; sau đó `npm run build`. Không kỳ vọng trang main hiện tại tự hiển thị đủ hiệu ứng trước khi ghép SceneController. Ảnh/video kiểm thử cần đính kèm PR hoặc bổ sung theo quy trình nhóm.

## 7. Trạng thái và lưu ý khi review

- Commit TV2: `749b166`, `39eaf95`, `c107470`, `9399705`.
- Nhánh feat/paper-fire đã cherry-pick riêng các commit TV2; chưa chứa commit của TV1/TV3. Test đầy đủ trên nhánh độc lập chưa được xác nhận; cần ParticlePool của TV3.
- TV4 review và merge theo thứ tự phụ thuộc, không merge nhánh thử local vào main.
- Cần kiểm thử lại cảnh chính sau khi ghép và trên máy trình diễn chính thức. Khói có thể che một phần lửa, tàn có lúc ít; giữ preset hiện tại theo quyết định kiểm thử, không tự sửa phần TV3.
- Báo cáo `docs/report/03-fire-and-materials.md` và thư mục ảnh `docs/images/fire/` sẽ bổ sung riêng; chưa tính là đã bàn giao báo cáo cuối kỳ.

Tham chiếu: `docs/data-contract.md`, `docs/team-workflow.md`, `docs/tv3-handoff.md`, `docs/particle-budgets.md` (hai tài liệu TV3 có trên nhánh TV3 trước khi merge).

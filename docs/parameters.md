# Thông số tích hợp P1 và P2

| Mức | DPR tối đa | Lửa | Rate lửa | Khói | Rate khói | Tàn |
|---|---:|---:|---:|---:|---:|---:|
| Thấp | 1 | 128 | 40000 | 512 | 8000 | 32 |
| Cân bằng (mặc định) | 1,5 | 832 | 100000 | 1280 | 16000 | 64 |
| Cao | 2 | 896 | 100000 | 2048 | 24000 | 128 |

Nguồn lấy từ `src/config/qualityPresets.js`. Tro dùng tối đa 1800 mảnh. Gió ban đầu bằng 0. Shader khói nhân độ đậm khi vẽ với 1,12 cho khói thường hoặc 1,50 cho khói âm ỉ. Lửa đổi biên độ theo cụm và độ cao. Mô hình nhiệt, số hạt phát, thời gian sống và đồng hồ vẫn theo quy tắc cũ.

## Bảng tham số mô hình cháy & Kết quả đo kiểm chứng — TV1 (Lan)

Tài liệu tổng hợp toàn bộ tham số của [combustionParameters.js](../src/config/combustionParameters.js) và số liệu đo thực tế bằng Node.js (v24) trên nhánh **`feat/combustion-final`** đối chiếu từ mốc commit **`3d5d6d1`** (`origin/feat/paper-controller`, Phương án C 3D), theo [Hợp đồng dữ liệu v2.0.0](data-contract.md).

---

## 1. Cấu hình đo chuẩn cảnh chính & Ghi chú tham số

- **Mốc mã nguồn dùng để đo:** commit `3d5d6d1` trên `origin/feat/paper-controller` (`CONTRACT_VERSION = '2.0.0'`, giữ tương thích ngược fixture v2 và mở rộng tùy chọn `fineMask` + `StepContext.surface`).
- **Cấu hình cảnh thật (`src/main.js`):**
  - `seed = 2026`, `fixedDt = 1/60 s`, `timeScale = 1×`, chất lượng `balanced` (`fire = 384`, `smoke = 1024`, `embers = 64`).
  - Lưới nhiệt `64 × 48` trên mặt giấy `CurvedPaper` (`length = 0.297 m`, `width = 0.21 m`, `height = 0.035 m`, $\Delta x \approx 4.64\text{ mm}, \Delta z = 4.375\text{ mm}$).
  - Mặt nạ mịn: truyền `parameters: { maskSubdivision: 8 }` → **`512 × 384`** (`64` điểm mịn/ô). Mặc định của constructor `CombustionModel` vẫn giữ `maskSubdivision: 4` (`256 × 192`) cho các unit test nhẹ; khi đo hoặc kiểm thử cấu hình cảnh thật cần truyền rõ `{ maskSubdivision: 8 }`.
  - Nguồn châm mặc định (`DEFAULT_IGNITION`): `radius = 0.012 m`, `power = 1`, `duration = 0.75 s`. Gió và độ giật bằng `0` trừ lần chạy thứ hai của Ca C (`speed = 0.24 m/s`, `angleDeg = 99°`, `gustStrength = 0.25`).
- **Giải thích thay đổi tham số đợt cuối:** Toàn bộ hằng số vật lý trong `DEFAULT_COMBUSTION_PARAMETERS` từ mốc `3d5d6d1` **được giữ nguyên 100%** (không đổi tốc độ cháy, ngưỡng nhiệt hay hệ số hiệu ứng) vì cả 4 ca A–D trên mặt nạ `512 × 384` đều đạt chuẩn chuyển pha, giữ than nóng âm ỉ sau khi tắt lửa và ổn định hiệu năng (`~0.68–1.28 ms/bước`).

---

## 2. Bảng tham số mô hình cháy (`DEFAULT_COMBUSTION_PARAMETERS`)

| Nhóm | Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|---|
| Nguồn ngoài | `ignitionHeatRate` / `maxExternalHeatRate` | `1.6` / `2.4` | `> 0` | nhiệt/s | Tốc độ nung tâm và trần tổng nhiều nguồn |
| Nguồn ngoài | `maxActiveSources` | `32` | nguyên `> 0` | nguồn | Số nguồn châm đồng thời tối đa (FIFO) |
| Nhiễu & Mask | `noiseBaseFrequency` / `noiseOctaves` | `6` / `3` | `> 0` / nguyên `> 0` | — | Tần số và số tầng fBM 2D theo UV & `seed` |
| Nhiễu & Mask | `conductivity` / `burnRate` / `fragilityJitter` | `0.20` / `0.18` / `0.25` | `[0, 1)` | tỷ lệ | Độ biến thiên thớ giấy |
| Nhiễu & Mask | `maskSubdivision` | `4` *(cảnh chính: `8`)* | nguyên `[1, 8]` | hệ số | Độ mịn `FinePaperMask` (`256×192` mặc định; `512×384` ở cảnh chính) |
| Truyền nhiệt | `thermalDiffusivity` | `9e-5` | `>= 0` | m²/s | Hệ số khuếch tán 8 ô đẳng hướng (chặn cầu chéo lỗ) |
| Thất thoát | `ambientCoolingRate` / `edgeCoolingBoost` | `0.13` / `0.06` | `>= 0` | 1/s | Làm nguội đều và làm nguội thêm ở cạnh hở |
| Ổn định | `cflLimit` / `maxInternalSubsteps` | `0.45` / `16` | `(0,0.5]` / nguyên `>0` | — | Tự chia bước con CFL khi tăng độ mịn lưới |
| Nhiệt phân | `heatingThreshold` / `pyrolysisThreshold` | `0.05` / `0.24` | `[0, 1]` | nhiệt | Dưới `0.24` không nhiệt phân và không phát khói |
| Nhiệt phân | `pyrolysisMaxRate` / `pyrolysisEndotherm` | `0.72` / `0.12` | `> 0` / `>= 0` | 1/s / nhiệt | Tốc độ phân hủy `fuel` cực đại và nhiệt thu vào |
| Cháy khí | `ignitionThreshold` / `flameExtinctionThreshold` | `0.40` / `0.34` | `[0, 1]` | nhiệt | Hysteresis bén lửa (cần mồi/lửa kề) và duy trì lửa |
| Cháy khí | `flameIgnitionGasRate` / `flameExtinctionGasRate` | `0.03` / `0.008` | `>= 0` | khí/s | Ngưỡng tốc độ sinh khí bén và duy trì ngọn lửa |
| Cháy khí | `gasHeatRelease` (`Qgas`) | `9.62` | `>= 0` | nhiệt/khí | Nhiệt phản hồi trên mỗi đơn vị `dBurnGas` |
| Âm ỉ | `smolderThreshold` / `smolderExtinctionThreshold` | `0.22` / `0.16` | `[0, 1]` | nhiệt | Hysteresis bật / tắt oxy hóa than |
| Âm ỉ | `charSmolderRate` / `smolderHeatRelease` (`Qchar`) | `0.22` / `1.25` | `>= 0` | 1/s / nhiệt | Tốc độ oxy hóa `char` và nhiệt tỏa ra |
| Vật liệu | `charYield` / `directAshYield` / `ashYield` | `0.50` / `0.05` / `0.60` | `[0, 1]` | tỷ lệ | `gasYield = 1 - 0.50 - 0.05 = 0.45 > 0` |
| Mất giấy | `coverageDecayFuelCeiling` / `collapseHeatThreshold` | `0.15` / `0.56` | `[0, 1]` | — | Dừng rã khi nguội dưới `0.56` để giữ màng than/tro |
| Mất giấy | `baseCoverageDecayRate` / `holeNeighborDecayBoost` | `0.30` / `1.20` | `>= 0` | 1/s / — | Tốc độ rã cơ sở và gia tốc tại mép lỗ `gone` |
| Hiệu ứng | `frontFuelWeight` / `frontGradientWeight` | `0.65` / `0.35` | `>= 0` | trọng số | Cân bằng cường độ phản ứng và tương phản 8 lân cận |
| Hiệu ứng | `fire` / `smoke` / `glow` / `emberIntensityScale` | `1` / `1` / `1` / `0.06` | `>= 0` | hệ số | Khớp `PaperMaterial` (TV2) & `Smoke`/`Ember` (TV3) |
| Hiệu ứng | `intensityDeadband` | `0.004` | `[0, 0.1]` | — | Ép dư lượng cực nhỏ (`< ~1/255`) về đúng `0` |

---

## 3. Kết quả đo 4 ca kiểm tra chung A–D (`64 × 48`, `maskSubdivision = 8` → `512 × 384`, `seed = 2026`, `dt = 1/60 s`)

| Ca kiểm tra | Thao tác | Bén lửa | Mất ô đầu (`gone`) | Hết nguồn lửa (`fire = 0`) | `hasPendingActivity() === false` | Hạt cuối tan (`alive = 0`) | Ô `gone` / `spent` cuối | CPU `model.step` (riêng `FineMask`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **A · Yếu** | `(0.5, 0.5)`, `power=0.1, duration=0.1 s` | — | — | — | **`0.10 s`** | **`0.00 s`** *(0 hạt)* | `0` / `0` *(3,072 `unburned`)* | `0.68 ms` (`0.02 ms`) |
| **B · Tâm** | `(0.5, 0.5)` mặc định, gió `0` | `0.47 s` | `4.12 s` | `13.88 s` | **`16.87 s`** | **`21.22 s`** | `3,072` / `0` | `1.28 ms` (`0.37 ms`) |
| **C · Gần mép (lặng gió)** | `(0.259, 0.832)` mặc định, gió `0` | `0.47 s` | — | `3.13 s` | **`7.78 s`** | **`9.50 s`** | `0` / `0` *(26 `cooling` còn fuel/char)* | `0.68 ms` (`0.015 ms`) |
| **C · Gần mép (có gió)** | `(0.259, 0.832)`, `0.24 m/s, 99°, gust 0.25` | `0.47 s` | — | `3.13 s` | **`7.78 s`** | **`9.50 s`** | `0` / `0` *(26 `cooling` còn fuel/char)* | `0.70 ms` (`0.015 ms`) |
| **D · Hai điểm** | `(0.3, 0.5)` & `(0.7, 0.5)` cùng bước | `0.45 s` | `3.72 s` | `11.58 s` | **`13.87 s`** | **`17.95 s`** | `3,072` / `0` | `1.26 ms` (`0.40 ms`) |

*Ghi chú kỹ thuật về trạng thái cuối và hệ hạt:*
- **Tổng thời gian cả bước tích hợp (`model.step` + `CurvedPaper.createSources` + `Fire/Smoke/Ember.step` ở preset `balanced`):** `0.96–1.01 ms/bước` ở Ca C và `2.13–2.23 ms/bước` ở Ca B & D (dư ngân sách `16.67 ms` của 60 FPS).
- **Vì sao Ca C kết thúc với `26` ô `cooling` và `0` ô `spent`:** Theo hợp đồng, `spent` chỉ dành cho tro trơ đã cạn sạch chất cháy (`fuel <= 1e-4 && char <= 1e-4`, bị từ chối `reason: 'no-fuel'`). Ở Ca C, 26 ô vùng cháy cục bộ tự tắt do thất thoát nhiệt khi vẫn còn nhiên liệu/than (ví dụ ô `2512` còn `fuel = 0.013, char = 0.365`), nên giữ `phase = 'cooling'` với mọi intensity bằng `0` để cho phép **châm lại (`accepted: true`)**.
- **Diễn biến toàn tờ giấy Ca B tại các mốc kiểm tra `1 s, 4 s, 8 s` và khi tàn:**
  - `t = 1.00 s`: `12 flaming, 60 heating, 0 smoldering, 0 gone`, `24` nguồn, hạt sống `6 fire / 0 smoke / 0 ember`.
  - `t = 4.00 s`: `214 flaming, 78 smoldering, 189 heating, 0 gone`, `15` ô đang rã lỗ mịn một phần (`0 < presentCounts < 64`), `336` nguồn, hạt sống `169 fire / 50 smoke / 3 ember`.
  - `t = 8.00 s`: `683 flaming, 586 smoldering, 72 cooling, 373 gone`, `209` ô đang rã lỗ mịn một phần, `1,418` nguồn, hạt sống `371 fire / 515 smoke / 14 ember`.
  - `t = 16.87 s` (`hasPendingActivity() === false`): toàn bộ `3,072` ô đã `gone`, `fire.alive = 0, embers.alive = 0`, còn `263` hạt khói bay tiếp và tan sạch về `0` lúc **`21.22 s`**.
- **Kiểm tra giao thoa & `droppedBirths` ở Ca D:** Hai vành lửa gặp nhau tại tâm `(0.5, 0.5)` (ô `1568` bén lửa lúc `5.08 s`, chuyển `smoldering` lúc `6.57 s`, hóa `gone` lúc `8.30 s`); `max(fuel + char + ash) = 1.000000 <= 1 + 1e-6` (không nhân đôi tiêu hao). Ở đỉnh cháy kép (`~8–10 s`, tới `2,148` nguồn), pool `balanced` ghi nhận `fire.droppedBirths = 3,036`, `smoke.droppedBirths = 179`, `embers.droppedBirths = 0` và bỏ hạt vượt trần đúng thiết kế (không xả bù backlog).

---

## 4. Mốc bàn giao đối chiếu liên thành viên (Hân, Uy, Diệp)

### 4.1 Phân biệt hết phản ứng (`hasPendingActivity() === false`) với lúc hạt cuối tan — gửi Hân (TV4)
- **Ví dụ chuẩn tại Ca C (`(0.259, 0.832)`):**
  1. `t = 3.13 s` (bước `188`): tắt hết ngọn lửa trên mặt giấy (`fireIntensity === 0` ở mọi ô); hạt lửa cuối trên không tắt lúc `3.37 s`.
  2. `t = 6.47 s` (bước `388`): nguồn khói/than hồng cuối cùng trên mặt giấy giảm dưới `intensityDeadband (0.004)` → `createSources(snapshot).length === 0`.
  3. **`t = 7.78 s` (bước `467`)**: ô ấm cuối cùng nguội dưới `heatingThreshold (0.05)` → **`model.hasPendingActivity()` chuyển sang `false`**. Tại thời điểm này mô hình cháy đã đứng yên hoàn toàn, nhưng `SmokeEffect` **vẫn còn `2` hạt khói sống** đang bay lên.
  4. **`t = 9.50 s` (bước `570`)**: hạt khói cuối cùng hết tuổi thọ (`4.5–5.5 s`) → **`smoke.getStats().alive === 0`**. Do đó nếu `SceneController` muốn tối ưu ngủ vòng mô phỏng thì chỉ được dừng cập nhật hệ hạt khi **cả** `!model.hasPendingActivity()` **lẫn** `alive === 0` ở cả 3 hệ hạt.
  - Khi bật gió `0.24 m/s, 99°, gust 0.25`: các mốc thời gian trên giữ nguyên, còn vận tốc ngang trung bình của khói chuyển sang `(vx ≈ -0.033, vz ≈ +0.212) m/s` (trôi chủ yếu về `+Z`, hơi lệch `-X` đúng với `cos 99° ≈ -0.156, sin 99° ≈ +0.988`).

### 4.2 Mốc chuyển pha `flaming → smoldering` & diễn biến ô đặc trưng — gửi Uy (TV2) và Diệp (TV3)
- **Ca B — Ô tâm `1568` (`u = 0.5078, v = 0.5104`):**
  - `unburned → heating`: `t = 0.05 s` (bước `3`)
  - `heating → flaming`: `t = 0.47 s` (`0.4667 s`, bước `28`, `heat = 0.409, fire = 0.308, smoke = 0.233, glow = 0.251`)
  - **`flaming → smoldering`**: **`t = 2.15 s`** (bước `129`; toàn tờ có ô âm ỉ đầu tiên lúc `2.13 s` ở bước `128`). Ngay tại bước `129`, ô `1568` có `fuel = 0, char = 0.496, heat = 1.000, coverage = 0.975 (64/64)`, **`fireIntensity = 0`** trong khi **`glowIntensity = 0.868, smokeIntensity = 0.627, emberIntensity = 0.036`** (lửa tắt hẳn nhưng than vẫn đỏ rực và bốc khói âm ỉ).
  - `smoldering → gone`: `t = 4.27 s` (`4.2667 s`, bước `256`, khi điểm mịn cuối cùng trong `64` điểm bị xóa).

| `t` (s) | `phase` | `heat` | `fuel` | `char` | `ash` | `coverage` | `fineMask` | `front` | `fire` | `smoke` | `glow` | `ember` |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.25` | `heating` | `0.267` | `0.998` | `0.001` | `0.000` | `1.000` | `64/64` | `0.000` | `0.000` | `0.024` | `0.000` | `0.000` |
| `0.50` | `flaming` | `0.444` | `0.956` | `0.022` | `0.002` | `1.000` | `64/64` | `0.291` | `0.405` | `0.266` | `0.289` | `0.000` |
| `1.00` | `flaming` | `0.777` | `0.735` | `0.133` | `0.013` | `1.000` | `64/64` | `0.802` | `1.000` | `0.510` | `0.709` | `0.032` |
| `2.00` | `flaming` | `1.000` | `0.085` | `0.457` | `0.046` | `0.996` | `64/64` | `0.812` | `1.000` | `0.510` | `0.878` | `0.049` |
| `2.50` | `smoldering` | `1.000` | `0.000` | `0.421` | `0.097` | `0.912` | `64/64` | `0.709` | `0.000` | `0.585` | `0.811` | `0.032` |
| `3.50` | `smoldering` | `1.000` | `0.000` | `0.206` | `0.226` | `0.707` | `64/64` | `0.641` | `0.000` | `0.552` | `0.766` | `0.029` |
| `4.00` | `smoldering` | `1.000` | `0.000` | `0.098` | `0.291` | `0.591` | `10/64` | `0.641` | `0.000` | `0.552` | `0.766` | `0.029` |
| `4.50` | `gone` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` | `0/64` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |

- **Ca C — Ô gần mép `2512` (`u = 0.2578, v = 0.8229`, châm tại `(0.259, 0.832)`):**
  - `unburned → heating`: `t = 0.05 s` (bước `3`)
  - `heating → flaming`: `t = 0.47 s` (`0.4667 s`, bước `28`)
  - **`flaming → smoldering`**: **`t = 3.12 s`** (`3.1167 s`, bước `187`, khi `heat` hạ xuống `0.3397 < flameExtinctionThreshold = 0.34`; ô vành ngoài bắt đầu âm ỉ sớm hơn từ `1.33 s`, và toàn tờ tắt sạch lửa ở bước kế tiếp `3.13 s`). Ngay lúc tắt lửa ở bước `187`, ô `2512` còn `fuel = 0.052, char = 0.472`, **`fireIntensity = 0`** nhưng vẫn phát **`smokeIntensity = 0.329, glowIntensity = 0.310, emberIntensity = 0.004`**.
  - `smoldering → cooling`: `t = 4.60 s` (bước `276`, khi `heat = 0.1595 < smolderExtinctionThreshold = 0.16`, còn khói/ánh than yếu rồi tắt dần về `0` trước `6.47 s`).

| `t` (s) | `phase` | `heat` | `fuel` | `char` | `ash` | `coverage` | `fineMask` | `front` | `fire` | `smoke` | `glow` | `ember` |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.25` | `heating` | `0.271` | `0.998` | `0.001` | `0.000` | `1.000` | `64/64` | `0.000` | `0.000` | `0.026` | `0.000` | `0.000` |
| `0.50` | `flaming` | `0.439` | `0.956` | `0.022` | `0.002` | `1.000` | `64/64` | `0.263` | `0.392` | `0.262` | `0.277` | `0.000` |
| `1.00` | `flaming` | `0.660` | `0.756` | `0.122` | `0.012` | `1.000` | `64/64` | `0.654` | `0.876` | `0.455` | `0.556` | `0.016` |
| `2.00` | `flaming` | `0.568` | `0.371` | `0.315` | `0.031` | `1.000` | `64/64` | `0.570` | `0.732` | `0.394` | `0.461` | `0.008` |
| `3.00` | `flaming` | `0.387` | `0.072` | `0.464` | `0.046` | `1.000` | `64/64` | `0.294` | `0.244` | `0.214` | `0.265` | `0.000` |
| `3.50` | `smoldering` | `0.263` | `0.017` | `0.453` | `0.073` | `1.000` | `64/64` | `0.400` | `0.000` | `0.296` | `0.262` | `0.000` |
| `4.00` | `smoldering` | `0.205` | `0.013` | `0.411` | `0.099` | `1.000` | `64/64` | `0.367` | `0.000` | `0.270` | `0.227` | `0.000` |
| `5.00` | `cooling` | `0.122` | `0.013` | `0.365` | `0.126` | `1.000` | `64/64` | `0.000` | `0.000` | `0.014` | `0.009` | `0.000` |
| `6.00` | `cooling` | `0.081` | `0.013` | `0.365` | `0.126` | `1.000` | `64/64` | `0.000` | `0.000` | `0.006` | `0.000` | `0.000` |
| `8.00` | `cooling` | `0.045` | `0.013` | `0.365` | `0.126` | `1.000` | `64/64` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |

---

## 5. Đối chiếu độ phân giải lưới nhiệt & `maskSubdivision` (Ca B, `10 s`)

| Lưới nhiệt | Lưới `FineMask` | Thời điểm bén | Lỗ đầu tiên | Bán kính @ 10 s | Ô hoạt động @ 10 s | CPU `model.step` | Riêng `FineMask` | Substeps CFL (`<= 16`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`64 × 48` (cảnh chính)** | **`512 × 384` (`sub = 8`)** | **`0.47 s`** | **`4.12 s`** | **`15.0 cm`** | **`1,804`** | **`1.19 ms`** | **`0.35 ms`** | **`1`** |
| `64 × 48` (constructor) | `256 × 192` (`sub = 4`) | `0.47 s` | `4.20 s` | `15.0 cm` | `1,863` | `0.93 ms` | `0.12 ms` | `1` |
| `96 × 72` | `384 × 288` (`sub = 4`) | `0.45 s` | `4.18 s` | `15.3 cm` | `4,223` | `2.64 ms` | `0.28 ms` | `2` |
| `128 × 96` | `512 × 384` (`sub = 4`) | `0.43 s` | `4.02 s` | `15.5 cm` | `7,479` | `5.85 ms` | `0.52 ms` | `3` |

*Kết luận:* Cấu hình cảnh chính `64 × 48` kèm `maskSubdivision = 8` đạt cùng độ phân giải biên thủng `512 × 384` như lưới nhiệt `128 × 96 (sub = 4)` nhưng chỉ tốn **`1.19 ms/bước`** (nhanh gấp ~`5×`), giữ nguyên tốc độ lan vật lý (`15.0 cm @ 10 s`) và chỉ cần `1` substep CFL.

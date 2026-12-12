# Mô hình cháy giấy — TV1 (Lan)

Tài liệu này mô tả cấu trúc lưới, công thức toán học và bảng tham số của mô hình cháy giấy cho **BurningPaper Level 3**, tuân thủ nghiêm ngặt [Hợp đồng dữ liệu v2.0.0](data-contract.md).

> **Trạng thái hiện tại: Mốc 3 (Hoàn thiện mô hình cháy động, biên cháy & 4 cường độ hiệu ứng).**
> Đã hoàn thiện `BurnGrid`, `CombustionModel`, `combustionParameters`, trường nhiễu thớ giấy 2D fBM theo `seed`, nguồn châm có thời hạn, truyền nhiệt 8 ô đẳng hướng (double-buffer + CFL), thất thoát nhiệt biên, phản ứng 2 pha `fuel -> char -> ash`, suy giảm `coverage` có độ trễ, chuẩn hóa lỗ `gone`, phân loại 7 `phase`, tính `frontIntensity` & 4 cường độ hiệu ứng (`fire`, `smoke`, `glow`, `ember`), tài liệu tham số [parameters.md](parameters.md) và bộ kiểm thử `tests/simulation.test.js`.

---

## 1. Lưới mô phỏng, tọa độ và điều kiện biên

- **Độ phân giải mặc định:** `64 × 48` ô trên tờ giấy A4 quy ước (`length = 0.297 m` theo `+X`, `width = 0.21 m` theo `+Z`, cao độ `height = 0.035 m`). Mô hình chấp nhận mọi `SurfaceConfig` hợp lệ (ví dụ `12 × 8`, `32 × 24`, `64 × 48`).
- **Kích thước ô vật lý:**
  $$\Delta x = \frac{\text{length}}{\text{cols}}, \qquad \Delta z = \frac{\text{width}}{\text{rows}}$$
- **Ánh xạ chỉ số ô (row-major):**
  $$\text{id} = \text{row} \cdot \text{cols} + \text{col}, \qquad u = \frac{\text{col} + 0.5}{\text{cols}}, \qquad v = \frac{\text{row} + 0.5}{\text{rows}}$$
- **Điều kiện biên:**
  - Biên tờ giấy **không nối vòng** (không truyền nhiệt vòng từ cạnh này sang cạnh đối diện).
  - Các ô đã chuyển sang trạng thái `gone` (`Math.round(coverage * 255) <= 2` theo `src/shared/paperRules.js`) bị cắt hoàn toàn liên kết dẫn nhiệt vật liệu, không thể hồi sinh bởi nguồn nhiệt ngoài và không nhận lệnh châm cho tới khi `reset()`.
- **Tính độc lập:** Toàn bộ `src/simulation/*` và `src/config/combustionParameters.js` là JavaScript thuần, chạy đồng bộ, không import `Three.js`.

---

## 2. Trường bất đồng nhất thớ giấy theo `seed`

`BurnGrid` sinh một lần lúc khởi tạo/`reset({ seed })` ba trường hệ số tĩnh bằng nhiễu mượt 2D nhiều tầng (**Multi-octave smooth value noise / fBM**, mặc định `baseFrequency = 6`, `octaves = 3`) lấy mẫu theo tọa độ $(u, v)$ của tâm ô:
- `conductivityFactor[i]` $\in [1 - j_c, 1 + j_c]$ (mặc định $[0.80, 1.20]$): biến thiên độ dẫn nhiệt cục bộ.
- `burnRateFactor[i]` $\in [1 - j_b, 1 + j_b]$ (mặc định $[0.82, 1.18]$): biến thiên tốc độ tiêu thụ nhiên liệu/than.
- `ashFragility[i]` $\in [1 - j_f, 1 + j_f]$ (mặc định $[0.75, 1.25]$): biến thiên độ giòn màng than/tro khi rã thành lỗ.

Bộ băm 32-bit `hash2D` nội bộ độc lập với PRNG của hệ hạt (TV2/TV3), lặp lại 100% theo `seed` và giữ hình thái vết cháy nhất quán khi thay đổi độ phân giải lưới.

---

## 3. Trình tự cập nhật trong mỗi `step(dt)`

### 3.1 Cấp nhiệt từ nguồn châm có thời hạn
- `ignite({ u, v, radius, power, duration })` kiểm tra miền hợp đồng (`u, v ∈ [0, 1]`, `radius ∈ (0, 0.1] m`, `power ∈ [0, 1]`, `duration ∈ (0, 5] s`) và trả về `'hole'` nếu `!isMaterialPresent`, `'no-fuel'` nếu `!canIgniteCell` (`fuel + char <= 1e-6`), hoặc `'accepted'`. Không tự chạy `step()` hay ép đổi `phase`.
- Khoảng cách vật lý trên mặt giấy:
  $$d = \sqrt{((u_{\text{cell}} - u)\cdot \text{length})^2 + ((v_{\text{cell}} - v)\cdot \text{width})^2}$$
- Trọng số mượt $w(d) = \max(0, 1 - (d/r)^2)$ cho mọi ô `present` có $d < r$; nếu $r$ nhỏ hơn kích thước ô, vẫn tác động tối thiểu lên ô được chọn (`source.cellId`) nếu còn cháy được.
- Tổng tốc độ cấp nhiệt từ nhiều nguồn chồng lấn bị chặn bởi `maxExternalHeatRate * dt`, giới hạn tối đa `maxActiveSources = 32` nguồn hoạt động đồng thời (FIFO). `remainingDuration` giảm theo `dt` mô phỏng.

### 3.2 Truyền nhiệt 8 ô đẳng hướng (Double-Buffer + CFL) & Thất thoát nhiệt
- Trọng số toán tử Laplace 9 điểm cho lưới chữ nhật (bảo toàn chính xác $(w_x + 2w_d)\Delta x^2 = 1$ và $(w_z + 2w_d)\Delta z^2 = 1$, đẳng hướng $4:1$ trên lưới vuông):
  $$w_d = \min\!\left(\frac{1}{3(\Delta x^2 + \Delta z^2)},\; \frac{0.25}{\max(\Delta x^2, \Delta z^2)}\right), \qquad w_x = \frac{1}{\Delta x^2} - 2w_d, \qquad w_z = \frac{1}{\Delta z^2} - 2w_d$$
- Với mỗi ô `present` $i$, duyệt 8 lân cận Moore $j$:
  - Nếu $j$ ngoài biên giấy hoặc đã `gone`: bỏ qua dẫn nhiệt và tăng bộ đếm cạnh hở `openNeighbors`.
  - Nếu $j$ là `present`: cộng flux đối xứng $\frac{1}{2}(k_i + k_j) w_{ij} (T_j - T_i)$.
- Thất thoát nhiệt tại ô $i$:
  $$c_i = \text{ambientCoolingRate} + \text{edgeCoolingBoost} \cdot \frac{\text{openNeighbors}}{8}$$
- Tự động chia bước nhỏ nội bộ (CFL) với $W_{\max} = 2w_x + 2w_z + 4w_d$:
  $$N = \min\!\left(\text{maxInternalSubsteps},\; \max\!\left(1,\; \left\lceil \frac{\alpha (1 + j_c) W_{\max} \Delta t}{\text{cflLimit}} \right\rceil\right)\right)$$
- Mỗi substep đọc từ `grid.heat`, ghi sang `grid.nextHeat` và hoán đổi tham chiếu 2 buffer (O(1)) để đảm bảo đối xứng hoàn toàn theo 4 hướng, không lệch thứ tự duyệt.

### 3.3 Phản ứng 2 pha `fuel -> char -> ash`
- **Pha cháy ngọn lửa (`flaming`):** kích hoạt khi `fuel > 1e-6` và `heat >= ignitionThreshold` (duy trì khi đang `flaming` tới `heat >= flameExtinctionThreshold`):
  $$\Delta f = \min\!\left(f,\; r_{\text{fuel}} \cdot \text{burnRateFactor}_i \cdot \left(0.5 + 0.5\frac{T - T_{\text{ext}}}{1 - T_{\text{ext}}}\right) \Delta t\right)$$
  $$f \leftarrow f - \Delta f, \quad c \leftarrow c + \Delta f \cdot y_{\text{char}}, \quad a \leftarrow a + \Delta f \cdot y_{\text{directAsh}}, \quad T \leftarrow \min(1, T + \Delta f \cdot Q_{\text{flame}})$$
- **Pha âm ỉ (`smoldering`):** kích hoạt khi không `flaming`, `char > 1e-6` và `heat >= smolderThreshold` (duy trì tới `heat >= smolderExtinctionThreshold`):
  $$\Delta c = \min(c,\; r_{\text{char}} \cdot \text{burnRateFactor}_i \cdot \Delta t)$$
  $$c \leftarrow c - \Delta c, \quad a \leftarrow a + \Delta c \cdot y_{\text{ash}}, \quad T \leftarrow \min(1, T + \Delta c \cdot Q_{\text{smolder}})$$
- Các giá trị nhỏ hơn `MATERIAL_EPSILON` (`1e-6`) được làm tròn về `0` và `normalizeCell` bảo toàn `fuel + char + ash <= 1`.

### 3.4 Suy giảm `coverage` có độ trễ & Chuẩn hóa `gone`
- Trước khi cập nhật `coverage`, ghi nhận đồng thời số ô lân cận `gone` (`holeNeighbors[i]`) trên trạng thái hiện tại để tránh lệch hướng duyệt.
- Chỉ giảm `coverage` khi **đồng thời** `fuel <= coverageDecayFuelCeiling` và `heat > collapseHeatThreshold`:
  $$\text{depletion} = \left(1 - \frac{f}{f_{\text{ceil}}}\right)(0.35 + 0.65(1 - c)), \qquad \text{heatDrive} = \frac{T - T_{\text{collapse}}}{1 - T_{\text{collapse}}}$$
  $$\Delta \text{cov} = r_{\text{cov}} \cdot \text{ashFragility}_i \cdot \left(1 + b_{\text{hole}} \frac{\text{holeNeighbors}_i}{8}\right) \cdot \text{depletion} \cdot (0.4 + 0.6 \cdot \text{heatDrive}) \cdot \Delta t$$
  $$\text{cov}_{t+1} = \max(0,\; \min(\text{cov}_t,\; \text{cov}_t - \Delta \text{cov}))$$
- Hệ quả vật lý:
  - Hết `fuel` chưa thủng ngay mà vẫn giữ lớp than/tro che nền (`coverage > 0`).
  - Vùng tâm nóng lâu rã dần từ tâm và mở rộng dọc mép lỗ thành `gone` (`Math.round(coverage * 255) <= 2` được chuẩn hóa về `coverage = 0`, `phase = 'gone'` và toàn bộ trường bằng `0`).
  - Vùng tro nguội xuống dưới `collapseHeatThreshold` trước khi chạm ngưỡng cắt sẽ dừng rã và ổn định ở trạng thái `spent` (`coverage > 0`, `fuel = char = 0`, `ash > 0`, không châm lại được).

### 3.5 Phân loại 7 `phase`, Biên cháy `frontIntensity` & 4 cường độ hiệu ứng
- Chu trình hỗ trợ đầy đủ 7 `phase` hợp đồng: `unburned`, `heating`, `flaming`, `smoldering`, `cooling`, `spent`, `gone` (cho phép `heating -> unburned` khi châm yếu và cho phép châm lại ô `cooling` còn `fuel + char > 1e-6`).
- **Biên cháy (`frontIntensity`):**
  - Bằng `0` tại `unburned` (kể cả mép giấy nguyên, lạnh), `heating`, `cooling`, `spent` và `gone`.
  - Tại `flaming` và `smoldering`, kết hợp hoạt động phản ứng cục bộ (`activity`) và độ tương phản trạng thái lớn nhất với 8 lân cận (`contrast`, bằng `1` khi kề ô `gone`):
    $$\text{front} = \text{clamp}_{[0,1]}(\text{frontFuelWeight} \cdot \text{activity} + \text{frontGradientWeight} \cdot \text{contrast})$$
- **4 cường độ hiệu ứng** (chưa nhân sẵn `coverage`, TV2/TV3 nhân `areaM2 * coverage * intensity`):
  - `heating`: khói tiền cháy nhẹ (`0..0.08`), các cường độ khác `= 0`.
  - `flaming`: `fire > 0` (tỷ lệ theo `front` và nhiệt, bảo đảm `fire > 0 => front > 0`), `smoke` vừa (`~0.25..0.52`), `glow` mạnh (`~0.50..1.00`), `ember` vừa phải (`~0.01..0.06`).
  - `smoldering`: `fire = 0`, `smoke` đậm (`~0.40..0.75`), `glow` rõ (`~0.35..1.00`), `ember` nhẹ (`~0.01..0.045`).
  - `cooling`: `front = fire = ember = 0`, `smoke` và `glow` giảm mượt về `0` khi nhiệt hạ về `heatingThreshold`.
  - `unburned`, `spent`, `gone`: cả `frontIntensity` và 4 intensity đều bằng `0`.

Chi tiết bảng tham số đầy đủ, tác động hiệu chỉnh và số liệu đo theo độ phân giải nằm tại [parameters.md](parameters.md).

---

## 4. Bảng tham số mặc định (`src/config/combustionParameters.js`)

| Nhóm | Tham số | Mặc định | Ý nghĩa |
|---|---|---|---|
| Nguồn châm | `ignitionHeatRate` / `maxExternalHeatRate` | `1.6` / `2.4` /s | Tốc độ cấp nhiệt tâm nguồn và trần tổng nhiều nguồn |
| Nguồn châm | `maxActiveSources` | `32` | Số nguồn châm hoạt động đồng thời tối đa |
| Nhiễu fBM | `noiseBaseFrequency` / `noiseOctaves` | `6` / `3` | Tần số cơ sở và số tầng fBM 2D |
| Nhiễu fBM | `conductivityJitter` / `burnRateJitter` / `fragilityJitter` | `0.20` / `0.18` / `0.25` | Biên độ biến thiên thớ giấy theo `seed` |
| Truyền nhiệt | `thermalDiffusivity` | `9e-5` m²/s | Hệ số khuếch tán nhiệt 8 ô đẳng hướng |
| Thất thoát | `ambientCoolingRate` / `edgeCoolingBoost` | `0.13` / `0.06` /s | Mất nhiệt đều và tăng thêm theo cạnh hở (mép/lỗ) |
| Ổn định | `cflLimit` / `maxInternalSubsteps` | `0.45` / `16` | Giới hạn CFL và số substep nội bộ tối đa |
| Ngưỡng pha | `heatingThreshold` | `0.05` | Ngưỡng nóng lên (`unburned -> heating`) |
| Ngưỡng pha | `smolderExtinctionThreshold` / `smolderThreshold` | `0.16` / `0.22` | Hysteresis tắt / bật pha âm ỉ (`smoldering`) |
| Ngưỡng pha | `flameExtinctionThreshold` / `ignitionThreshold` | `0.34` / `0.40` | Hysteresis tắt / bật pha cháy lửa (`flaming`) |
| Phản ứng | `fuelBurnRate` / `charSmolderRate` | `0.65` / `0.26` /s | Tốc độ tiêu thụ `fuel` và oxy hóa `char` |
| Tỷ lệ sản phẩm | `charYield` / `directAshYield` / `ashYield` | `0.50` / `0.05` / `0.60` | Chuyển hóa `fuel -> char -> ash` (`<= 1`) |
| Tỏa nhiệt | `flameHeatRelease` / `smolderHeatRelease` | `2.85` / `0.45` | Nhiệt sinh trên mỗi đơn vị `fuel` / `char` |
| Mất giấy | `coverageDecayFuelCeiling` / `collapseHeatThreshold` | `0.15` / `0.44` | Ngưỡng bắt đầu rã và ngưỡng nhiệt tối thiểu để rã |
| Mất giấy | `baseCoverageDecayRate` / `holeNeighborDecayBoost` | `0.33` / `1.20` | Tốc độ suy giảm `coverage` và gia tốc kề lỗ `gone` |
| Hiệu ứng | `frontFuelWeight` / `frontGradientWeight` | `0.65` / `0.35` | Trọng số tính `frontIntensity` |
| Hiệu ứng | `fire` / `smoke` / `glow` / `emberIntensityScale` | `1.0` / `1.0` / `1.0` / `0.06` | Hệ số chuẩn hóa 4 cường độ đầu ra cho TV2 & TV3 |

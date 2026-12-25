# Mô hình cháy giấy — TV1 (Lan)

Tài liệu này mô tả cấu trúc lưới, công thức toán học (bản cải thiện lần 2: tiền nhiệt phân, cháy khí có mồi, chặn cầu chéo lỗ `gone` và mặt nạ mịn `FinePaperMask`) của mô hình cháy giấy **BurningPaper Level 3**, tuân thủ [Hợp đồng dữ liệu v2.0.0](data-contract.md).

---

## 1. Lưới mô phỏng, điều kiện biên và mặt nạ mịn (`FinePaperMask`)

- **Lưới nhiệt mặc định:** `64 × 48` ô trên tờ giấy `0.297 m × 0.21 m` (`height = 0.035 m`), hỗ trợ mọi `SurfaceConfig` hợp lệ (`32 × 24`, `64 × 48`, `96 × 72`, `128 × 96`).
- **Kích thước ô & chỉ số:** $\Delta x = \text{length}/\text{cols}$, $\Delta z = \text{width}/\text{rows}$, $\text{id} = \text{row}\cdot\text{cols} + \text{col}$, tâm ô $u = (\text{col}+0.5)/\text{cols}$, $v = (\text{row}+0.5)/\text{rows}$.
- **Điều kiện biên:** không nối vòng 4 cạnh tờ giấy; cắt hoàn toàn dẫn nhiệt qua ô `gone` và **chặn cả cầu dẫn nhiệt chéo** $(c+dc, r+dr)$ khi hai ô cạnh kề $(c+dc, r)$ và $(c, r+dr)$ đều là `gone`.
- **Mặt nạ nhị phân mịn (`src/shared/fineMask.js`):**
  - Hỗ trợ `subdivision` nguyên `1..8` (mặc định constructor là `4` → `256 × 192`; cảnh chính truyền `parameters: { maskSubdivision: 8 }` → **`512 × 384`** cho lưới nhiệt `64 × 48`, bổ sung thêm tầng nhiễu vi mô tần số `48`), lưu `Uint8Array` (`255` = còn giấy, `0` = thủng), thuần JS không import `Three.js`.
  - Ô nguyên (`coverage = 1`) giữ kín; ô `gone` luôn rỗng; ô đang rã (`0 < coverage < 1`) nội suy song tuyến `coverage` so với ngưỡng nhiễu cố định theo tọa độ UV & `seed` (phủ `[0.02, 0.96]`).
  - Chỉ xóa thêm điểm qua từng bước (đơn điệu, chỉ `reset()` phục hồi), cập nhật kiểu dirty-cell (`~0.12 ms/step` ở `4×`, `~0.35 ms/step` ở `8×`). Việc chuẩn hóa `gone` qua callback `onCellDepleted` cho các ô vừa mất điểm mịn cuối cùng được **hoãn tới sau khi hoàn tất lượt nội suy** của toàn bộ ô bẩn để kết quả đối xứng, không lệch theo thứ tự duyệt lưới.
  - Dùng chung trong `CombustionModel.ignite()`, `PaperMask.sample()` và `CurvedPaper.sampleEmission()` — UV rơi vào phần thủng trong ô còn giấy trả `hole` ngay. `assertSnapshot` kiểm tra đầy đủ kích thước và miền giá trị `0/255` của `fineMask` lúc khởi tạo/reset/test (hỗ trợ khôi phục từ JSON qua `hydrateSnapshotFineMask`).

---

## 2. Trường bất đồng nhất thớ giấy theo `seed`

`BurnGrid` dùng chung hàm `sampleFbm2D(u, v, seed, 6, 3)` từ `src/shared/fineMask.js` (băm 32-bit không dấu `(h >>> 0) / 0xffffffff`, độc lập PRNG của TV2/TV3) để sinh 1 lần lúc khởi tạo/`reset({ seed })`:
- `conductivityFactor[i]` $\in [0.80, 1.20]$
- `burnRateFactor[i]` $\in [0.82, 1.18]$
- `ashFragility[i]` $\in [0.75, 1.25]$

---

## 3. Trình tự cập nhật trong mỗi `step(dt)`

### 3.1 Cấp nhiệt nguồn ngoài & đánh dấu mồi (`_applyExternalHeatSources`)
- `ignite({ u, v, radius, power, duration })` kiểm tra miền hợp đồng, kiểm tra `grid.isPresent` + `fineMask.isPresentAtUV` (`'hole'`) và `canIgnite` (`'no-fuel'`).
- Nguồn ngoài cấp nhiệt theo phần thời gian còn lại $\Delta t_{\text{eff}} = \min(\Delta t, \text{remainingDuration})$ với phân bố mượt $1 - (d/r)^2$, chặn tổng tốc độ bởi `maxExternalHeatRate * dt`, và đánh dấu `externallyHeated[id] = 1` cho các ô được nung.

### 3.2 Truyền nhiệt 8 ô đẳng hướng (Double-Buffer + CFL + Chặn cầu chéo lỗ)
- Toán tử Laplace 9 điểm cho lưới chữ nhật:
  $$w_d = \min\!\left(\frac{1}{3(\Delta x^2 + \Delta z^2)},\; \frac{0.25}{\max(\Delta x^2, \Delta z^2)}\right), \qquad w_x = \frac{1}{\Delta x^2} - 2w_d, \qquad w_z = \frac{1}{\Delta z^2} - 2w_d$$
- Bỏ qua liên kết dẫn nhiệt với ngoài biên, ô `gone`, và **ô chéo bị ngăn bởi hai ô cạnh `gone`** (mỗi hướng bị chặn cộng `1` vào `openNeighbors`).
- Thất thoát nhiệt: $c_i = \text{ambientCoolingRate} + \text{edgeCoolingBoost} \cdot (\text{openNeighbors} / 8)$.
- Tự chia substep CFL: $N = \min(16, \max(1, \lceil \alpha (1 + j_c) W_{\max} \Delta t / \text{cflLimit} \rceil))$, đọc từ `heat` và ghi sang `nextHeat`, sau đó hoán đổi 2 buffer O(1).

### 3.3 Tiền nhiệt phân, cháy khí có mồi, oxy hóa than & suy giảm `coverage`
Cập nhật đồng thời dựa trên `prevPhase` và `holeNeighbors` đầu bước:
1. **Tiền nhiệt phân (`h > pyrolysisThreshold = 0.24`, `f > 1e-6`):**
   $$d\text{Fuel} = \min\!\left(f,\; r_{\text{pyroMax}} \cdot \text{burnRateFactor}_i \cdot \left(\frac{h - T_{\text{pyro}}}{1 - T_{\text{pyro}}}\right)^{0.75} \Delta t\right)$$
   $$d\text{Gas} = d\text{Fuel} \cdot (1 - y_{\text{char}} - y_{\text{directAsh}}), \qquad \dot{g} = \frac{d\text{Gas}}{\Delta t}$$
2. **Bén lửa & cháy khí (`dBurnGas ∈ [0, dGas]`):**
   - Bén mới cần: $h \ge 0.40$, $\dot{g} \ge 0.03$, và có mồi (`externallyHeated[i]` hoặc lân cận `prevPhase === flaming` không bị ngăn cầu chéo).
   - Duy trì khi đã `flaming`: $h \ge 0.34$ và $\dot{g} \ge 0.008$.
   - Hiệu suất cháy mượt từ `0 → 1`: $\eta = \sqrt{\text{clamp01}((h - 0.34) / 0.22)}$, $d\text{BurnGas} = d\text{Gas} \cdot \eta$.
3. **Oxy hóa than âm ỉ (`dChar`):** khi `dBurnGas === 0`, $c > 10^{-6}$, lớp than đã hình thành (`wasSmoldering || c >= 0.08 || f <= 0.85`) và $h \ge 0.22$ (duy trì $h \ge 0.16$):
   $$d\text{Char} = \min\!\left(c,\; r_{\text{char}} \cdot \text{burnRateFactor}_i \cdot \left(0.35 + 0.65\frac{h - 0.16}{0.84}\right) \Delta t\right)$$
4. **Cập nhật vật liệu & cân bằng nhiệt:**
   $$f \leftarrow f - d\text{Fuel}, \qquad c \leftarrow c + d\text{Fuel}\cdot y_{\text{char}} - d\text{Char}, \qquad a \leftarrow a + d\text{Fuel}\cdot y_{\text{directAsh}} + d\text{Char}\cdot y_{\text{ash}}$$
   $$h \leftarrow \text{clamp01}(h + Q_{\text{gas}} \cdot d\text{BurnGas} + Q_{\text{char}} \cdot d\text{Char} - E_{\text{pyro}} \cdot d\text{Fuel})$$
5. **Suy giảm `coverage` có độ trễ & đồng bộ `FinePaperMask`:** giảm đơn điệu khi `f <= 0.15` và `h > 0.56`; dừng rã khi nguội dưới `0.56`. Gọi `fineMask.syncFromGrid(...)` và chuẩn hóa `gone` ngay nếu ô mất điểm mịn cuối cùng.

### 3.4 Cường độ hiệu ứng & `hasPendingActivity()`
- Suy trực tiếp từ tốc độ phản ứng (`/ dt`, độc lập `dt`):
  - `heating`: chỉ phát khói sớm khi `pyrolysisRate > 0`; ô ấm dưới `0.24` có `smokeIntensity = 0`.
  - `flaming`: `fireIntensity` tăng/giảm mượt từ `0` theo `(burnGasRate / refBurnGasRate)^0.8`, tắt ngay về `0` khi `dBurnGas = 0`, luôn giữ `frontIntensity > 0`.
  - `smoldering`: `fireIntensity = 0`; `glowIntensity`, `smokeIntensity`, `emberIntensity` bám tốc độ oxy hóa than và nhiệt.
  - `cooling`: khói và ánh than nhạt dần theo nhiệt; chặn mọi dư lượng `< intensityDeadband (0.004)` về đúng `0`.
- `model.hasPendingActivity()` trả kết quả O(1) được cập nhật ngay cuối bước (báo hết phản ứng/nhiệt trên mặt giấy; lưu ý các hạt khói đã sinh trước đó vẫn tiếp tục bay đến hết tuổi thọ trong hệ hạt).

---

## 4. Kết quả đo & Tham số

Xem chi tiết bảng tham số, 4 ca kiểm tra chung (A–D) trên cấu hình cảnh thật `maskSubdivision = 8` (`512 × 384`), diễn biến ô `1568` (Ca B) & ô `2512` (Ca C), đối chiếu thời điểm `hasPendingActivity() === false` với lúc hạt cuối tan và so sánh độ phân giải lưới tại [parameters.md](parameters.md).

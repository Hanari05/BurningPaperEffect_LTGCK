# Bảng tham số mô hình cháy & Kết quả đo kiểm chứng — TV1 (Lan)

Tài liệu tổng hợp toàn bộ tham số của [combustionParameters.js](../src/config/combustionParameters.js) và số liệu đo thực tế bằng Node trên nhánh **`feat/paper-combustion-refine`** (tách từ `origin/feat/paper-controller` commit `a49adb9`), theo Hợp đồng dữ liệu v2.0.0.

---

## 1. Cấu hình nền (`src/config/defaults.js`) & Nguồn châm

| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Ghi chú |
|---|---|---|---|---|
| `surface.length` / `width` / `height` | `0.297` / `0.21` / `0.035` | `> 0` | mét | Giấy A4 phẳng, cố định trên nền |
| `surface.cols` / `rows` | `64` / `48` | nguyên `> 0` | ô | $\Delta x \approx 4.64\text{ mm}, \Delta z = 4.375\text{ mm}$ |
| `fixedDt` / `timeScale` / `seed` | `1/60` / `1` / `2026` | `>0` / `[0.25,4]` / `uint32` | s / — / — | Bước cố định tại `SimulationClock` |
| `DEFAULT_IGNITION` (`radius` / `power` / `duration`) | `0.012` / `1` / `0.75` | `(0,0.1]` / `[0,1]` / `(0,5]` | m / — / s | Nhỏ hơn ô vẫn tác động ô tâm |

---

## 2. Bảng tham số mô hình cháy (`DEFAULT_COMBUSTION_PARAMETERS`)

| Nhóm | Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|---|
| Nguồn ngoài | `ignitionHeatRate` / `maxExternalHeatRate` | `1.6` / `2.4` | `> 0` | nhiệt/s | Tốc độ nung tâm và trần tổng nhiều nguồn |
| Nguồn ngoài | `maxActiveSources` | `32` | nguyên `> 0` | nguồn | Số nguồn châm đồng thời tối đa (FIFO) |
| Nhiễu & Mask | `noiseBaseFrequency` / `noiseOctaves` | `6` / `3` | `> 0` / nguyên `> 0` | — | Tần số và số tầng fBM 2D theo UV & `seed` |
| Nhiễu & Mask | `conductivity` / `burnRate` / `fragilityJitter` | `0.20` / `0.18` / `0.25` | `[0, 1)` | tỷ lệ | Độ biến thiên thớ giấy |
| Nhiễu & Mask | `maskSubdivision` | `4` | nguyên `[1, 8]` | hệ số | Độ mịn `FinePaperMask` (`256×192` cho `64×48`) |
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
| Mất giấy | `coverageDecayFuelCeiling` / `collapseHeatThreshold` | `0.15` / `0.56` | `[0, 1]` | — | Dừng rã khi nguội dưới `0.56` để giữ tro `spent` |
| Mất giấy | `baseCoverageDecayRate` / `holeNeighborDecayBoost` | `0.30` / `1.20` | `>= 0` | 1/s / — | Tốc độ rã cơ sở và gia tốc tại mép lỗ `gone` |
| Hiệu ứng | `frontFuelWeight` / `frontGradientWeight` | `0.65` / `0.35` | `>= 0` | trọng số | Cân bằng cường độ phản ứng và tương phản 8 lân cận |
| Hiệu ứng | `fire` / `smoke` / `glow` / `emberIntensityScale` | `1` / `1` / `1` / `0.06` | `>= 0` | hệ số | Khớp `PaperMaterial` (TV2) & `Smoke`/`Ember` (TV3) |
| Hiệu ứng | `intensityDeadband` | `0.004` | `[0, 0.1]` | — | Ép dư lượng cực nhỏ (`< ~1/255`) về đúng `0` |

---

## 3. Ba ca kiểm tra bắt buộc & Các điểm châm (`64 × 48`, `seed = 2026`, `dt = 1/60s`)

| Ca thử | Đầu vào | Ô tâm (`id`) | Bắt lửa | Âm ỉ | Lỗ đầu | Bán kính @ 10s | Hết lửa | Hết nguồn | Ghi chú |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| **A · Châm yếu** | Tâm, `power=0.1, duration=0.1` | `1568` | — | — | — | `0.0 cm` | — | — | Không có nguồn hiệu ứng, `hasPendingActivity() = false` |
| **B · Châm tâm** | `(0.5, 0.5)` mặc định | `1568` | `0.47 s` | `2.15 s` | `4.20 s` | `15.0 cm` | `13.87 s` | `17.13 s` | Tự duy trì & lan kín tờ giấy; tối đa `476` ô rã mịn từng phần |
| **C · Gần mép** | `(0.259, 0.832)` mặc định | `2512` | `0.47 s` | `3.12 s` | — | `1.2 cm` | `3.12 s` | `6.45 s` | Cháy cục bộ rồi tắt tự nhiên, còn ánh than ở `5s`, tắt sạch trước `14s`, châm lại được |
| **Sát mép** | `(0.02, 0.5)` mặc định | `1537` | `0.42 s` | `1.97 s` | `3.37 s` | `15.5 cm` | `21.57 s` | `23.97 s` | Không truyền nhiệt vòng sang mép đối diện |
| **Góc giấy** | `(0, 0)` mặc định | `0` | `0.43 s` | `1.78 s` | `3.30 s` | `14.9 cm` | `24.90 s` | `27.27 s` | Không truyền nhiệt vòng |
| **Hai nguồn** | `(0.3, 0.5)` & `(0.7, 0.5)` | `1555` | `0.47 s` | `2.07 s` | `3.82 s` | `23.0 cm` | `11.57 s` | `14.08 s` | Hai đám cháy gặp nhau tự nhiên, không `NaN`, không hồi sinh lỗ |

### Chuỗi dữ liệu theo thời gian — Ca B (ô `1568`, tâm `(0.5, 0.5)`)
| `t` (s) | `phase` | `heat` | `fuel` | `char` | `ash` | `coverage` | `fineMask` | `front` | `fire` | `smoke` | `glow` | `ember` |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.25` | `heating` | `0.267` | `0.998` | `0.001` | `0.000` | `1.000` | `16/16` | `0.000` | `0.000` | `0.024` | `0.000` | `0.000` |
| `0.50` | `flaming` | `0.444` | `0.956` | `0.022` | `0.002` | `1.000` | `16/16` | `0.291` | `0.405` | `0.266` | `0.289` | `0.000` |
| `1.00` | `flaming` | `0.777` | `0.735` | `0.133` | `0.013` | `1.000` | `16/16` | `0.802` | `1.000` | `0.510` | `0.709` | `0.032` |
| `2.00` | `flaming` | `1.000` | `0.085` | `0.457` | `0.046` | `0.996` | `16/16` | `0.812` | `1.000` | `0.510` | `0.878` | `0.049` |
| `2.50` | `smoldering` | `1.000` | `0.000` | `0.421` | `0.097` | `0.912` | `16/16` | `0.709` | `0.000` | `0.585` | `0.811` | `0.032` |
| `3.50` | `smoldering` | `1.000` | `0.000` | `0.206` | `0.226` | `0.707` | `13/16` | `0.641` | `0.000` | `0.552` | `0.766` | `0.029` |
| `4.00` | `smoldering` | `1.000` | `0.000` | `0.098` | `0.291` | `0.591` | `7/16` | `0.641` | `0.000` | `0.552` | `0.766` | `0.029` |
| `4.50` | `gone` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` | `0/16` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |

### Chuỗi dữ liệu theo thời gian — Ca C (ô `2512`, gần mép `(0.259, 0.832)`)
| `t` (s) | `phase` | `heat` | `fuel` | `char` | `ash` | `coverage` | `fineMask` | `front` | `fire` | `smoke` | `glow` | `ember` |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.25` | `heating` | `0.271` | `0.998` | `0.001` | `0.000` | `1.000` | `16/16` | `0.000` | `0.000` | `0.026` | `0.000` | `0.000` |
| `0.50` | `flaming` | `0.439` | `0.956` | `0.022` | `0.002` | `1.000` | `16/16` | `0.263` | `0.392` | `0.262` | `0.277` | `0.000` |
| `1.00` | `flaming` | `0.660` | `0.756` | `0.122` | `0.012` | `1.000` | `16/16` | `0.654` | `0.876` | `0.455` | `0.556` | `0.016` |
| `2.00` | `flaming` | `0.568` | `0.371` | `0.315` | `0.031` | `1.000` | `16/16` | `0.570` | `0.732` | `0.394` | `0.461` | `0.008` |
| `3.00` | `flaming` | `0.387` | `0.072` | `0.464` | `0.046` | `1.000` | `16/16` | `0.294` | `0.244` | `0.214` | `0.265` | `0.000` |
| `4.00` | `smoldering` | `0.205` | `0.013` | `0.411` | `0.099` | `1.000` | `16/16` | `0.367` | `0.000` | `0.270` | `0.227` | `0.000` |
| `5.00` | `cooling` | `0.122` | `0.013` | `0.365` | `0.126` | `1.000` | `16/16` | `0.000` | `0.000` | `0.014` | `0.009` | `0.000` |
| `6.00` | `cooling` | `0.081` | `0.013` | `0.365` | `0.126` | `1.000` | `16/16` | `0.000` | `0.000` | `0.006` | `0.000` | `0.000` |
| `8.00` | `cooling` | `0.045` | `0.013` | `0.365` | `0.126` | `1.000` | `16/16` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |

---

## 4. So sánh tinh chỉnh rã tro (Ca B, `64 × 48`, 2.400 bước = 40 s)

| Thử nghiệm | Lỗ đầu tiên | Hết nguồn cuối | Ô mất ở 20 s | Ô mất ở 40 s | Ô còn hiệu ứng ở 40 s |
|---|---:|---:|---:|---:|---:|
| **`baseCoverageDecayRate = 0.30` (mặc định mới)** | `4.20 s` | `17.13 s` | `3,072` | `3,072` | `0` |
| `baseCoverageDecayRate = 0.33` | `4.05 s` | `16.75 s` | `3,072` | `3,072` | `0` |
| `baseCoverageDecayRate = 0.28` | `4.33 s` | `17.45 s` | `3,072` | `3,072` | `0` |
| `collapseHeatThreshold = 0.60` | `4.20 s` | `17.15 s` | `3,072` | `3,072` | `0` |

*Ghi chú:* Trong mô hình mới với `FinePaperMask` và `Qchar = 1.25`, vùng tâm Ca B (cháy toàn tờ) duy trì nhiệt than cao nên rã sạch về `gone` vào ~`17s` (không kéo dài cảnh nguội đến `40s`), trong khi các điểm cháy cục bộ tự tắt như Ca C vẫn giữ nguyên màng than/tro che nền và trạng thái `spent` được kích hoạt sạch khi ô cạn chất cháy nguội dưới `collapseHeatThreshold`.

---

## 5. So sánh độ phân giải lưới (`64 × 48`, `96 × 72`, `128 × 96` — Ca B, `10 s`, `subdivision = 4`)

| Lưới nhiệt | Lưới `FineMask` | Thời điểm bén | Lỗ đầu tiên | Bán kính @ 10 s | Ô hoạt động @ 10 s | CPU `step` | Riêng `FineMask` | Substeps CFL (`<= 16`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`64 × 48`** | `256 × 192` | `0.47 s` | `4.20 s` | `15.0 cm` | `1,458` | **`0.62–1.04 ms`** | **`0.09–0.14 ms`** | `1` |
| **`96 × 72`** | `384 × 288` | `0.45 s` | `4.18 s` | `15.3 cm` | `3,350` | `2.87 ms` | `0.29 ms` | `2` |
| **`128 × 96`** | `512 × 384` | `0.43 s` | `4.02 s` | `15.5 cm` | `5,964` | `6.24 ms` | `0.56 ms` | `3` |

*Kết luận:* Trên cả 3 độ phân giải, thời điểm bén lửa (`0.43–0.47 s`), lỗ đầu (`4.02–4.20 s`) và bán kính cháy lan (`15.0–15.5 cm`, sai lệch `< 3.5%`) gần như bất biến theo kích thước lưới; `maxInternalSubsteps = 16` thừa ổn định (`1..3` substep), và `64 × 48` + `FinePaperMask 4×` chỉ tốn ~`0.7–1.0 ms/step` (phù hợp nhất cho 60 FPS kết hợp WebGL).

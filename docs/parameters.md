# Bảng tham số mô hình cháy & căn chỉnh hiệu ứng — TV1 (Lan)

Tài liệu tổng hợp toàn bộ tham số của mô hình cháy giấy ([combustionParameters.js](../src/config/combustionParameters.js)) và cấu hình nền ([defaults.js](../src/config/defaults.js)) theo **Hợp đồng dữ liệu v2.0.0**, kèm số liệu căn chỉnh thực tế với TV2 (`PaperMaterial`) và TV3 (`SmokeEffect`, `EmberEffect`).

---

## 1. Cấu hình bề mặt & đồng hồ (`src/config/defaults.js`)

| Tham số | Mặc định | Miền hợp lệ | Đơn vị quy ước | Ghi chú |
|---|---|---|---|---|
| `surface.length` / `width` | `0.297` / `0.21` | `> 0` | mét (`+X` / `+Z`) | Kích thước tờ giấy A4 nằm ngang |
| `surface.height` | `0.035` | `> 0` | mét (`+Y`) | Cao độ mặt giấy trên nền (không phải độ dày) |
| `surface.cols` / `rows` | `64` / `48` | số nguyên `> 0` | ô | Kích thước ô mặc định $\Delta x \approx 4.64\text{ mm}, \Delta z = 4.375\text{ mm}$ |
| `fixedDt` | `1/60` (`0.01667`) | `> 0` | giây mô phỏng | Bước cố định của `SimulationClock` |
| `timeScale` | `1` | `[0.25, 4]` | hệ số | Chỉ nhân một lần tại `SimulationClock` |
| `seed` | `2026` | `uint32` (`0..2³²-1`) | — | Bảo đảm lặp lại 100% cùng chuỗi lệnh |

---

## 2. Tham số nguồn châm (`DEFAULT_IGNITION` & `IGNITION_LIMITS`)

| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|
| `radius` | `0.012` | `(0, 0.1]` | mét | Tăng làm vùng nung ban đầu rộng hơn; nhỏ hơn ô vẫn tác động tối thiểu ô tâm |
| `power` | `1` | `[0, 1]` | quy ước | Giảm mạnh có thể chỉ làm giấy nóng lên rồi nguội về `unburned` |
| `duration` | `0.75` | `(0, 5]` | giây mô phỏng | Giảm quá ngắn không đủ đưa vùng châm vượt `ignitionThreshold` |

---

## 3. Tham số mô hình cháy (`DEFAULT_COMBUSTION_PARAMETERS`)

### 3.1 Nguồn nhiệt ngoài & nhiễu thớ giấy fBM theo `seed`
| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|
| `ignitionHeatRate` | `1.6` | `> 0` | nhiệt/s | Tăng giúp bắt lửa nhanh hơn tại tâm châm |
| `maxExternalHeatRate` | `2.4` | `> 0` | nhiệt/s | Trần tổng nhiệt cấp từ nhiều nguồn chồng lấn lên 1 ô |
| `maxActiveSources` | `32` | nguyên `> 0` | nguồn | Giới hạn hàng đợi nguồn châm đồng thời (FIFO) |
| `noiseBaseFrequency` | `6` | `> 0` | chu kỳ/UV | Tăng tạo các vân thớ giấy nhỏ, biên cháy lồi lõm dày hơn |
| `noiseOctaves` | `3` | nguyên `> 0` | tầng | Tăng thêm chi tiết nhỏ cho trường fBM |
| `conductivityJitter` | `0.20` | `[0, 1)` | tỷ lệ | Độ biến thiên dẫn nhiệt cục bộ `[0.80, 1.20]` |
| `burnRateJitter` | `0.18` | `[0, 1)` | tỷ lệ | Độ biến thiên tốc độ tiêu thụ nhiên liệu `[0.82, 1.18]` |
| `fragilityJitter` | `0.25` | `[0, 1)` | tỷ lệ | Độ biến thiên độ giòn lớp than/tro `[0.75, 1.25]` |

### 3.2 Truyền nhiệt 8 ô, thất thoát & ổn định CFL
| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|
| `thermalDiffusivity` | `9e-5` | `>= 0` | m²/s | Tăng làm tốc độ lan biên cháy nhanh hơn (và tự tăng substep CFL khi cần) |
| `ambientCoolingRate` | `0.13` | `>= 0` | 1/s | Tăng làm giấy nguội nhanh hơn, thu hẹp dải `smoldering` và dễ tắt hơn |
| `edgeCoolingBoost` | `0.06` | `>= 0` | 1/s | Tăng làm mép giấy/viền lỗ nguội nhanh hơn phần lõi |
| `cflLimit` | `0.45` | `(0, 0.5]` | — | Giảm tăng độ chính xác nhưng tăng số substep nội bộ ở lưới rất mịn |
| `maxInternalSubsteps` | `16` | nguyên `> 0` | bước | Giới hạn substep tối đa mỗi `step(dt)` để chống treo CPU |

### 3.3 Ngưỡng chuyển pha (hysteresis) & phản ứng 2 pha `fuel -> char -> ash`
Yêu cầu thứ tự nghiêm ngặt: `heatingThreshold < smolderExtinctionThreshold < smolderThreshold < flameExtinctionThreshold < ignitionThreshold`.

| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|
| `heatingThreshold` | `0.05` | `[0, 1]` | nhiệt | Ngưỡng nhận diện bắt đầu nóng (`unburned -> heating`) |
| `smolderExtinctionThreshold` | `0.16` | `[0, 1]` | nhiệt | Ngưỡng tắt pha âm ỉ (chống nhấp nháy) |
| `smolderThreshold` | `0.22` | `[0, 1]` | nhiệt | Ngưỡng bắt đầu oxy hóa `char` (`smoldering`) |
| `flameExtinctionThreshold` | `0.34` | `[0, 1]` | nhiệt | Ngưỡng tắt ngọn lửa (chống nhấp nháy) |
| `ignitionThreshold` | `0.40` | `[0, 1]` | nhiệt | Ngưỡng bắt lửa (`flaming`); giảm dễ bắt lửa hơn |
| `fuelBurnRate` | `0.65` | `>= 0` | 1/s | Tăng làm `fuel` cháy cạn nhanh hơn, thu hẹp bề rộng vòng lửa |
| `charSmolderRate` | `0.26` | `>= 0` | 1/s | Tăng làm giai đoạn âm ỉ ngắn lại và chuyển nhanh sang `ash` |
| `charYield` | `0.50` | `[0, 1]` | tỷ lệ | Tỷ lệ `fuel` chuyển thành `char` (`charYield + directAshYield <= 1`) |
| `directAshYield` | `0.05` | `[0, 1]` | tỷ lệ | Tỷ lệ nhỏ `fuel` tạo thẳng `ash` |
| `ashYield` | `0.60` | `[0, 1]` | tỷ lệ | Tỷ lệ `char` oxy hóa thành `ash` |
| `flameHeatRelease` | `2.85` | `>= 0` | nhiệt/fuel | Tăng làm đám cháy tự duy trì mạnh và lan nhanh hơn |
| `smolderHeatRelease` | `0.45` | `>= 0` | nhiệt/char | Giữ ấm vùng than hồng nhưng không đủ tự bùng lại ngọn lửa |

### 3.4 Suy giảm `coverage` & tạo lỗ thủng `gone`
| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|
| `coverageDecayFuelCeiling` | `0.15` | `[0, 1]` | fuel | Dưới mức này lớp than/tro mới bắt đầu rã; giữ `coverage = 1` khi giấy còn nguyên |
| `collapseHeatThreshold` | `0.44` | `[0, 1]` | nhiệt | Trên ngưỡng này mới rã `coverage`; nguội dưới ngưỡng dừng rã tạo tro `spent` |
| `baseCoverageDecayRate` | `0.33` | `>= 0` | 1/s | Tăng làm lỗ mở sớm hơn sau khi `fuel` cạn |
| `holeNeighborDecayBoost` | `1.20` | `>= 0` | hệ số | Gia tốc rã dọc mép lỗ `gone` hiện hữu, tạo hiệu ứng màng tro rách mở rộng |

### 3.5 Biên cháy `frontIntensity` & 4 cường độ hiệu ứng
| Tham số | Mặc định | Miền hợp lệ | Đơn vị | Tác động khi tăng / giảm |
|---|---|---|---|---|
| `frontFuelWeight` / `frontGradientWeight` | `0.65` / `0.35` | `>= 0` | trọng số | Cân bằng giữa hoạt động phản ứng cục bộ và độ tương phản ranh giới 8 ô |
| `fireIntensityScale` | `1.0` | `>= 0` | hệ số | Nhân tuyến tính `fireIntensity` (chỉ có ở `flaming`) |
| `smokeIntensityScale` | `1.0` | `>= 0` | hệ số | Nhân tuyến tính `smokeIntensity` (đỉnh ở `smoldering`) |
| `glowIntensityScale` | `1.0` | `>= 0` | hệ số | Nhân tuyến tính `glowIntensity` đưa vào `maskMap.b` của `PaperMaterial` |
| `emberIntensityScale` | `0.06` | `>= 0` | hệ số | Giữ `emberIntensity` ở mức `~0.02..0.06` khớp `EmberEffect` TV3 (`maxRatePerM2 = 10000`, `capacity = 64`) |

---

## 4. Số liệu đo thực tế & ổn định theo độ phân giải lưới

Đo trên cùng kịch bản châm tâm mặc định (`u = 0.5, v = 0.5, radius = 0.012 m, power = 1, duration = 0.75 s`, `seed = 2026`, `dt = 1/60 s`) tại mốc **`t = 12.0 s`** (`720` bước):

| Độ phân giải | Thời gian CPU (`step`) | Bán kính lan (`r`) | Số nguồn `createSources` | $\sum A \cdot \text{cov} \cdot I_{\text{fire}}$ | Ước lượng khói TV3 (`2500/m²`) | Ước lượng tàn TV3 (`10000/m²`) |
|---|---|---|---|---|---|---|
| **`64 × 48`** (mặc định) | **0.867 ms/step** | `12.29 cm` | `1,895` | `0.00704 m²` | `26.0 hạt/s` | `5.7 hạt/s` |
| **`32 × 24`** (1/4 số ô) | **0.191 ms/step** | `10.89 cm` | `390` | `0.00607 m²` | `19.6 hạt/s` | `4.7 hạt/s` |

### Giá trị trung bình các cường độ theo `phase` trên `64 × 48` tại `t = 12.0 s`
| Phase | Số ô | `frontIntensity` | `fireIntensity` | `smokeIntensity` | `glowIntensity` | `emberIntensity` |
|---|---|---|---|---|---|---|
| `unburned` | `962` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |
| `heating` | `340` | `0.000` | `0.000` | `0.029` | `0.000` | `0.000` |
| `flaming` | `678` | `0.558` | `0.512` | `0.387` | `0.686` | `0.028` |
| `smoldering` | `553` | `0.429` | `0.000` | `0.521` | `0.612` | `0.019` |
| `cooling` | `324` | `0.000` | `0.000` | `0.145` | `0.208` | `0.000` |
| `gone` | `215` | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |

*Nhận xét kiểm chứng:* Khi tăng độ mịn lưới gấp 4 lần từ `32×24` lên `64×48`, bán kính cháy lan chỉ lệch ~11% và tổng tốc độ phát hạt khói/tàn không bị nhân 4 lần mà nằm gọn trong biên ổn định vật lý; tốc độ `step(1/60)` chỉ chiếm ~5.2% ngân sách khung hình 60 FPS (`16.67 ms`). Ở cuối lượt cháy (`t = 40 s`), các rìa nguội kịp ổn định về `spent` (`24` ô trên `64×48`, `9` ô trên `32×24`) với toàn bộ cường độ phát bằng `0`.

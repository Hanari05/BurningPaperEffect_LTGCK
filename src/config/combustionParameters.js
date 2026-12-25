/**
 * Tham số mặc định và kiểm tra hợp lệ cho mô hình cháy giấy (TV1).
 * Thuần JavaScript, không phụ thuộc Three.js. Xem docs/data-contract.md v2.0.0.
 */

export const IGNITION_LIMITS = Object.freeze({
  minRadius: 0,
  maxRadius: 0.1,    // mét trên mặt giấy
  minPower: 0,
  maxPower: 1,
  minDuration: 0,
  maxDuration: 5,    // giây mô phỏng
});

export const DEFAULT_IGNITION = Object.freeze({
  radius: 0.012,     // mét
  power: 1,          // [0, 1]
  duration: 0.75,    // giây mô phỏng
});

export const DEFAULT_COMBUSTION_PARAMETERS = Object.freeze({
  // Nguồn châm & giới hạn nhiệt ngoài
  ignitionHeatRate: 1.6,        // mức nhiệt quy ước / giây tại tâm nguồn khi power = 1
  maxExternalHeatRate: 2.4,     // trần tổng tốc độ cấp nhiệt từ nhiều nguồn ngoài lên 1 ô (/giây)
  maxActiveSources: 32,         // số nguồn nhiệt hoạt động đồng thời tối đa
  heatingThreshold: 0.05,       // ngưỡng nhiệt tối thiểu để chuyển unburned -> heating

  // Trường nhiễu tĩnh 2D fBM theo seed & độ mịn mặt nạ nhị phân
  noiseBaseFrequency: 6,        // tần số cơ sở trên miền UV [0, 1]
  noiseOctaves: 3,              // số tầng fBM (nguyên dương)
  conductivityJitter: 0.2,      // biên độ biến thiên độ dẫn nhiệt [1 - j, 1 + j]
  burnRateJitter: 0.18,         // biên độ biến thiên tốc độ phản ứng
  fragilityJitter: 0.25,        // biên độ biến thiên độ giòn màng than/tro
  maskSubdivision: 4,           // hệ số mịn của FinePaperMask mỗi trục (4 -> 256x192 cho 64x48)

  // Truyền nhiệt 8 ô & kiểm soát ổn định CFL
  thermalDiffusivity: 0.00009,  // hệ số khuếch tán nhiệt quy ước (m^2/s)
  ambientCoolingRate: 0.13,     // tốc độ thất thoát nhiệt ra môi trường (/giây)
  edgeCoolingBoost: 0.06,       // thất thoát nhiệt tăng thêm theo tỷ lệ lân cận hở (mép giấy/lỗ)
  cflLimit: 0.45,               // hệ số ổn định số tối đa mỗi substep nội bộ
  maxInternalSubsteps: 16,      // giới hạn substep khuếch tán trong 1 step(dt)

  // Tiền nhiệt phân, cháy khí (dFuel -> dGas -> dBurnGas) & oxy hóa than âm ỉ
  pyrolysisThreshold: 0.24,         // ngưỡng nhiệt bắt đầu nhiệt phân tạo khí & khói sớm
  pyrolysisMaxRate: 0.72,           // tốc độ phân hủy fuel cực đại tại heat = 1 (/giây)
  pyrolysisEndotherm: 0.12,         // chi phí thu nhiệt trên mỗi đơn vị fuel nhiệt phân
  ignitionThreshold: 0.40,          // ngưỡng nhiệt bén lửa (cần mồi hoặc lửa kề)
  flameExtinctionThreshold: 0.34,   // ngưỡng duy trì ngọn lửa (hysteresis)
  flameIgnitionGasRate: 0.03,       // tốc độ sinh khí tối thiểu để bén lửa (/giây)
  flameExtinctionGasRate: 0.008,    // tốc độ sinh khí tối thiểu để duy trì lửa (/giây)
  gasHeatRelease: 9.62,             // nhiệt phản hồi trên mỗi đơn vị khí thực sự cháy (Qgas)
  smolderThreshold: 0.22,           // ngưỡng nhiệt bắt đầu oxy hóa than âm ỉ
  smolderExtinctionThreshold: 0.16, // ngưỡng duy trì âm ỉ (hysteresis)
  charSmolderRate: 0.22,            // tốc độ oxy hóa char cực đại khi âm ỉ (/giây)
  charYield: 0.5,                   // tỷ lệ fuel chuyển thành char
  directAshYield: 0.05,             // tỷ lệ nhỏ fuel chuyển trực tiếp thành ash
  ashYield: 0.6,                    // tỷ lệ char chuyển thành ash khi âm ỉ
  smolderHeatRelease: 1.25,         // nhiệt phản hồi trên mỗi đơn vị char oxy hóa (Qchar)

  // Suy giảm coverage có độ trễ & tạo lỗ thủng gone
  coverageDecayFuelCeiling: 0.15, // dưới mức fuel này lớp than/tro bắt đầu suy yếu
  collapseHeatThreshold: 0.56,    // chỉ rã dần coverage khi nhiệt vượt ngưỡng này; nguội hơn giữ lại tro spent
  baseCoverageDecayRate: 0.30,    // tốc độ giảm coverage cơ sở (/giây)
  holeNeighborDecayBoost: 1.2,    // hệ số tăng tốc rã khi kề ô gone

  // Biên cháy & chuẩn hóa cường độ hiệu ứng (căn chỉnh theo TV2 & TV3)
  frontFuelWeight: 0.65,
  frontGradientWeight: 0.35,
  fireIntensityScale: 1,
  smokeIntensityScale: 1,
  glowIntensityScale: 1,
  emberIntensityScale: 0.06,      // khớp EmberEffect TV3 (maxRatePerM2=10000, capacity=64)
  intensityDeadband: 0.004,       // chặn dư lượng nhỏ (< ~1/255) về đúng 0
});

function assertPositiveFinite(value, name) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Tham số ${name} phải là số hữu hạn > 0`);
  }
}

function assertNonNegativeFinite(value, name) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Tham số ${name} phải là số hữu hạn >= 0`);
  }
}

function assertUnitInterval(value, name) {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`Tham số ${name} phải thuộc [0, 1]`);
  }
}

function assertPositiveInteger(value, name) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`Tham số ${name} phải là số nguyên dương`);
  }
}

/**
 * Hợp nhất tham số tùy chỉnh với mặc định và kiểm tra hợp lệ toàn bộ miền giá trị.
 * @param {Partial<typeof DEFAULT_COMBUSTION_PARAMETERS>} [overrides]
 */
export function createCombustionParameters(overrides = {}) {
  if (overrides === null || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new TypeError('parameters phải là đối tượng cấu hình');
  }
  const merged = { ...DEFAULT_COMBUSTION_PARAMETERS, ...overrides };

  assertPositiveFinite(merged.ignitionHeatRate, 'ignitionHeatRate');
  assertPositiveFinite(merged.maxExternalHeatRate, 'maxExternalHeatRate');
  assertPositiveInteger(merged.maxActiveSources, 'maxActiveSources');
  assertUnitInterval(merged.heatingThreshold, 'heatingThreshold');

  assertPositiveFinite(merged.noiseBaseFrequency, 'noiseBaseFrequency');
  assertPositiveInteger(merged.noiseOctaves, 'noiseOctaves');
  for (const key of ['conductivityJitter', 'burnRateJitter', 'fragilityJitter']) {
    if (!Number.isFinite(merged[key]) || merged[key] < 0 || merged[key] >= 1) {
      throw new RangeError(`Tham số ${key} phải thuộc [0, 1)`);
    }
  }
  if (!Number.isInteger(merged.maskSubdivision) || merged.maskSubdivision < 1 || merged.maskSubdivision > 8) {
    throw new RangeError('Tham số maskSubdivision phải là số nguyên trong [1, 8]');
  }

  assertNonNegativeFinite(merged.thermalDiffusivity, 'thermalDiffusivity');
  assertNonNegativeFinite(merged.ambientCoolingRate, 'ambientCoolingRate');
  assertNonNegativeFinite(merged.edgeCoolingBoost, 'edgeCoolingBoost');
  if (!Number.isFinite(merged.cflLimit) || merged.cflLimit <= 0 || merged.cflLimit > 0.5) {
    throw new RangeError('Tham số cflLimit phải thuộc (0, 0.5]');
  }
  assertPositiveInteger(merged.maxInternalSubsteps, 'maxInternalSubsteps');

  for (const key of [
    'pyrolysisThreshold',
    'ignitionThreshold',
    'flameExtinctionThreshold',
    'smolderThreshold',
    'smolderExtinctionThreshold',
  ]) {
    assertUnitInterval(merged[key], key);
  }
  if (!(merged.heatingThreshold < merged.pyrolysisThreshold
    && merged.pyrolysisThreshold < merged.ignitionThreshold)) {
    throw new RangeError('Cần thỏa mãn heatingThreshold < pyrolysisThreshold < ignitionThreshold');
  }
  if (!(merged.heatingThreshold < merged.smolderExtinctionThreshold
    && merged.smolderExtinctionThreshold < merged.smolderThreshold
    && merged.smolderThreshold < merged.flameExtinctionThreshold
    && merged.flameExtinctionThreshold < merged.ignitionThreshold)) {
    throw new RangeError(
      'Cần thỏa mãn heatingThreshold < smolderExtinctionThreshold < smolderThreshold < flameExtinctionThreshold < ignitionThreshold',
    );
  }

  assertPositiveFinite(merged.pyrolysisMaxRate, 'pyrolysisMaxRate');
  assertNonNegativeFinite(merged.pyrolysisEndotherm, 'pyrolysisEndotherm');
  assertNonNegativeFinite(merged.flameIgnitionGasRate, 'flameIgnitionGasRate');
  assertNonNegativeFinite(merged.flameExtinctionGasRate, 'flameExtinctionGasRate');
  if (merged.flameExtinctionGasRate > merged.flameIgnitionGasRate) {
    throw new RangeError('flameExtinctionGasRate không được lớn hơn flameIgnitionGasRate');
  }
  assertNonNegativeFinite(merged.gasHeatRelease, 'gasHeatRelease');
  assertNonNegativeFinite(merged.charSmolderRate, 'charSmolderRate');
  assertUnitInterval(merged.charYield, 'charYield');
  assertUnitInterval(merged.directAshYield, 'directAshYield');
  if (merged.charYield + merged.directAshYield >= 1 - 1e-6) {
    throw new RangeError('Tổng charYield + directAshYield phải nhỏ hơn 1 để có phần khí cháy');
  }
  assertUnitInterval(merged.ashYield, 'ashYield');
  assertNonNegativeFinite(merged.smolderHeatRelease, 'smolderHeatRelease');

  assertUnitInterval(merged.coverageDecayFuelCeiling, 'coverageDecayFuelCeiling');
  assertUnitInterval(merged.collapseHeatThreshold, 'collapseHeatThreshold');
  assertNonNegativeFinite(merged.baseCoverageDecayRate, 'baseCoverageDecayRate');
  assertNonNegativeFinite(merged.holeNeighborDecayBoost, 'holeNeighborDecayBoost');

  assertNonNegativeFinite(merged.frontFuelWeight, 'frontFuelWeight');
  assertNonNegativeFinite(merged.frontGradientWeight, 'frontGradientWeight');
  assertNonNegativeFinite(merged.fireIntensityScale, 'fireIntensityScale');
  assertNonNegativeFinite(merged.smokeIntensityScale, 'smokeIntensityScale');
  assertNonNegativeFinite(merged.glowIntensityScale, 'glowIntensityScale');
  assertNonNegativeFinite(merged.emberIntensityScale, 'emberIntensityScale');
  if (!Number.isFinite(merged.intensityDeadband) || merged.intensityDeadband < 0 || merged.intensityDeadband > 0.1) {
    throw new RangeError('Tham số intensityDeadband phải thuộc [0, 0.1]');
  }

  return Object.freeze(merged);
}

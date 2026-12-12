import { CONTRACT_VERSION, DEFAULT_RUNTIME, DEFAULT_SURFACE } from '../config/defaults.js';
import {
  DEFAULT_IGNITION,
  IGNITION_LIMITS,
  createCombustionParameters,
} from '../config/combustionParameters.js';
import {
  COVERAGE_CUTOFF_BYTE,
  MATERIAL_EPSILON,
  cellIdAtUV,
  coverageByte,
} from '../shared/paperRules.js';
import { BurnGrid, PHASE_INDEX } from './BurnGrid.js';

// 8 lân cận Moore phẳng (không cấp phát tuple/destructuring trong vòng lặp nóng).
const NEIGHBOR_DC = new Int8Array([-1, 1, 0, 0, -1, 1, -1, 1]);
const NEIGHBOR_DR = new Int8Array([0, 0, -1, 1, -1, -1, 1, 1]);
const NEIGHBOR_WI = new Int8Array([0, 0, 1, 1, 2, 2, 2, 2]);

const isPresentCoverage = coverage => coverageByte(coverage) > COVERAGE_CUTOFF_BYTE;
const clampUnit = value => (value <= 0 ? 0 : (value >= 1 ? 1 : value));

function validateSeed(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('seed phải là số nguyên không dấu uint32 trong [0, 4294967295]');
  }
  return seed;
}

function validateSurface(surface) {
  if (!surface || typeof surface !== 'object' || Array.isArray(surface)) {
    throw new TypeError('surface phải là đối tượng SurfaceConfig hợp lệ');
  }
  if (surface.id !== 'paper-sheet') {
    throw new RangeError('surface.id phải bằng "paper-sheet"');
  }
  for (const key of ['length', 'width', 'height']) {
    if (!Number.isFinite(surface[key]) || surface[key] <= 0) {
      throw new RangeError(`surface.${key} phải là số hữu hạn > 0`);
    }
  }
  for (const key of ['cols', 'rows']) {
    if (!Number.isInteger(surface[key]) || surface[key] <= 0) {
      throw new RangeError(`surface.${key} phải là số nguyên dương`);
    }
  }
  return Object.freeze({
    id: surface.id,
    length: surface.length,
    width: surface.width,
    height: surface.height,
    cols: surface.cols,
    rows: surface.rows,
  });
}

function validateIgnitionRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    throw new TypeError('Yêu cầu châm lửa phải là đối tượng IgnitionRequest');
  }
  const {
    u,
    v,
    radius = DEFAULT_IGNITION.radius,
    power = DEFAULT_IGNITION.power,
    duration = DEFAULT_IGNITION.duration,
  } = request;

  if (!Number.isFinite(u) || u < 0 || u > 1 || !Number.isFinite(v) || v < 0 || v > 1) {
    throw new RangeError('u và v phải thuộc [0, 1]');
  }
  if (!Number.isFinite(radius) || radius <= IGNITION_LIMITS.minRadius || radius > IGNITION_LIMITS.maxRadius) {
    throw new RangeError(`radius phải thuộc (${IGNITION_LIMITS.minRadius}, ${IGNITION_LIMITS.maxRadius}] mét`);
  }
  if (!Number.isFinite(power) || power < IGNITION_LIMITS.minPower || power > IGNITION_LIMITS.maxPower) {
    throw new RangeError(`power phải thuộc [${IGNITION_LIMITS.minPower}, ${IGNITION_LIMITS.maxPower}]`);
  }
  if (!Number.isFinite(duration) || duration <= IGNITION_LIMITS.minDuration || duration > IGNITION_LIMITS.maxDuration) {
    throw new RangeError(`duration phải thuộc (${IGNITION_LIMITS.minDuration}, ${IGNITION_LIMITS.maxDuration}] giây`);
  }

  return { u, v, radius, power, duration };
}

/**
 * Mô hình cháy lan và mất vật liệu trên tờ giấy phẳng (TV1).
 * Thuần JavaScript, đồng bộ, không phụ thuộc Three.js. Tuân thủ hợp đồng dữ liệu v2.0.0.
 */
export class CombustionModel {
  /**
   * @param {{
   *   surface?: import('../shared/contracts.js').SurfaceConfig,
   *   seed?: number,
   *   parameters?: Partial<import('../config/combustionParameters.js').DEFAULT_COMBUSTION_PARAMETERS>
   * }} [options]
   */
  constructor({
    surface = DEFAULT_SURFACE,
    seed = DEFAULT_RUNTIME.seed,
    parameters = {},
  } = {}) {
    this.surface = validateSurface(surface);
    this.seed = validateSeed(seed);
    this.parameters = createCombustionParameters(parameters);

    this.grid = new BurnGrid({
      surface: this.surface,
      seed: this.seed,
      parameters: this.parameters,
    });

    this.activeSources = [];
    this.simTime = 0;
    this.revision = 0;
    this.disposed = false;
    this._externalHeatBuffer = new Float32Array(this.grid.cellCount);

    /** @type {import('../shared/contracts.js').SimulationSnapshot} */
    this.snapshot = {
      contractVersion: CONTRACT_VERSION,
      seed: this.seed,
      revision: this.revision,
      simTime: this.simTime,
      surface: this.surface,
      cells: this.grid.snapshotCells,
    };
  }

  _assertNotDisposed() {
    if (this.disposed) {
      throw new Error('CombustionModel đã bị dispose, không thể sử dụng tiếp');
    }
  }

  /**
   * Đăng ký một nguồn nhiệt có thời hạn tại tọa độ UV trên mặt giấy.
   * Không tự chạy step hoặc ép đổi phase ngay.
   * @param {import('../shared/contracts.js').IgnitionRequest} request
   * @returns {import('../shared/contracts.js').IgnitionResult}
   */
  ignite(request) {
    this._assertNotDisposed();
    const { u, v, radius, power, duration } = validateIgnitionRequest(request);
    const cellId = cellIdAtUV(this.surface, u, v);

    if (!this.grid.isPresent(cellId)) {
      return { accepted: false, reason: 'hole' };
    }
    if (!this.grid.canIgnite(cellId)) {
      return { accepted: false, reason: 'no-fuel' };
    }

    if (this.activeSources.length >= this.parameters.maxActiveSources) {
      this.activeSources.shift();
    }
    this.activeSources.push({
      u,
      v,
      cellId,
      radius,
      power,
      remainingDuration: duration,
    });

    return { accepted: true, reason: 'accepted' };
  }

  /**
   * Áp dụng nhiệt từ các nguồn châm đang hoạt động và giảm duration theo dt mô phỏng.
   * Nhiều nguồn đồng thời được giới hạn tổng tốc độ cấp nhiệt bởi maxExternalHeatRate.
   * @param {number} dt
   */
  _applyExternalHeatSources(dt) {
    if (this.activeSources.length === 0) return;

    const { cols, rows, length, width } = this.surface;
    const { ignitionHeatRate, maxExternalHeatRate } = this.parameters;
    const grid = this.grid;
    const buffer = this._externalHeatBuffer;
    buffer.fill(0);

    const remainingSources = [];

    for (let i = 0; i < this.activeSources.length; i += 1) {
      const source = this.activeSources[i];
      const activeDt = Math.min(dt, source.remainingDuration);

      if (activeDt > 0 && source.power > 0) {
        const radiusU = source.radius / length;
        const radiusV = source.radius / width;
        const minCol = Math.max(0, Math.floor((source.u - radiusU) * cols));
        const maxCol = Math.min(cols - 1, Math.floor((source.u + radiusU) * cols));
        const minRow = Math.max(0, Math.floor((source.v - radiusV) * rows));
        const maxRow = Math.min(rows - 1, Math.floor((source.v + radiusV) * rows));

        let affectedAny = false;
        const baseHeat = source.power * ignitionHeatRate * activeDt;

        for (let row = minRow; row <= maxRow; row += 1) {
          const rowOffset = row * cols;
          for (let col = minCol; col <= maxCol; col += 1) {
            const id = rowOffset + col;
            if (!grid.isPresent(id)) continue;

            const dx = (grid.uCoords[id] - source.u) * length;
            const dz = (grid.vCoords[id] - source.v) * width;
            const dist = Math.hypot(dx, dz);
            if (dist < source.radius) {
              const ratio = dist / source.radius;
              const weight = 1 - ratio * ratio;
              buffer[id] += baseHeat * weight;
              affectedAny = true;
            }
          }
        }

        // Nếu radius nhỏ hơn kích thước ô, đảm bảo vẫn tác động tối thiểu lên ô được chọn còn cháy được.
        if (!affectedAny && grid.canIgnite(source.cellId)) {
          buffer[source.cellId] += baseHeat;
        }
      }

      source.remainingDuration -= dt;
      if (source.remainingDuration > 1e-12) {
        remainingSources.push(source);
      }
    }

    this.activeSources = remainingSources;

    const maxDelta = maxExternalHeatRate * dt;
    for (let id = 0; id < grid.cellCount; id += 1) {
      const deltaHeat = buffer[id];
      if (deltaHeat <= 0 || !grid.isPresent(id)) continue;
      grid.heat[id] = Math.min(1, grid.heat[id] + Math.min(maxDelta, deltaHeat));
    }
  }

  /**
   * Truyền nhiệt 8 ô đẳng hướng (double-buffer + tự chia substep CFL) và thất thoát nhiệt.
   * Không truyền nhiệt qua ô gone hoặc nối vòng biên giấy.
   * @param {number} dt
   */
  _diffuseAndCoolHeat(dt) {
    const grid = this.grid;
    const { cols, rows, coverage, conductivityFactor } = grid;
    const {
      thermalDiffusivity,
      ambientCoolingRate,
      edgeCoolingBoost,
      conductivityJitter,
      cflLimit,
      maxInternalSubsteps,
    } = this.parameters;

    const weights = [grid.weightX, grid.weightZ, grid.weightDiag];
    const maxStability = thermalDiffusivity * (1 + conductivityJitter) * grid.maxWeightSum * dt;
    const substeps = Math.min(
      maxInternalSubsteps,
      Math.max(1, Math.ceil(maxStability / cflLimit)),
    );
    const subDt = dt / substeps;

    for (let stepIdx = 0; stepIdx < substeps; stepIdx += 1) {
      const heat = grid.heat;
      const nextHeat = grid.nextHeat;

      for (let row = 0; row < rows; row += 1) {
        const rowOffset = row * cols;
        for (let col = 0; col < cols; col += 1) {
          const id = rowOffset + col;
          if (!isPresentCoverage(coverage[id])) {
            nextHeat[id] = 0;
            continue;
          }

          const h = heat[id];
          const condSelf = conductivityFactor[id];
          let flux = 0;
          let openNeighbors = 0;

          for (let n = 0; n < 8; n += 1) {
            const nc = col + NEIGHBOR_DC[n];
            const nr = row + NEIGHBOR_DR[n];
            if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) {
              openNeighbors += 1;
              continue;
            }
            const nid = nr * cols + nc;
            if (!isPresentCoverage(coverage[nid])) {
              openNeighbors += 1;
              continue;
            }
            flux += 0.5 * (condSelf + conductivityFactor[nid]) * weights[NEIGHBOR_WI[n]] * (heat[nid] - h);
          }

          const cooling = ambientCoolingRate + edgeCoolingBoost * (openNeighbors * 0.125);
          const updated = h + (thermalDiffusivity * flux - cooling * h) * subDt;
          nextHeat[id] = updated <= 0 ? 0 : (updated >= 1 ? 1 : updated);
        }
      }

      grid.swapHeatBuffers();
    }
  }

  /**
   * Phản ứng 2 pha (flaming: fuel -> char + ash; smoldering: char -> ash),
   * suy giảm coverage đơn điệu có độ trễ và phân loại 7 phase với hysteresis.
   * @param {number} dt
   */
  _updateReactionsAndCoverage(dt) {
    const grid = this.grid;
    const {
      cols,
      rows,
      heat,
      fuel,
      char,
      ash,
      coverage,
      phaseIndex,
      burnRateFactor,
      ashFragility,
      holeNeighbors,
    } = grid;
    const {
      heatingThreshold,
      ignitionThreshold,
      flameExtinctionThreshold,
      smolderThreshold,
      smolderExtinctionThreshold,
      fuelBurnRate,
      charSmolderRate,
      charYield,
      directAshYield,
      ashYield,
      flameHeatRelease,
      smolderHeatRelease,
      coverageDecayFuelCeiling,
      collapseHeatThreshold,
      baseCoverageDecayRate,
      holeNeighborDecayBoost,
    } = this.parameters;

    // Ghi nhận số lân cận đã thành lỗ (gone) trước khi giảm coverage để tránh lệch hướng duyệt.
    for (let row = 0; row < rows; row += 1) {
      const rowOffset = row * cols;
      for (let col = 0; col < cols; col += 1) {
        const id = rowOffset + col;
        if (!isPresentCoverage(coverage[id])) {
          holeNeighbors[id] = 0;
          continue;
        }
        let holes = 0;
        for (let n = 0; n < 8; n += 1) {
          const nc = col + NEIGHBOR_DC[n];
          const nr = row + NEIGHBOR_DR[n];
          if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && !isPresentCoverage(coverage[nr * cols + nc])) {
            holes += 1;
          }
        }
        holeNeighbors[id] = holes;
      }
    }

    const flameSpan = 1 - flameExtinctionThreshold;
    const collapseSpan = 1 - collapseHeatThreshold;

    for (let id = 0; id < grid.cellCount; id += 1) {
      let cov = coverage[id];
      if (!isPresentCoverage(cov)) {
        phaseIndex[id] = PHASE_INDEX.gone;
        continue;
      }

      let h = heat[id];
      let f = fuel[id];
      let c = char[id];
      let a = ash[id];
      const prevPhase = phaseIndex[id];

      const isFlaming = f > MATERIAL_EPSILON && (
        prevPhase === PHASE_INDEX.flaming ? h >= flameExtinctionThreshold : h >= ignitionThreshold
      );
      const isSmoldering = !isFlaming && c > MATERIAL_EPSILON && (
        prevPhase === PHASE_INDEX.smoldering ? h >= smolderExtinctionThreshold : h >= smolderThreshold
      );

      if (isFlaming) {
        const heatFactor = 0.5 + 0.5 * Math.min(1, Math.max(0, (h - flameExtinctionThreshold) / flameSpan));
        const df = Math.min(f, fuelBurnRate * burnRateFactor[id] * heatFactor * dt);
        f -= df;
        if (f < MATERIAL_EPSILON) f = 0;
        c += df * charYield;
        a += df * directAshYield;
        h = Math.min(1, h + df * flameHeatRelease);
      } else if (isSmoldering) {
        const dc = Math.min(c, charSmolderRate * burnRateFactor[id] * dt);
        c -= dc;
        if (c < MATERIAL_EPSILON) c = 0;
        a += dc * ashYield;
        h = Math.min(1, h + dc * smolderHeatRelease);
      }

      if (f <= coverageDecayFuelCeiling && h > collapseHeatThreshold) {
        const fuelDepletion = coverageDecayFuelCeiling > 0 ? 1 - f / coverageDecayFuelCeiling : 1;
        const depletion = fuelDepletion * (0.35 + 0.65 * (1 - Math.min(1, c)));
        const heatDrive = (h - collapseHeatThreshold) / collapseSpan;
        const neighborBoost = 1 + holeNeighborDecayBoost * (holeNeighbors[id] * 0.125);
        const dCov = baseCoverageDecayRate * ashFragility[id] * neighborBoost
          * depletion * (0.4 + 0.6 * heatDrive) * dt;
        cov = Math.max(0, Math.min(cov, cov - dCov));
      }

      heat[id] = h;
      fuel[id] = f;
      char[id] = c;
      ash[id] = a;
      coverage[id] = cov;

      if (!isPresentCoverage(cov)) {
        phaseIndex[id] = PHASE_INDEX.gone;
      } else if (f > MATERIAL_EPSILON && (isFlaming ? h >= flameExtinctionThreshold : h >= ignitionThreshold)) {
        phaseIndex[id] = PHASE_INDEX.flaming;
      } else if (c > MATERIAL_EPSILON && (isSmoldering ? h >= smolderExtinctionThreshold : h >= smolderThreshold)) {
        phaseIndex[id] = PHASE_INDEX.smoldering;
      } else if (h >= heatingThreshold) {
        phaseIndex[id] = (c + a > MATERIAL_EPSILON || f < 1 - 1e-4)
          ? PHASE_INDEX.cooling
          : PHASE_INDEX.heating;
      } else if (f + c <= MATERIAL_EPSILON) {
        phaseIndex[id] = PHASE_INDEX.spent;
      } else {
        phaseIndex[id] = (c + a > MATERIAL_EPSILON || f < 1 - 1e-4)
          ? PHASE_INDEX.cooling
          : PHASE_INDEX.unburned;
      }
    }
  }

  /**
   * Tính frontIntensity và 4 cường độ hiệu ứng (chưa nhân coverage) khớp từng phase.
   * Mép giấy nguyên, lạnh luôn = 0; smoldering luôn có fireIntensity = 0.
   */
  _updateFrontAndIntensities() {
    const grid = this.grid;
    const {
      cols,
      rows,
      heat,
      fuel,
      char,
      coverage,
      phaseIndex,
      frontIntensity,
      fireIntensity,
      smokeIntensity,
      glowIntensity,
      emberIntensity,
    } = grid;
    const {
      heatingThreshold,
      ignitionThreshold,
      flameExtinctionThreshold,
      smolderExtinctionThreshold,
      charYield,
      frontFuelWeight,
      frontGradientWeight,
      fireIntensityScale,
      smokeIntensityScale,
      glowIntensityScale,
      emberIntensityScale,
    } = this.parameters;

    const warmSpan = ignitionThreshold - heatingThreshold;
    const coolSpan = 1 - heatingThreshold;
    const flameSpan = 1 - flameExtinctionThreshold;
    const smolderSpan = 1 - smolderExtinctionThreshold;
    const charRef = Math.max(0.15, 0.8 * charYield);

    for (let row = 0; row < rows; row += 1) {
      const rowOffset = row * cols;
      for (let col = 0; col < cols; col += 1) {
        const id = rowOffset + col;
        const phase = phaseIndex[id];

        if (phase === PHASE_INDEX.gone || phase === PHASE_INDEX.unburned || phase === PHASE_INDEX.spent) {
          frontIntensity[id] = 0;
          fireIntensity[id] = 0;
          smokeIntensity[id] = 0;
          glowIntensity[id] = 0;
          emberIntensity[id] = 0;
          continue;
        }

        const h = heat[id];

        if (phase === PHASE_INDEX.heating) {
          const warmth = clampUnit((h - heatingThreshold) / warmSpan);
          frontIntensity[id] = 0;
          fireIntensity[id] = 0;
          smokeIntensity[id] = clampUnit(0.08 * warmth * smokeIntensityScale);
          glowIntensity[id] = 0;
          emberIntensity[id] = 0;
          continue;
        }

        if (phase === PHASE_INDEX.cooling) {
          const coolDrive = clampUnit((h - heatingThreshold) / coolSpan);
          frontIntensity[id] = 0;
          fireIntensity[id] = 0;
          smokeIntensity[id] = clampUnit(0.18 * coolDrive * smokeIntensityScale);
          glowIntensity[id] = clampUnit(0.32 * coolDrive * coolDrive * glowIntensityScale);
          emberIntensity[id] = 0;
          continue;
        }

        // Các ô thuộc vùng biên đang hoạt động: flaming hoặc smoldering.
        const f = fuel[id];
        let contrast = 0;
        for (let n = 0; n < 8; n += 1) {
          const nc = col + NEIGHBOR_DC[n];
          const nr = row + NEIGHBOR_DR[n];
          if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
          const nid = nr * cols + nc;
          if (!isPresentCoverage(coverage[nid])) {
            contrast = 1;
            break;
          }
          const df = Math.abs(f - fuel[nid]);
          const dh = Math.abs(h - heat[nid]);
          const localContrast = df > dh ? df : dh;
          if (localContrast > contrast) contrast = localContrast;
        }

        if (phase === PHASE_INDEX.flaming) {
          const heatNorm = clampUnit((h - flameExtinctionThreshold) / flameSpan);
          const activity = clampUnit((0.45 + 0.55 * heatNorm) * Math.pow(f, 0.35));
          const front = clampUnit(frontFuelWeight * activity + frontGradientWeight * contrast);
          frontIntensity[id] = front;
          fireIntensity[id] = clampUnit(front * (0.45 + 0.55 * heatNorm) * fireIntensityScale);
          smokeIntensity[id] = clampUnit((0.22 + 0.30 * front) * smokeIntensityScale);
          glowIntensity[id] = clampUnit((0.40 + 0.60 * front) * (0.55 + 0.45 * heatNorm) * glowIntensityScale);
          emberIntensity[id] = clampUnit(front * heatNorm * emberIntensityScale);
        } else {
          // smoldering: fireIntensity bắt buộc = 0, khói và glow rõ rệt.
          const heatNorm = clampUnit((h - smolderExtinctionThreshold) / smolderSpan);
          const activity = clampUnit((0.35 + 0.65 * heatNorm) * Math.min(1, char[id] / charRef));
          const front = clampUnit(frontFuelWeight * activity + frontGradientWeight * contrast);
          frontIntensity[id] = front;
          fireIntensity[id] = 0;
          smokeIntensity[id] = clampUnit((0.35 + 0.40 * front) * smokeIntensityScale);
          glowIntensity[id] = clampUnit((0.35 + 0.65 * front) * (0.40 + 0.60 * heatNorm) * glowIntensityScale);
          emberIntensity[id] = clampUnit(0.75 * front * heatNorm * emberIntensityScale);
        }
      }
    }
  }

  /**
   * Tiến mô phỏng thêm dt giây đồng bộ và cập nhật snapshot.
   * @param {number} dt giây mô phỏng (> 0)
   */
  step(dt) {
    this._assertNotDisposed();
    if (!Number.isFinite(dt) || dt <= 0) {
      throw new RangeError('dt phải là số hữu hạn > 0');
    }

    this.simTime += dt;
    this.revision += 1;

    this._applyExternalHeatSources(dt);
    this._diffuseAndCoolHeat(dt);
    this._updateReactionsAndCoverage(dt);
    this._updateFrontAndIntensities();

    this.snapshot.simTime = this.simTime;
    this.snapshot.revision = this.revision;
    this.grid.syncSnapshotCells();
  }

  /**
   * Trả về view SimulationSnapshot thuộc quyền sở hữu của TV1 (bên nhận chỉ đọc).
   * @returns {import('../shared/contracts.js').SimulationSnapshot}
   */
  getSnapshot() {
    this._assertNotDisposed();
    return this.snapshot;
  }

  /**
   * Khôi phục toàn bộ giấy về nguyên vẹn, xóa các nguồn nhiệt và đặt lại simTime/revision về 0.
   * @param {{ seed?: number }} [options]
   */
  reset({ seed } = {}) {
    this._assertNotDisposed();
    if (seed !== undefined) {
      this.seed = validateSeed(seed);
    }

    this.activeSources.length = 0;
    this.simTime = 0;
    this.revision = 0;
    this.grid.reset(this.seed);

    this.snapshot.seed = this.seed;
    this.snapshot.revision = 0;
    this.snapshot.simTime = 0;
  }

  /**
   * Giải phóng tài nguyên của mô-đun; gọi lặp lại an toàn không phát sinh lỗi.
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.activeSources.length = 0;
    this._externalHeatBuffer = null;
    this.grid.dispose();
    this.snapshot = null;
  }
}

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
import { FinePaperMask } from '../shared/fineMask.js';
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
    this.fineMask = new FinePaperMask({
      cols: this.surface.cols,
      rows: this.surface.rows,
      seed: this.seed,
      subdivision: this.parameters.maskSubdivision,
    });

    this.activeSources = [];
    this.simTime = 0;
    this.revision = 0;
    this.lastSubsteps = 1;
    this._hasPendingActivity = false;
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
      fineMask: this.fineMask.getView(),
    };
  }

  _assertNotDisposed() {
    if (this.disposed) {
      throw new Error('CombustionModel đã bị dispose, không thể sử dụng tiếp');
    }
  }

  /**
   * Trả về true nếu mô hình còn nguồn châm ngoài, ô đang phản ứng/nguội hoặc khả năng tự bén tiếp.
   */
  hasPendingActivity() {
    this._assertNotDisposed();
    return this._hasPendingActivity;
  }

  /**
   * Đăng ký nguồn nhiệt có thời hạn tại (u, v). Trả 'hole' ngay nếu UV rơi vào lỗ hoặc phần thủng mịn.
   */
  ignite(request) {
    this._assertNotDisposed();
    const { u, v, radius, power, duration } = validateIgnitionRequest(request);
    const cellId = cellIdAtUV(this.surface, u, v);

    if (!this.grid.isPresent(cellId) || !this.fineMask.isPresentAtUV(u, v)) {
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
    this._hasPendingActivity = true;

    return { accepted: true, reason: 'accepted' };
  }

  /**
   * Cấp nhiệt từ các nguồn châm theo phần thời gian còn lại, giới hạn tổng nhiệt và đánh dấu externallyHeated.
   */
  _applyExternalHeatSources(dt) {
    const grid = this.grid;
    const { externallyHeated } = grid;
    externallyHeated.fill(0);
    if (this.activeSources.length === 0) return;

    const { cols, rows, length, width } = this.surface;
    const { ignitionHeatRate, maxExternalHeatRate } = this.parameters;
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
              buffer[id] += baseHeat * (1 - ratio * ratio);
              affectedAny = true;
            }
          }
        }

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
      externallyHeated[id] = 1;
    }
  }

  /**
   * Truyền nhiệt 8 ô đẳng hướng (double-buffer + tự chia substep CFL) và thất thoát nhiệt.
   * Chặn đường dẫn qua ô gone, kể cả đường chéo khi cả hai ô cạnh kề đều là gone.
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
    this.lastSubsteps = substeps;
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
            const dc = NEIGHBOR_DC[n];
            const dr = NEIGHBOR_DR[n];
            const nc = col + dc;
            const nr = row + dr;
            if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) {
              openNeighbors += 1;
              continue;
            }
            const nid = nr * cols + nc;
            if (!isPresentCoverage(coverage[nid])) {
              openNeighbors += 1;
              continue;
            }
            // Chặn cầu chéo khi cả hai ô cạnh kề đều đã mất vật liệu.
            if (n >= 4
              && !isPresentCoverage(coverage[rowOffset + nc])
              && !isPresentCoverage(coverage[nr * cols + col])) {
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
   * Tiền nhiệt phân (dFuel -> dGas/dChar/dAsh), cháy khí có mồi (dBurnGas), oxy hóa than (dChar),
   * suy giảm coverage có độ trễ, đồng bộ FinePaperMask và phân loại 7 phase.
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
      prevPhase,
      burnRateFactor,
      ashFragility,
      holeNeighbors,
      externallyHeated,
      pyrolysisRate: pyrolysisRateOut,
      burnGasRate: burnGasRateOut,
      charOxidationRate: charOxidationRateOut,
    } = grid;
    const {
      heatingThreshold,
      pyrolysisThreshold,
      pyrolysisMaxRate,
      pyrolysisEndotherm,
      ignitionThreshold,
      flameExtinctionThreshold,
      flameIgnitionGasRate,
      flameExtinctionGasRate,
      gasHeatRelease,
      smolderThreshold,
      smolderExtinctionThreshold,
      charSmolderRate,
      charYield,
      directAshYield,
      ashYield,
      smolderHeatRelease,
      coverageDecayFuelCeiling,
      collapseHeatThreshold,
      baseCoverageDecayRate,
      holeNeighborDecayBoost,
    } = this.parameters;

    // Chụp trạng thái pha bước trước và đếm lỗ lân cận đồng thời để tránh lệch hướng duyệt.
    for (let row = 0; row < rows; row += 1) {
      const rowOffset = row * cols;
      for (let col = 0; col < cols; col += 1) {
        const id = rowOffset + col;
        prevPhase[id] = phaseIndex[id];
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

    const gasYield = 1 - charYield - directAshYield;
    const pyroSpan = 1 - pyrolysisThreshold;
    const flameSpan = 1 - flameExtinctionThreshold;
    const smolderSpan = 1 - smolderExtinctionThreshold;
    const collapseSpan = 1 - collapseHeatThreshold;
    const invDt = 1 / dt;

    for (let row = 0; row < rows; row += 1) {
      const rowOffset = row * cols;
      for (let col = 0; col < cols; col += 1) {
        const id = rowOffset + col;
        let cov = coverage[id];
        if (!isPresentCoverage(cov)) {
          pyrolysisRateOut[id] = 0;
          burnGasRateOut[id] = 0;
          charOxidationRateOut[id] = 0;
          phaseIndex[id] = PHASE_INDEX.gone;
          continue;
        }

        let h = heat[id];
        let f = fuel[id];
        let c = char[id];
        let a = ash[id];
        const prev = prevPhase[id];
        const wasFlaming = prev === PHASE_INDEX.flaming;
        const wasSmoldering = prev === PHASE_INDEX.smoldering;
        const rateFactor = burnRateFactor[id];

        // 1. Tiền nhiệt phân: bắt đầu tăng mượt theo nhiệt trước ngưỡng bén lửa.
        let dFuel = 0;
        if (f > MATERIAL_EPSILON && h > pyrolysisThreshold) {
          const pyroDrive = (h - pyrolysisThreshold) / pyroSpan;
          const pyroRate = pyrolysisMaxRate * rateFactor * Math.pow(pyroDrive, 0.75);
          dFuel = Math.min(f, pyroRate * dt);
        }
        const dGas = dFuel * gasYield;
        const gasRate = dGas * invDt;

        // 2. Bén lửa & cháy khí (dBurnGas): cần mồi ngoài hoặc ô lân cận đang flaming để bén mới.
        let dBurnGas = 0;
        if (dGas > 0) {
          let canBurn = false;
          if (wasFlaming) {
            canBurn = h >= flameExtinctionThreshold && gasRate >= flameExtinctionGasRate;
          } else if (h >= ignitionThreshold && gasRate >= flameIgnitionGasRate) {
            if (externallyHeated[id]) {
              canBurn = true;
            } else {
              for (let n = 0; n < 8; n += 1) {
                const dc = NEIGHBOR_DC[n];
                const dr = NEIGHBOR_DR[n];
                const nc = col + dc;
                const nr = row + dr;
                if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
                const nid = nr * cols + nc;
                if (prevPhase[nid] !== PHASE_INDEX.flaming) continue;
                if (n >= 4
                  && !isPresentCoverage(coverage[rowOffset + nc])
                  && !isPresentCoverage(coverage[nr * cols + col])) {
                  continue;
                }
                canBurn = true;
                break;
              }
            }
          }

          if (canBurn) {
            const flameDrive = clampUnit((h - flameExtinctionThreshold) / 0.22);
            const burnFraction = Math.sqrt(flameDrive);
            dBurnGas = dGas * burnFraction;
          }
        }

        // 3. Oxy hóa than âm ỉ (dChar) khi không có cháy khí và lớp than đã hình thành rõ.
        let dChar = 0;
        const charReady = wasSmoldering || c >= 0.08 || f <= 0.85;
        if (dBurnGas === 0 && c > MATERIAL_EPSILON && charReady
          && (wasSmoldering ? h >= smolderExtinctionThreshold : h >= smolderThreshold)) {
          const smolderDrive = clampUnit((h - smolderExtinctionThreshold) / smolderSpan);
          dChar = Math.min(c, charSmolderRate * rateFactor * (0.35 + 0.65 * smolderDrive) * dt);
        }

        // 4. Cập nhật vật liệu & cân bằng nhiệt (chỉ sinh nhiệt từ khí cháy & oxy hóa than).
        f -= dFuel;
        if (f < MATERIAL_EPSILON) f = 0;
        c = c + dFuel * charYield - dChar;
        if (c < MATERIAL_EPSILON) c = 0;
        a += dFuel * directAshYield + dChar * ashYield;
        h = clampUnit(h + gasHeatRelease * dBurnGas + smolderHeatRelease * dChar - pyrolysisEndotherm * dFuel);

        pyrolysisRateOut[id] = dFuel * invDt;
        burnGasRateOut[id] = dBurnGas * invDt;
        charOxidationRateOut[id] = dChar * invDt;

        // 5. Suy giảm coverage có độ trễ (dừng rã khi nguội dưới collapseHeatThreshold).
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

        // 6. Phân loại 7 phase rõ ràng, cho phép heating nhiệt phân sớm không bị gán nhầm cooling.
        if (!isPresentCoverage(cov)) {
          phaseIndex[id] = PHASE_INDEX.gone;
        } else if (dBurnGas > 0) {
          phaseIndex[id] = PHASE_INDEX.flaming;
        } else if (dChar > 0) {
          phaseIndex[id] = PHASE_INDEX.smoldering;
        } else if (h >= heatingThreshold) {
          const wasWarming = prev === PHASE_INDEX.unburned || prev === PHASE_INDEX.heating;
          phaseIndex[id] = (wasWarming
            && (externallyHeated[id] || dFuel > 0 || (c + a <= MATERIAL_EPSILON && f >= 1 - 1e-4)))
            ? PHASE_INDEX.heating
            : PHASE_INDEX.cooling;
        } else if (f + c <= MATERIAL_EPSILON) {
          phaseIndex[id] = PHASE_INDEX.spent;
        } else {
          phaseIndex[id] = (c + a > MATERIAL_EPSILON || f < 1 - 1e-4)
            ? PHASE_INDEX.cooling
            : PHASE_INDEX.unburned;
        }
      }
    }

    // Đồng bộ mặt nạ mịn; nếu ô mất điểm mịn cuối cùng thì chuẩn hóa gone ngay trong model.
    this.fineMask.syncFromGrid(coverage, depletedId => {
      coverage[depletedId] = 0;
      grid.normalizeCell(depletedId);
    });
  }

  /**
   * Tính frontIntensity và 4 cường độ hiệu ứng từ tốc độ phản ứng (/dt), chặn dư lượng về 0
   * và cập nhật cờ _hasPendingActivity trong cùng một lượt quét.
   */
  _updateFrontAndIntensities() {
    const grid = this.grid;
    const {
      cols,
      rows,
      heat,
      fuel,
      coverage,
      phaseIndex,
      pyrolysisRate,
      burnGasRate,
      charOxidationRate,
      frontIntensity,
      fireIntensity,
      smokeIntensity,
      glowIntensity,
      emberIntensity,
    } = grid;
    const {
      heatingThreshold,
      pyrolysisMaxRate,
      flameExtinctionThreshold,
      smolderExtinctionThreshold,
      charSmolderRate,
      charYield,
      directAshYield,
      frontFuelWeight,
      frontGradientWeight,
      fireIntensityScale,
      smokeIntensityScale,
      glowIntensityScale,
      emberIntensityScale,
      intensityDeadband,
    } = this.parameters;

    const gasYield = 1 - charYield - directAshYield;
    const refBurnGasRate = Math.max(1e-6, pyrolysisMaxRate * gasYield * 0.7);
    const refCharRate = Math.max(1e-6, charSmolderRate);
    const coolSpan = 1 - heatingThreshold;
    const flameSpan = 1 - flameExtinctionThreshold;
    const smolderSpan = 1 - smolderExtinctionThreshold;

    const applyDeadband = value => (value < intensityDeadband ? 0 : clampUnit(value));
    let pending = this.activeSources.length > 0;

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
          // Chỉ phát khói sớm khi thực sự có tiền nhiệt phân (pyrolysisRate > 0).
          const pyroNorm = clampUnit(pyrolysisRate[id] / pyrolysisMaxRate);
          const smoke = pyroNorm > 0 ? applyDeadband(0.14 * Math.pow(pyroNorm, 0.7) * smokeIntensityScale) : 0;
          frontIntensity[id] = 0;
          fireIntensity[id] = 0;
          smokeIntensity[id] = smoke;
          glowIntensity[id] = 0;
          emberIntensity[id] = 0;
          if (h >= heatingThreshold || smoke > 0) pending = true;
          continue;
        }

        if (phase === PHASE_INDEX.cooling) {
          const coolDrive = clampUnit((h - heatingThreshold) / coolSpan);
          const smoke = applyDeadband(0.18 * coolDrive * smokeIntensityScale);
          const glow = applyDeadband(0.32 * Math.pow(coolDrive, 1.4) * glowIntensityScale);
          frontIntensity[id] = 0;
          fireIntensity[id] = 0;
          smokeIntensity[id] = smoke;
          glowIntensity[id] = glow;
          emberIntensity[id] = 0;
          if (h >= heatingThreshold || smoke > 0 || glow > 0) pending = true;
          continue;
        }

        // Ô đang hoạt động (flaming hoặc smoldering).
        pending = true;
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
          // Suy trực tiếp từ tốc độ khí cháy (burnGasRate / refBurnGasRate), thu nhỏ mượt về 0 khi cạn nhiên liệu.
          const burnNorm = clampUnit(burnGasRate[id] / refBurnGasRate);
          const fire = applyDeadband(Math.pow(burnNorm, 0.8) * fireIntensityScale);
          const front = clampUnit(frontFuelWeight * burnNorm + frontGradientWeight * contrast);
          const effectiveFront = fire > 0 ? Math.max(front, fire * 0.5) : applyDeadband(front);
          frontIntensity[id] = effectiveFront;
          fireIntensity[id] = effectiveFront > 0 ? fire : 0;
          smokeIntensity[id] = applyDeadband((0.15 + 0.36 * Math.max(burnNorm, effectiveFront * 0.6)) * smokeIntensityScale);
          glowIntensity[id] = applyDeadband((0.35 + 0.65 * effectiveFront) * (0.45 + 0.55 * heatNorm) * glowIntensityScale);
          emberIntensity[id] = applyDeadband(effectiveFront * heatNorm * burnNorm * emberIntensityScale);
        } else {
          // smoldering: fireIntensity = 0; glow & smoke bám tốc độ oxy hóa than nóng.
          const heatNorm = clampUnit((h - smolderExtinctionThreshold) / smolderSpan);
          const charNorm = clampUnit(charOxidationRate[id] / refCharRate);
          const activity = clampUnit(0.35 * heatNorm + 0.65 * charNorm);
          const front = applyDeadband(frontFuelWeight * activity + frontGradientWeight * contrast);
          frontIntensity[id] = front;
          fireIntensity[id] = 0;
          smokeIntensity[id] = applyDeadband((0.25 * charNorm + 0.48 * front) * smokeIntensityScale);
          glowIntensity[id] = applyDeadband((0.35 + 0.65 * front) * (0.35 + 0.65 * heatNorm) * glowIntensityScale);
          emberIntensity[id] = applyDeadband(0.75 * front * heatNorm * emberIntensityScale);
        }
      }
    }

    this._hasPendingActivity = pending;
  }

  /**
   * Tiến mô phỏng thêm dt giây đồng bộ và cập nhật snapshot.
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

  getSnapshot() {
    this._assertNotDisposed();
    return this.snapshot;
  }

  reset({ seed } = {}) {
    this._assertNotDisposed();
    if (seed !== undefined) {
      this.seed = validateSeed(seed);
    }

    this.activeSources.length = 0;
    this.simTime = 0;
    this.revision = 0;
    this.lastSubsteps = 1;
    this._hasPendingActivity = false;
    this.grid.reset(this.seed);
    this.fineMask.reset(this.seed);

    this.snapshot.seed = this.seed;
    this.snapshot.revision = 0;
    this.snapshot.simTime = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.activeSources.length = 0;
    this._hasPendingActivity = false;
    this._externalHeatBuffer = null;
    this.fineMask.dispose();
    this.grid.dispose();
    this.snapshot = null;
  }
}

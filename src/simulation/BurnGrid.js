import { BURN_PHASES } from '../shared/contracts.js';
import {
  COVERAGE_CUTOFF_BYTE,
  MATERIAL_EPSILON,
  coverageByte,
} from '../shared/paperRules.js';
import { sampleFbm2D } from '../shared/fineMask.js';

export { sampleFbm2D };

export const PHASE_INDEX = Object.freeze(
  Object.fromEntries(BURN_PHASES.map((phase, index) => [phase, index])),
);

const CHANNEL_SALTS = Object.freeze({
  conductivity: 0x9e3779b9,
  burnRate: 0x85ebca6b,
  fragility: 0xc2b2ae35,
});

function clampUnit(value) {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Lưới dữ liệu phẳng (Structure-of-Arrays + double-buffer nhiệt) cho tờ giấy cháy.
 * Chủ sở hữu: TV1. Không phụ thuộc Three.js.
 */
export class BurnGrid {
  /**
   * @param {{ surface: import('../shared/contracts.js').SurfaceConfig, seed: number, parameters: Readonly<Record<string, number>> }} options
   */
  constructor({ surface, seed, parameters }) {
    this.surface = Object.freeze({ ...surface });
    this.parameters = parameters;
    this.cols = this.surface.cols;
    this.rows = this.surface.rows;
    this.cellCount = this.cols * this.rows;
    this.dx = this.surface.length / this.cols;
    this.dz = this.surface.width / this.rows;
    const dx2 = this.dx * this.dx;
    const dz2 = this.dz * this.dz;
    // Trọng số toán tử Laplace 9 điểm đẳng hướng cho lưới chữ nhật (wX, wZ, wDiag > 0).
    this.weightDiag = Math.min(1 / (3 * (dx2 + dz2)), 0.25 / Math.max(dx2, dz2));
    this.weightX = 1 / dx2 - 2 * this.weightDiag;
    this.weightZ = 1 / dz2 - 2 * this.weightDiag;
    this.maxWeightSum = 2 * this.weightX + 2 * this.weightZ + 4 * this.weightDiag;
    this.disposed = false;

    // Float64Array cho tâm ô (u, v) khớp sai số 1e-6 của assertSnapshot.
    this.uCoords = new Float64Array(this.cellCount);
    this.vCoords = new Float64Array(this.cellCount);

    // Mảng trạng thái mô phỏng + double-buffer nextHeat cho khuếch tán 8 ô.
    this.heat = new Float32Array(this.cellCount);
    this.nextHeat = new Float32Array(this.cellCount);
    this.fuel = new Float32Array(this.cellCount);
    this.char = new Float32Array(this.cellCount);
    this.ash = new Float32Array(this.cellCount);
    this.coverage = new Float32Array(this.cellCount);
    this.frontIntensity = new Float32Array(this.cellCount);
    this.fireIntensity = new Float32Array(this.cellCount);
    this.smokeIntensity = new Float32Array(this.cellCount);
    this.glowIntensity = new Float32Array(this.cellCount);
    this.emberIntensity = new Float32Array(this.cellCount);
    this.phaseIndex = new Uint8Array(this.cellCount);

    // Trường bất đồng nhất tĩnh theo thớ giấy và đệm tốc độ phản ứng nội bộ (không cấp phát mỗi bước).
    this.conductivityFactor = new Float32Array(this.cellCount);
    this.burnRateFactor = new Float32Array(this.cellCount);
    this.ashFragility = new Float32Array(this.cellCount);
    this.holeNeighbors = new Uint8Array(this.cellCount);
    this.externallyHeated = new Uint8Array(this.cellCount);
    this.prevPhase = new Uint8Array(this.cellCount);
    this.pyrolysisRate = new Float32Array(this.cellCount);
    this.burnGasRate = new Float32Array(this.cellCount);
    this.charOxidationRate = new Float32Array(this.cellCount);

    // Cấp phát sẵn mảng CellSnapshot tái sử dụng qua từng bước.
    this.snapshotCells = new Array(this.cellCount);
    for (let id = 0; id < this.cellCount; id += 1) {
      const col = id % this.cols;
      const row = Math.floor(id / this.cols);
      const u = (col + 0.5) / this.cols;
      const v = (row + 0.5) / this.rows;
      this.uCoords[id] = u;
      this.vCoords[id] = v;
      this.snapshotCells[id] = {
        id,
        u,
        v,
        heat: 0,
        fuel: 1,
        char: 0,
        ash: 0,
        coverage: 1,
        frontIntensity: 0,
        fireIntensity: 0,
        smokeIntensity: 0,
        glowIntensity: 0,
        emberIntensity: 0,
        phase: 'unburned',
      };
    }

    this.reset(seed);
  }

  /**
   * Khôi phục toàn bộ tờ giấy về nguyên vẹn (fuel=1, coverage=1, unburned) và sinh lại trường fBM theo seed.
   * @param {number} seed uint32
   */
  reset(seed) {
    const {
      noiseBaseFrequency,
      noiseOctaves,
      conductivityJitter,
      burnRateJitter,
      fragilityJitter,
    } = this.parameters;

    const condSeed = (seed ^ CHANNEL_SALTS.conductivity) >>> 0;
    const burnSeed = (seed ^ CHANNEL_SALTS.burnRate) >>> 0;
    const fragSeed = (seed ^ CHANNEL_SALTS.fragility) >>> 0;

    for (let id = 0; id < this.cellCount; id += 1) {
      const u = this.uCoords[id];
      const v = this.vCoords[id];

      const nCond = sampleFbm2D(u, v, condSeed, noiseBaseFrequency, noiseOctaves) * 2 - 1;
      const nBurn = sampleFbm2D(u, v, burnSeed, noiseBaseFrequency, noiseOctaves) * 2 - 1;
      const nFrag = sampleFbm2D(u, v, fragSeed, noiseBaseFrequency, noiseOctaves) * 2 - 1;

      this.conductivityFactor[id] = 1 + nCond * conductivityJitter;
      this.burnRateFactor[id] = 1 + nBurn * burnRateJitter;
      this.ashFragility[id] = 1 + nFrag * fragilityJitter;

      this.heat[id] = 0;
      this.nextHeat[id] = 0;
      this.fuel[id] = 1;
      this.char[id] = 0;
      this.ash[id] = 0;
      this.coverage[id] = 1;
      this.frontIntensity[id] = 0;
      this.fireIntensity[id] = 0;
      this.smokeIntensity[id] = 0;
      this.glowIntensity[id] = 0;
      this.emberIntensity[id] = 0;
      this.phaseIndex[id] = PHASE_INDEX.unburned;
      this.prevPhase[id] = PHASE_INDEX.unburned;
      this.holeNeighbors[id] = 0;
      this.externallyHeated[id] = 0;
      this.pyrolysisRate[id] = 0;
      this.burnGasRate[id] = 0;
      this.charOxidationRate[id] = 0;
    }

    this.syncSnapshotCells();
  }

  swapHeatBuffers() {
    const tmp = this.heat;
    this.heat = this.nextHeat;
    this.nextHeat = tmp;
  }

  isPresent(id) {
    return coverageByte(this.coverage[id]) > COVERAGE_CUTOFF_BYTE;
  }

  canIgnite(id) {
    return this.isPresent(id) && this.fuel[id] + this.char[id] > MATERIAL_EPSILON;
  }

  /**
   * Chuẩn hóa 1 ô theo đúng quy tắc hợp đồng v2.0.0 và paperRules.js.
   * Ô không còn present (coverageByte <= 2) được ép sạch về gone và mọi trường = 0.
   * @param {number} id
   */
  normalizeCell(id) {
    this.coverage[id] = clampUnit(this.coverage[id]);
    if (!this.isPresent(id)) {
      this.coverage[id] = 0;
      this.heat[id] = 0;
      this.nextHeat[id] = 0;
      this.fuel[id] = 0;
      this.char[id] = 0;
      this.ash[id] = 0;
      this.frontIntensity[id] = 0;
      this.fireIntensity[id] = 0;
      this.smokeIntensity[id] = 0;
      this.glowIntensity[id] = 0;
      this.emberIntensity[id] = 0;
      this.pyrolysisRate[id] = 0;
      this.burnGasRate[id] = 0;
      this.charOxidationRate[id] = 0;
      this.phaseIndex[id] = PHASE_INDEX.gone;
      return;
    }

    this.heat[id] = clampUnit(this.heat[id]);
    let fuel = clampUnit(this.fuel[id]);
    let char = clampUnit(this.char[id]);
    let ash = clampUnit(this.ash[id]);

    const materialSum = fuel + char + ash;
    if (materialSum > 1) {
      const scale = 1 / materialSum;
      fuel *= scale;
      char *= scale;
      ash *= scale;
    }
    this.fuel[id] = fuel;
    this.char[id] = char;
    this.ash[id] = ash;

    this.frontIntensity[id] = clampUnit(this.frontIntensity[id]);
    this.fireIntensity[id] = clampUnit(this.fireIntensity[id]);
    this.smokeIntensity[id] = clampUnit(this.smokeIntensity[id]);
    this.glowIntensity[id] = clampUnit(this.glowIntensity[id]);
    this.emberIntensity[id] = clampUnit(this.emberIntensity[id]);

    const phase = BURN_PHASES[this.phaseIndex[id]];
    if (phase === 'gone') {
      this.phaseIndex[id] = PHASE_INDEX.spent;
    }

    const effectivePhase = BURN_PHASES[this.phaseIndex[id]];
    if (effectivePhase === 'smoldering') {
      this.fireIntensity[id] = 0;
    } else if (effectivePhase === 'spent') {
      this.frontIntensity[id] = 0;
      this.fireIntensity[id] = 0;
      this.smokeIntensity[id] = 0;
      this.glowIntensity[id] = 0;
      this.emberIntensity[id] = 0;
    }

    if (this.fireIntensity[id] > 0 && this.frontIntensity[id] <= 0) {
      this.fireIntensity[id] = 0;
    }
  }

  syncCellSnapshot(id) {
    const cell = this.snapshotCells[id];
    cell.heat = this.heat[id];
    cell.fuel = this.fuel[id];
    cell.char = this.char[id];
    cell.ash = this.ash[id];
    cell.coverage = this.coverage[id];
    cell.frontIntensity = this.frontIntensity[id];
    cell.fireIntensity = this.fireIntensity[id];
    cell.smokeIntensity = this.smokeIntensity[id];
    cell.glowIntensity = this.glowIntensity[id];
    cell.emberIntensity = this.emberIntensity[id];
    cell.phase = BURN_PHASES[this.phaseIndex[id]];
  }

  syncSnapshotCells() {
    for (let id = 0; id < this.cellCount; id += 1) {
      this.normalizeCell(id);
      this.syncCellSnapshot(id);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.uCoords = null;
    this.vCoords = null;
    this.heat = null;
    this.nextHeat = null;
    this.fuel = null;
    this.char = null;
    this.ash = null;
    this.coverage = null;
    this.frontIntensity = null;
    this.fireIntensity = null;
    this.smokeIntensity = null;
    this.glowIntensity = null;
    this.emberIntensity = null;
    this.phaseIndex = null;
    this.conductivityFactor = null;
    this.burnRateFactor = null;
    this.ashFragility = null;
    this.holeNeighbors = null;
    this.externallyHeated = null;
    this.prevPhase = null;
    this.pyrolysisRate = null;
    this.burnGasRate = null;
    this.charOxidationRate = null;
    this.snapshotCells = [];
  }
}

import { COVERAGE_CUTOFF_BYTE, coverageByte } from './paperRules.js';

export const DEFAULT_MASK_SUBDIVISION = 4;
const FINE_MASK_SALT = 0x517cc1b7;

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

/**
 * Băm tọa độ lưới nguyên (ix, iy) và seed uint32 ra số giả ngẫu nhiên thuộc [0, 1].
 * Thuần số học nguyên 32-bit, lặp lại chính xác trên mọi môi trường JS.
 */
function hash2D(ix, iy, seed) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed >>> 0, 1442695041)) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 0xffffffff;
}

function valueNoise2D(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const v00 = hash2D(x0, y0, seed);
  const v10 = hash2D(x0 + 1, y0, seed);
  const v01 = hash2D(x0, y0 + 1, seed);
  const v11 = hash2D(x0 + 1, y0 + 1, seed);

  const nx0 = v00 + (v10 - v00) * fx;
  const nx1 = v01 + (v11 - v01) * fx;
  return nx0 + (nx1 - nx0) * fy;
}

/**
 * Nhiễu mượt 2D đa tầng (fBM) theo tọa độ UV [0, 1] và seed uint32.
 * Dùng chung cho thớ giấy (BurnGrid) và biên rã mịn (FinePaperMask) để kích thước
 * vết cháy không phụ thuộc độ phân giải lưới.
 */
export function sampleFbm2D(u, v, seed, baseFrequency = 6, octaves = 3) {
  let total = 0;
  let amplitude = 1;
  let maxAmplitude = 0;
  let frequency = baseFrequency;
  const baseSeed = seed >>> 0;

  for (let octave = 0; octave < octaves; octave += 1) {
    const octaveSeed = (baseSeed + Math.imul(octave + 1, 0x27d4eb2d)) >>> 0;
    total += valueNoise2D(u * frequency, v * frequency, octaveSeed) * amplitude;
    maxAmplitude += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  return maxAmplitude > 0 ? total / maxAmplitude : 0.5;
}

export function fineMaskIndexAtUV(cols, rows, u, v) {
  if (!Number.isFinite(u) || u < 0 || u > 1 || !Number.isFinite(v) || v < 0 || v > 1) {
    throw new RangeError('u và v phải thuộc [0, 1]');
  }
  return Math.min(rows - 1, Math.floor(v * rows)) * cols
    + Math.min(cols - 1, Math.floor(u * cols));
}

export function isFineMaskPresentAtUV(fineMask, u, v) {
  return fineMask.data[fineMaskIndexAtUV(fineMask.cols, fineMask.rows, u, v)] > 0;
}

/**
 * Mặt nạ nhị phân mịn hơn lưới nhiệt (mặc định 4x mỗi trục), thuần JS không phụ thuộc Three.js.
 * - Ô nguyên (coverage = 1) luôn giữ kín; ô gone luôn rỗng.
 * - Đơn điệu chỉ xóa thêm điểm (255 -> 0); chỉ reset() mới phục hồi.
 * - Chỉ cập nhật vùng ô thay đổi (dirty-cell update) để tối ưu CPU.
 */
export class FinePaperMask {
  constructor({ cols, rows, seed, subdivision = DEFAULT_MASK_SUBDIVISION }) {
    if (!Number.isInteger(cols) || cols <= 0 || !Number.isInteger(rows) || rows <= 0) {
      throw new RangeError('cols và rows phải là số nguyên dương');
    }
    if (!Number.isInteger(subdivision) || subdivision < 1 || subdivision > 8) {
      throw new RangeError('subdivision phải là số nguyên trong [1, 8]');
    }
    this.gridCols = cols;
    this.gridRows = rows;
    this.subdivision = subdivision;
    this.cols = cols * subdivision;
    this.rows = rows * subdivision;
    this.pointsPerCell = subdivision * subdivision;
    this.disposed = false;

    const totalPoints = this.cols * this.rows;
    const totalCells = cols * rows;
    this.data = new Uint8Array(totalPoints);
    this.thresholds = new Float32Array(totalPoints);
    this.presentCounts = new Uint16Array(totalCells);
    this.prevCoverage = new Float32Array(totalCells);
    this.dirtyCells = new Uint8Array(totalCells);
    this.view = Object.freeze({
      cols: this.cols,
      rows: this.rows,
      subdivision,
      data: this.data,
    });

    this.reset(seed);
  }

  reset(seed) {
    this.data.fill(255);
    this.presentCounts.fill(this.pointsPerCell);
    this.prevCoverage.fill(1);
    this.dirtyCells.fill(0);

    const maskSeed = (seed ^ FINE_MASK_SALT) >>> 0;
    const invCols = 1 / this.cols;
    const invRows = 1 / this.rows;

    for (let my = 0; my < this.rows; my += 1) {
      const v = (my + 0.5) * invRows;
      const rowOffset = my * this.cols;
      for (let mx = 0; mx < this.cols; mx += 1) {
        const u = (mx + 0.5) * invCols;
        // Kéo giãn tương phản fBM + hạt mịn cục bộ để ngưỡng phủ đủ [0.02, 0.96] trong từng ô.
        const macro = sampleFbm2D(u, v, maskSeed, 14, 3);
        const stretched = Math.max(0, Math.min(1, (macro - 0.28) / 0.44));
        const micro = this.subdivision>=8
          ? sampleFbm2D(u,v,maskSeed ^ 12345,48,3)
          : hash2D(mx,my,maskSeed);
        this.thresholds[rowOffset + mx] = 0.02 + 0.94 * (0.72 * stretched + 0.28 * micro);
      }
    }
  }

  /**
   * Đồng bộ mặt nạ mịn từ mảng coverage của lưới nhiệt.
   * Chỉ cập nhật các ô thay đổi và gọi onCellDepleted(cellId) khi ô mất điểm mịn cuối cùng.
   * @param {Float32Array} coverage
   * @param {(cellId: number) => void} [onCellDepleted]
   * @returns {number} số ô vừa mất toàn bộ điểm mịn
   */
  syncFromGrid(coverage, onCellDepleted) {
    const {
      gridCols,
      gridRows,
      subdivision,
      cols: maskCols,
      data,
      thresholds,
      presentCounts,
      prevCoverage,
      dirtyCells,
    } = this;

    let anyDirty = false;
    for (let row = 0; row < gridRows; row += 1) {
      const rowOffset = row * gridCols;
      for (let col = 0; col < gridCols; col += 1) {
        const id = rowOffset + col;
        const cov = coverage[id];
        const goneNow = coverageByte(cov) <= COVERAGE_CUTOFF_BYTE;
        if (cov < prevCoverage[id] - 1e-6 || (goneNow && presentCounts[id] > 0)) {
          prevCoverage[id] = cov;
          anyDirty = true;
          const rMin = row > 0 ? row - 1 : 0;
          const rMax = row + 1 < gridRows ? row + 1 : gridRows - 1;
          const cMin = col > 0 ? col - 1 : 0;
          const cMax = col + 1 < gridCols ? col + 1 : gridCols - 1;
          for (let nr = rMin; nr <= rMax; nr += 1) {
            const nRowOffset = nr * gridCols;
            for (let nc = cMin; nc <= cMax; nc += 1) {
              dirtyCells[nRowOffset + nc] = 1;
            }
          }
        }
      }
    }

    if (!anyDirty) return 0;

    const depleted = [];
    const invSub = 1 / subdivision;

    for (let row = 0; row < gridRows; row += 1) {
      const rowOffset = row * gridCols;
      for (let col = 0; col < gridCols; col += 1) {
        const id = rowOffset + col;
        if (dirtyCells[id] === 0) continue;
        dirtyCells[id] = 0;

        let alive = presentCounts[id];
        if (alive === 0) continue;

        const cellCov = coverage[id];
        if (cellCov >= 1 - 1e-6) continue;

        const baseX = col * subdivision;
        const baseY = row * subdivision;

        if (coverageByte(cellCov) <= COVERAGE_CUTOFF_BYTE) {
          for (let sy = 0; sy < subdivision; sy += 1) {
            const mRow = (baseY + sy) * maskCols + baseX;
            for (let sx = 0; sx < subdivision; sx += 1) {
              data[mRow + sx] = 0;
            }
          }
          presentCounts[id] = 0;
          continue;
        }

        for (let sy = 0; sy < subdivision; sy += 1) {
          const gy = row + (sy + 0.5) * invSub - 0.5;
          const r0 = gy <= 0 ? 0 : (gy >= gridRows - 1 ? gridRows - 1 : Math.floor(gy));
          const r1 = r0 + 1 < gridRows ? r0 + 1 : r0;
          const fy = gy <= 0 ? 0 : (gy >= gridRows - 1 ? 0 : gy - r0);
          const r0Off = r0 * gridCols;
          const r1Off = r1 * gridCols;
          const mRow = (baseY + sy) * maskCols + baseX;

          for (let sx = 0; sx < subdivision; sx += 1) {
            const idx = mRow + sx;
            if (data[idx] === 0) continue;

            const gx = col + (sx + 0.5) * invSub - 0.5;
            const c0 = gx <= 0 ? 0 : (gx >= gridCols - 1 ? gridCols - 1 : Math.floor(gx));
            const c1 = c0 + 1 < gridCols ? c0 + 1 : c0;
            const fx = gx <= 0 ? 0 : (gx >= gridCols - 1 ? 0 : gx - c0);

            const top = coverage[r0Off + c0] * (1 - fx) + coverage[r0Off + c1] * fx;
            const bot = coverage[r1Off + c0] * (1 - fx) + coverage[r1Off + c1] * fx;
            const covInterp = top * (1 - fy) + bot * fy;

            if (covInterp < thresholds[idx]) {
              data[idx] = 0;
              alive -= 1;
            }
          }
        }

        presentCounts[id] = alive;
        if (alive === 0) {
          depleted.push(id);
        }
      }
    }

    // Leave the old coverage cached so the next sync visits neighbors of depleted cells.
    if(onCellDepleted)for(const id of depleted)onCellDepleted(id);
    return depleted.length;
  }

  isPresentAtUV(u, v) {
    return isFineMaskPresentAtUV(this.view, u, v);
  }

  sampleCellStats(cellId) {
    const presentPoints = this.presentCounts[cellId];
    return {
      presentPoints,
      totalPoints: this.pointsPerCell,
      ratio: presentPoints / this.pointsPerCell,
    };
  }

  getView() {
    return this.view;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.data = null;
    this.thresholds = null;
    this.presentCounts = null;
    this.prevCoverage = null;
    this.dirtyCells = null;
    this.view = null;
  }
}

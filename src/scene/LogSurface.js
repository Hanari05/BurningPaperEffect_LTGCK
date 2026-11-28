import { DEFAULT_SURFACE } from '../config/defaults.js';

/** Ánh xạ mặt chẻ phẳng, cố định; không phụ thuộc Three.js. Chủ sở hữu: TV4. */
export class LogSurface {
  constructor(config = DEFAULT_SURFACE) {
    this.config = { ...config };
  }

  toWorld(u, v) {
    if (![u, v].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      throw new RangeError('u và v phải thuộc [0, 1]');
    }
    const { length, width, topY } = this.config;
    return { x: (u - 0.5) * length, y: topY, z: (v - 0.5) * width };
  }

  cellIdAt(u, v) {
    this.toWorld(u, v);
    const { cols, rows } = this.config;
    const col = Math.min(cols - 1, Math.floor(u * cols));
    const row = Math.min(rows - 1, Math.floor(v * rows));
    return row * cols + col;
  }

  worldToUV({ x, y, z }) {
    const { length, width, topY } = this.config;
    if (![x, y, z].every(Number.isFinite) || Math.abs(y - topY) > 1e-4) return null;
    const u = x / length + 0.5;
    const v = z / width + 0.5;
    if (u < -1e-8 || u > 1 + 1e-8 || v < -1e-8 || v > 1 + 1e-8) return null;
    return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)) };
  }

  createSources(snapshot) {
    const sameSurface = ['id', 'length', 'width', 'topY', 'cols', 'rows']
      .every(key => snapshot.surface[key] === this.config[key]);
    if (!sameSurface) throw new Error('Snapshot và LogSurface phải dùng cùng surface config');
    const { length, width, cols, rows } = this.config;
    return snapshot.cells
      .filter(cell => Math.max(cell.fireIntensity, cell.smokeIntensity,
        cell.glowIntensity, cell.emberIntensity) > 0)
      .map(cell => ({
        cellId: cell.id,
        position: this.toWorld(cell.u, cell.v),
        normal: { x: 0, y: 1, z: 0 },
        areaM2: (length * width) / (cols * rows),
        fireIntensity: cell.fireIntensity,
        smokeIntensity: cell.smokeIntensity,
        glowIntensity: cell.glowIntensity,
        emberIntensity: cell.emberIntensity,
      }));
  }
}

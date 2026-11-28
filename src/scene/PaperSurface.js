import { DEFAULT_SURFACE } from '../config/defaults.js';
import { cellIdAtUV, isMaterialPresent } from '../shared/paperRules.js';

/** TV4: ánh xạ tờ giấy phẳng, cố định. Không phụ thuộc Three.js. */
export class PaperSurface {
  constructor(config = DEFAULT_SURFACE) { this.config = { ...config }; }
  toWorld(u, v) {
    cellIdAtUV(this.config, u, v);
    const { length, width, height } = this.config;
    return { x: (u - 0.5) * length, y: height, z: (v - 0.5) * width };
  }
  cellIdAt(u, v) { return cellIdAtUV(this.config, u, v); }
  worldToUV({ x, y, z }) {
    const { length, width, height } = this.config;
    if (![x, y, z].every(Number.isFinite) || Math.abs(y - height) > 1e-5) return null;
    const u = x / length + 0.5;
    const v = z / width + 0.5;
    if (u < -1e-8 || u > 1 + 1e-8 || v < -1e-8 || v > 1 + 1e-8) return null;
    return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)) };
  }
  createSources(snapshot) {
    if (!['id', 'length', 'width', 'height', 'cols', 'rows']
      .every(key => snapshot.surface[key] === this.config[key])) {
      throw new Error('Snapshot và PaperSurface phải dùng cùng surface config');
    }
    const { length, width, cols, rows } = this.config;
    return snapshot.cells.filter(cell => isMaterialPresent(cell)
      && Math.max(cell.fireIntensity, cell.smokeIntensity, cell.glowIntensity, cell.emberIntensity) > 0)
      .map(cell => ({
        cellId: cell.id, position: this.toWorld(cell.u, cell.v), normal: { x: 0, y: 1, z: 0 },
        areaM2: length * width / (cols * rows), coverage: cell.coverage,
        frontIntensity: cell.frontIntensity, fireIntensity: cell.fireIntensity,
        smokeIntensity: cell.smokeIntensity, glowIntensity: cell.glowIntensity,
        emberIntensity: cell.emberIntensity,
      }));
  }
}

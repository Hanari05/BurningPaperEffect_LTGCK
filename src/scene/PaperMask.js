import { cellIdAtUV, isMaterialPresent, canIgniteCell } from '../shared/paperRules.js';

/** TV4: phép chọn CPU phải cùng ô và ngưỡng coverage với shader TV2. */
export class PaperMask {
  constructor(snapshot) { this.sync(snapshot); }
  sync(snapshot) { this.snapshot = snapshot; }
  sample(u, v) {
    const cellId = cellIdAtUV(this.snapshot.surface, u, v);
    const cell = this.snapshot.cells[cellId];
    return { cellId, coverage: cell.coverage, present: isMaterialPresent(cell),
      ignitable: canIgniteCell(cell), phase: cell.phase };
  }
}

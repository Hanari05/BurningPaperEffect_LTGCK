import { cellIdAtUV, isMaterialPresent, canIgniteCell } from '../shared/paperRules.js';
import { isFineMaskPresentAtUV } from '../shared/fineMask.js';

/** TV4: phép chọn CPU phải cùng ô và ngưỡng mask với model/shader. */
export class PaperMask {
  constructor(snapshot, edge = null) { this.edge = edge; this.sync(snapshot); }
  sync(snapshot) { this.snapshot = snapshot; }
  sample(u, v) {
    const cellId = cellIdAtUV(this.snapshot.surface, u, v);
    const cell = this.snapshot.cells[cellId];
    const fineMask = this.snapshot.fineMask;
    const present = isMaterialPresent(cell) && (!fineMask || (isFineMaskPresentAtUV(fineMask, u, v)
      && (!this.edge || this.edge.distance(u, v) >= 0)));
    return { cellId, coverage: cell.coverage, present,
      ignitable: present && canIgniteCell(cell), phase: cell.phase };
  }
}

import { CONTRACT_VERSION, DEFAULT_RUNTIME, DEFAULT_SURFACE } from '../config/defaults.js';
import { assertSnapshot } from '../shared/assertSnapshot.js';
import { cellIdAtUV } from '../shared/paperRules.js';

const intactCell = Object.freeze({
  phase: 'unburned', coverage: 1, fuel: 1, heat: 0, char: 0, ash: 0,
  frontIntensity: 0, fireIntensity: 0, smokeIntensity: 0, glowIntensity: 0, emberIntensity: 0,
});

/** Đồng bộ thời gian hiệu ứng từ fixture. Trạng thái vật liệu của ô giữ nguyên giữa các bước. */
export class FixturePreview {
  constructor(fixture, { surface = DEFAULT_SURFACE, seed = DEFAULT_RUNTIME.seed } = {}) {
    assertSnapshot(fixture);
    this.surface = surface;
    this.fixtureCells = this.createCells((u, v) => fixture.cells[cellIdAtUV(fixture.surface, u, v)]);
    this.intactCells = this.createCells(() => intactCell);
    this.loadFixture({ seed });
  }

  createCells(sample) {
    const { cols, rows } = this.surface;
    return Array.from({ length: cols * rows }, (_, id) => {
      const u = ((id % cols) + 0.5) / cols;
      const v = (Math.floor(id / cols) + 0.5) / rows;
      return { ...sample(u, v), id, u, v };
    });
  }

  getSnapshot() { return this.snapshot; }

  step(dt) {
    this.snapshot.simTime += dt;
    this.snapshot.revision += 1;
  }

  loadFixture({ seed = this.snapshot?.seed ?? DEFAULT_RUNTIME.seed } = {}) {
    this.setCells(this.fixtureCells, 'fixture', seed);
  }

  reset({ seed = this.snapshot?.seed ?? DEFAULT_RUNTIME.seed } = {}) {
    this.setCells(this.intactCells, 'intact', seed);
  }

  setCells(cells, mode, seed) {
    this.snapshot = assertSnapshot({
      contractVersion: CONTRACT_VERSION, seed, revision: 0, simTime: 0, surface: this.surface, cells,
    });
    this.mode = mode;
  }
}

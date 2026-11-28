import * as THREE from 'three';
import vertexShader from '../shaders/paper.vert.glsl?raw';
import fragmentShader from '../shaders/paper.frag.glsl?raw';
import { BURN_PHASES } from '../shared/contracts.js';
import { COVERAGE_CUTOFF_BYTE, coverageByte } from '../shared/paperRules.js';

export const DEBUG_MODES = Object.freeze({ off: 0, heat: 1, fuel: 2, char: 3, coverage: 4, front: 5, phase: 6 });

/** TV2: shader nền để kiểm tra mask; chưa phải hiệu ứng lửa hoàn chỉnh. */
export class PaperMaterial {
  constructor(snapshot) {
    const { cols, rows } = snapshot.surface;
    this.cols = cols; this.rows = rows;
    this.stateData = new Uint8Array(cols * rows * 4);
    this.maskData = new Uint8Array(cols * rows * 4);
    this.stateTexture = new THREE.DataTexture(this.stateData, cols, rows);
    this.maskTexture = new THREE.DataTexture(this.maskData, cols, rows);
    for (const texture of [this.stateTexture, this.maskTexture]) {
      texture.minFilter = THREE.NearestFilter;
      texture.magFilter = THREE.NearestFilter;
      texture.flipY = false;
      texture.generateMipmaps = false;
    }
    this.material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, side: THREE.DoubleSide,
      uniforms: {
        stateMap: { value: this.stateTexture }, maskMap: { value: this.maskTexture },
        gridSize: { value: new THREE.Vector2(cols, rows) }, debugMode: { value: 0 },
        coverageCutoffByte: { value: COVERAGE_CUTOFF_BYTE },
      },
    });
    this.sync(snapshot);
  }
  sync(snapshot) {
    if (snapshot.surface.cols !== this.cols || snapshot.surface.rows !== this.rows) {
      throw new Error('Đổi độ phân giải phải tạo lại PaperMaterial');
    }
    snapshot.cells.forEach((cell, id) => {
      const i = id * 4;
      this.stateData.set([cell.heat, cell.char, cell.ash, cell.fuel].map(coverageByte), i);
      this.maskData.set([coverageByte(cell.coverage), coverageByte(cell.frontIntensity),
        coverageByte(cell.glowIntensity), BURN_PHASES.indexOf(cell.phase)], i);
    });
    this.stateTexture.needsUpdate = true;
    this.maskTexture.needsUpdate = true;
  }
  setDebugMode(mode) {
    if (!(mode in DEBUG_MODES)) throw new RangeError('Chế độ debug không hợp lệ');
    this.material.uniforms.debugMode.value = DEBUG_MODES[mode];
  }
  dispose() { this.stateTexture.dispose(); this.maskTexture.dispose(); this.material.dispose(); }
}

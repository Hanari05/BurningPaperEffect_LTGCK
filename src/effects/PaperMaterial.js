import * as THREE from 'three';
import { PaperEdgeField } from '../scene/PaperEdgeField.js';
import vertexShader from '../shaders/paper.vert.glsl?raw';
import fragmentShader from '../shaders/paper.frag.glsl?raw';
import { BURN_PHASES } from '../shared/contracts.js';
import { COVERAGE_CUTOFF_BYTE, coverageByte } from '../shared/paperRules.js';

export const DEBUG_MODES = Object.freeze({ off: 0, heat: 1, fuel: 2, char: 3, coverage: 4, front: 5, phase: 6 });

/** TV2: đồng bộ state/mask textures và quản lý vật liệu hiển thị giấy. */
export class PaperMaterial {
  constructor(snapshot, msaa = false) {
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
    const f=snapshot.fineMask;
    this.fineTexture=new THREE.DataTexture(f?.data ?? new Uint8Array([255]),f?.cols??1,f?.rows??1,THREE.RedFormat);
    this.fineTexture.magFilter=this.fineTexture.minFilter=THREE.NearestFilter;
    this.fineTexture.flipY=false;
    this.edge = new PaperEdgeField(f?.cols ?? 1, f?.rows ?? 1);
    this.edgeTexture = new THREE.DataTexture(this.edge.data, this.edge.cols, this.edge.rows, THREE.RedFormat);
    this.edgeTexture.minFilter = this.edgeTexture.magFilter = THREE.LinearFilter;
    this.edgeTexture.needsUpdate = true;
    this.material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, side: THREE.DoubleSide,
      alphaToCoverage: msaa,
      blending: msaa ? THREE.NormalBlending : THREE.CustomBlending,
      uniforms: {
        edgeMap: { value: this.edgeTexture },
        hasFine: {value: !!f}, fineSize:{value:new THREE.Vector2(f?.cols??1,f?.rows??1)},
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
    // Pack directly into the two persistent RGBA buffers.
    const state=this.stateData, mask=this.maskData;
    for (let id=0;id<snapshot.cells.length;id++) {
      const cell=snapshot.cells[id], i=id*4;
      state[i]=coverageByte(cell.heat);
      state[i+1]=coverageByte(cell.char);
      state[i+2]=coverageByte(cell.ash);
      state[i+3]=coverageByte(cell.fuel);
      mask[i]=coverageByte(cell.coverage);
      mask[i+1]=coverageByte(cell.frontIntensity);
      mask[i+2]=coverageByte(cell.glowIntensity);
      mask[i+3]=BURN_PHASES.indexOf(cell.phase);
    }
    const f=snapshot.fineMask;
    this.material.uniforms.hasFine.value=!!f;
    if(f){
      this.fineTexture.image.data=f.data;
      if (this.edge.sync(f)) this.edgeTexture.needsUpdate = true;
    }
    this.stateTexture.needsUpdate = true;
    this.maskTexture.needsUpdate = true;
  }
  setDebugMode(mode) {
    if (!(mode in DEBUG_MODES)) throw new RangeError('Chế độ debug không hợp lệ');
    this.material.uniforms.debugMode.value = DEBUG_MODES[mode];
  }
  dispose() { this.edgeTexture.dispose(); this.fineTexture.dispose(); this.stateTexture.dispose(); this.maskTexture.dispose(); this.material.dispose(); }
}

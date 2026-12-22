import { isMaterialPresent } from '../shared/paperRules.js';

export function validateParticleSeed(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('seed phải là uint32');
}

/** Phát hạt dùng chung; không quản lý pool, lực, tuổi hạt hoặc tài nguyên GPU. */
export class ParticleEmitter {
  constructor({ field, salt, seed }) {
    this.field = field;
    this.salt = salt;
    this.random = () => {
      this._randomState = (Math.imul(1664525, this._randomState) + 1013904223) >>> 0;
      return this._randomState / 0x100000000;
    };
    this.reset({ seed });
  }

  emit(dt, { snapshot, sources, surface, available, maxRatePerM2, normalOffset }, initialize) {
    const weighted = [];
    let totalWeight = 0;
    for (const source of sources) {
      const cell = snapshot.cells[source.cellId];
      if (!cell || !isMaterialPresent(cell) || source[this.field] <= 0) continue;
      const weight = source.areaM2 * source.coverage * source[this.field];
      if (weight <= 0) continue;
      totalWeight += weight;
      weighted.push({ source, cumulative: totalWeight });
    }
    this._birthBudget += maxRatePerM2 * totalWeight * dt;
    const births = Math.floor(this._birthBudget + 1e-10);
    this._birthBudget = Math.max(0, this._birthBudget - births);
    const accepted = Math.min(births, available);
    this.droppedBirths += births - accepted;
    const { length, width, cols, rows } = snapshot.surface;
    for (let birth = 0; birth < accepted; birth++) {
      const choice = this.random() * totalWeight;
      const source = weighted.find(entry => choice < entry.cumulative).source;
      const cell = snapshot.cells[source.cellId];
      if(surface?.sampleEmission){
        const point=surface.sampleEmission(source.cellId,this.random);
        if(!point){this.missedSamples++;continue;}
        const {position:p,normal:n}=point;
        initialize({x:p.x+n.x*normalOffset,y:p.y+n.y*normalOffset,z:p.z+n.z*normalOffset},this.random,cell);
        continue;
      }
      const position = {
        x: source.position.x + (this.random() - 0.5) * length / cols + source.normal.x * normalOffset,
        y: source.position.y + source.normal.y * normalOffset,
        z: source.position.z + (this.random() - 0.5) * width / rows + source.normal.z * normalOffset,
      };
      initialize(position, this.random,cell);
    }
  }

  reset({ seed = this._seed } = {}) {
    validateParticleSeed(seed);
    this._seed = seed;
    this._randomState = (seed ^ this.salt) >>> 0;
    this._birthBudget = 0;
    this.droppedBirths = 0;
    this.missedSamples=0;
  }
}

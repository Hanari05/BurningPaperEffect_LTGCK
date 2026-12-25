import { DEFAULT_RUNTIME, DEFAULT_WIND } from '../config/defaults.js';

/** Gió đồ họa trên mặt X/Z; lực nâng do nhiệt thuộc từng effect. */
export class WindField {
  constructor({ speed = DEFAULT_WIND.speed, angleDeg = DEFAULT_WIND.angleDeg,
    gustStrength = DEFAULT_WIND.gustStrength, seed = DEFAULT_RUNTIME.seed } = {}) {
    this._settings = { ...DEFAULT_WIND };
    this.setSettings({ speed, angleDeg, gustStrength });
    this.reset({ seed });
  }

  setSettings({ speed = this._settings.speed, angleDeg = this._settings.angleDeg,
    gustStrength = this._settings.gustStrength } = {}) {
    if (!Number.isFinite(speed) || speed < 0 || speed > 0.5
      || !Number.isFinite(angleDeg) || angleDeg < 0 || angleDeg >= 360
      || !Number.isFinite(gustStrength) || gustStrength < 0 || gustStrength > 1) {
      throw new RangeError('Gió cần speed thuộc [0, 0.5], angleDeg thuộc [0, 360), gustStrength thuộc [0, 1]');
    }
    // Chỉ áp dụng sau khi cả bộ thông số hợp lệ.
    this._settings = { speed, angleDeg, gustStrength };
  }

  get maxSpeed() { return this._settings.speed * (1+this._settings.gustStrength); }

  sample(position, simTime) {
    if (![position?.x, position?.y, position?.z, simTime].every(Number.isFinite)) {
      throw new RangeError('Vị trí và simTime phải hữu hạn');
    }
    const { speed, angleDeg, gustStrength } = this._settings;
    if (speed === 0) return { x: 0, y: 0, z: 0 };
    const angle = angleDeg * Math.PI / 180;
    // Chu kỳ thời gian 4 giây, bước sóng không gian 0.5 m theo X và Z.
    // speed là tốc độ nền; gain [0, 2] có thể làm gió giật gấp đôi nền.
    const wave = simTime * (2 * Math.PI / 4)
      + position.x * (2 * Math.PI / 0.5) + position.z * (2 * Math.PI / 0.5) + this._phase;
    const gain = 1 + gustStrength * Math.sin(wave);
    return { x: speed * Math.cos(angle) * gain, y: 0, z: speed * Math.sin(angle) * gain };
  }

  reset({ seed = this._seed } = {}) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      throw new RangeError('seed phải là uint32');
    }
    // Trộn seed thành pha cố định, không có bộ đếm hay PRNG thay đổi khi sample.
    const mixedSeed = Math.imul(seed, 0x9e3779b1) >>> 0;
    this._seed = seed;
    this._phase = mixedSeed / 0x100000000 * 2 * Math.PI;
  }
}

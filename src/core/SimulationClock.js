import { DEFAULT_RUNTIME } from '../config/defaults.js';

/** Đồng hồ bước cố định. Chủ sở hữu: TV1. */
export class SimulationClock {
  constructor({ fixedDt = DEFAULT_RUNTIME.fixedDt,
    maxWallDt = DEFAULT_RUNTIME.maxWallDt,
    maxSubsteps = DEFAULT_RUNTIME.maxSubsteps } = {}) {
    if (!(Number.isFinite(fixedDt) && fixedDt > 0 && Number.isFinite(maxWallDt) && maxWallDt > 0
      && Number.isInteger(maxSubsteps) && maxSubsteps > 0)) throw new RangeError('Cấu hình đồng hồ không hợp lệ');
    Object.assign(this, { fixedDt, maxWallDt, maxSubsteps });
    this.reset();
  }

  reset() { this.simTime = 0; this.accumulator = 0; }
  clearBacklog() { this.accumulator = 0; }

  advance(wallDt, { paused = false, timeScale = 1 } = {}, tick = () => {}) {
    if (!Number.isFinite(wallDt) || wallDt < 0) throw new RangeError('wallDt phải >= 0');
    if (!Number.isFinite(timeScale) || timeScale < 0.25 || timeScale > 4) throw new RangeError('timeScale phải thuộc [0.25, 4]');
    if (paused) {
      this.clearBacklog();
      return { steps: 0, simTime: this.simTime, alpha: 0, droppedSimulationSeconds: 0 };
    }
    const acceptedWallDt = Math.min(wallDt, this.maxWallDt);
    let droppedSimulationSeconds = (wallDt - acceptedWallDt) * timeScale;
    this.accumulator += acceptedWallDt * timeScale;
    let steps = 0;
    while (this.accumulator + 1e-12 >= this.fixedDt && steps < this.maxSubsteps) {
      const nextTime = this.simTime + this.fixedDt;
      tick(this.fixedDt, nextTime);
      this.simTime = nextTime;
      this.accumulator = Math.max(0, this.accumulator - this.fixedDt);
      steps += 1;
    }
    if (this.accumulator + 1e-12 >= this.fixedDt) {
      const skipped = Math.floor((this.accumulator + 1e-12) / this.fixedDt) * this.fixedDt;
      this.accumulator = Math.max(0, this.accumulator - skipped);
      droppedSimulationSeconds += skipped;
    }
    return { steps, simTime: this.simTime, alpha: this.accumulator / this.fixedDt, droppedSimulationSeconds };
  }
}

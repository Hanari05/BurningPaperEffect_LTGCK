const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'lifetime', 'size', 'alpha'];

/** Quản lý slot hạt dùng chung; effect chịu trách nhiệm cập nhật vòng đời. */
export class ParticlePool {
  constructor(capacity) {
    if (!Number.isSafeInteger(capacity) || capacity <= 0) {
      throw new RangeError('capacity phải là số nguyên dương');
    }
    this.capacity = capacity;
    this.arrays = Object.fromEntries(FIELDS.map(field => [field, new Float32Array(capacity)]));
    this._alive = new Uint8Array(capacity);
    this._free = [];
    this._iterationDepth = 0;
    this.reset();
  }

  acquire() {
    if (this._iterationDepth > 0) throw new Error('Không acquire trong forEachAlive');
    if (this._free.length === 0) return -1;
    const id = this._free.pop();
    for (const field of FIELDS) this.arrays[field][id] = 0;
    this._alive[id] = 1;
    this.aliveCount += 1;
    return id;
  }

  release(id) {
    if (!Number.isInteger(id) || id < 0 || id >= this.capacity || !this._alive[id]) return false;
    this._alive[id] = 0;
    this._free.push(id);
    this.aliveCount -= 1;
    return true;
  }

  forEachAlive(callback) {
    this._iterationDepth += 1;
    try {
      // Duyệt slot cố định: thu hồi slot hiện tại không làm dịch các slot khác.
      for (let id = 0; id < this.capacity; id++) {
        if (this._alive[id]) callback(id);
      }
    } finally {
      this._iterationDepth -= 1;
    }
  }

  reset() {
    for (const field of FIELDS) this.arrays[field].fill(0);
    this._alive.fill(0);
    this._free.length = 0;
    // Xếp ngược để lần cấp phát đầu trả về slot 0.
    for (let id = this.capacity - 1; id >= 0; id--) this._free.push(id);
    this.aliveCount = 0;
  }
}

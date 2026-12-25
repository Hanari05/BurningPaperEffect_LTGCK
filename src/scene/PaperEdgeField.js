// Narrow-band signed distance in fine texels. R8 encodes d as 128 + 32*d.
// Only changed mask samples can affect distances within this radius.
const R = 4;
const offsets = [];
for (let y = -R; y <= R; y++) {
  for (let x = -R; x <= R; x++) {
    const radius = Math.hypot(x, y);
    if (radius > 0 && radius < R + 0.5) {
      offsets.push({ x, y, distance: Math.round((radius - 0.5) * 32) });
    }
  }
}
offsets.sort((a, b) => a.distance - b.distance);

export class PaperEdgeField {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    const size = cols * rows;
    this.data = new Uint8Array(size).fill(255);
    this.previous = new Uint8Array(size).fill(255);
    this.dirty = new Uint8Array(size);
    this.queue = new Uint32Array(size);
  }

  sync({ data, cols, rows }) {
    if (cols !== this.cols || rows !== this.rows || data.length !== cols * rows) {
      throw new RangeError('Mặt nạ và trường khoảng cách khác kích thước');
    }
    const { previous, dirty, queue } = this;
    // A reset or a fully consumed sheet needs no nearest-neighbour search.
    if (data[0] === data[data.length - 1] && data.indexOf(255 - data[0]) === -1) {
      if (previous.indexOf(255 - data[0]) === -1) return false;
      previous.fill(data[0]);
      this.data.fill(data[0] ? 255 : 1);
      return true;
    }
    let count = 0;
    // Compare four mask samples at once. Preserve byte order for changed
    // groups and support small, unaligned fixture masks.
    const words = data.byteOffset % 4 === 0 ? Math.floor(data.length/4) : 0;
    const now = new Uint32Array(data.buffer,words ? data.byteOffset : 0,words);
    const prev = new Uint32Array(this.previous.buffer,this.previous.byteOffset,words);
    for (let i=0; i<data.length; i++) {
      if (!(i&3) && (i>>>2)<words && now[i>>>2]===prev[i>>>2]) { i+=3; continue; }
      if (data[i] === previous[i]) continue;
      previous[i] = data[i];
      const x = i % cols, y = (i - x) / cols;
      const left = Math.max(0, x - R), right = Math.min(cols - 1, x + R);
      for (let j = Math.max(0, y - R); j <= Math.min(rows - 1, y + R); j++) {
        for (let k = j * cols + left; k <= j * cols + right; k++) {
          if (dirty[k]) continue;
          dirty[k] = 1;
          queue[count++] = k;
        }
      }
    }
    for (let n = 0; n < count; n++) {
      const i = queue[n], x = i % cols, y = (i - x) / cols;
      dirty[i] = 0;
      let d = 127;
      for (let j = 0; j < offsets.length; j++) {
        const o = offsets[j], u = x + o.x, v = y + o.y;
        // The sheet boundary is not a burn hole.
        if (u < 0 || v < 0 || u >= cols || v >= rows) continue;
        if (data[v * cols + u] !== data[i]) {
          d = o.distance;
          break;
        }
      }
      this.data[i] = 128 + (data[i] ? d : -d);
    }
    return count > 0;
  }

  // Match the GPU's linear sampling and clamp-to-edge coordinates for picking.
  linear(x, y) {
    const { cols, rows, data } = this;
    x = Math.max(0, Math.min(cols - 1, x));
    y = Math.max(0, Math.min(rows - 1, y));
    const a = Math.floor(x), b = Math.floor(y);
    const i = b * cols + a, j = Math.min(b + 1, rows - 1) * cols + a;
    const dx = a < cols - 1 ? 1 : 0;
    const low = data[i] + (data[i + dx] - data[i]) * (x - a);
    const high = data[j] + (data[j + dx] - data[j]) * (x - a);
    return (low + (high - low) * (y - b) - 128) / 32;
  }

  // Keep in sync with paperDistance() in paper.frag.glsl.
  distance(u, v) {
    const x = u * this.cols - 0.5, y = v * this.rows - 0.5;
    const s = 0.65;
    const mean = (this.linear(x - s, y - s) + this.linear(x + s, y - s)
      + this.linear(x - s, y + s) + this.linear(x + s, y + s)) * 0.25;
    const grain = 0.12 * Math.sin(1.7 * x + Math.sin(1.3 * y)) * Math.sin(2.1 * y - 0.8 * x);
    return 0.4 * this.linear(x, y) + 0.6 * mean + grain;
  }
}

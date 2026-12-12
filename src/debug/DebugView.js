const labels = { fire: 'Lửa', smoke: 'Khói', embers: 'Tàn' };
const modes = { fixture: 'Cảnh mẫu', intact: 'Giấy nguyên', simulation: 'Mô phỏng' };

export class DebugView {
  constructor(root) {
    this.outputs = Object.fromEntries([...root.querySelectorAll('[data-stat]')]
      .map(node => [node.dataset.stat, node]));
    this.resetMeasurements();
  }

  resetMeasurements() {
    this.frames = 0;
    this.elapsed = 0;
    this.cpuMs = 0;
    this.dropped = 0;
    this.fps = '—';
    this.frameCost = '—';
    this.dirty = true;
  }

  sync({ wallDt, cpuMs, tick, snapshot, mode, sourceCount, effects, rendererInfo }) {
    if (wallDt > 0) {
      this.elapsed += wallDt;
      this.cpuMs += cpuMs;
      this.frames += 1;
    }
    this.dropped += tick.droppedSimulationSeconds;
    if (!this.dirty && this.elapsed < 0.5) return;
    if (this.elapsed >= 0.5) {
      this.fps = (this.frames / this.elapsed).toFixed(1);
      this.frameCost = (this.cpuMs / this.frames).toFixed(2);
      this.elapsed = this.frames = this.cpuMs = 0;
    }

    const { render, memory, programs } = rendererInfo;
    const stats = {
      mode: modes[mode], time: `${snapshot.simTime.toFixed(2)} s`, revision: snapshot.revision,
      sources: sourceCount, fps: this.fps, cpu: `${this.frameCost} ms`, dropped: `${this.dropped.toFixed(3)} s`,
      gpu: `${render.calls} lượt vẽ · ${memory.geometries} hình học · ${memory.textures} texture · ${programs?.length ?? 0} chương trình`,
      particles: Object.entries(effects).map(([name, effect]) => {
        const { alive, capacity, droppedBirths } = effect.getStats();
        return `${labels[name]} ${alive}/${capacity} (${droppedBirths} bỏ)`;
      }).join(' · '),
    };
    for (const [name, value] of Object.entries(stats)) this.outputs[name].textContent = value;
    this.dirty = false;
  }
}

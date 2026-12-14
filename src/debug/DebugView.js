const labels = { fire: 'Lửa', smoke: 'Khói', embers: 'Tàn' };
const modes = { fixture: 'Cảnh mẫu', intact: 'Giấy nguyên', simulation: 'Mô phỏng' };
const phases = {
  unburned: 'Giấy nguyên', heating: 'Đang nóng', flaming: 'Đang cháy', smoldering: 'Âm ỉ',
  cooling: 'Đang nguội', spent: 'Tro trơ', gone: 'Đã thủng',
};

export class DebugView {
  constructor(root) {
    this.selection = root.querySelector('#selection');
    this.outputs = Object.fromEntries([...root.querySelectorAll('[data-stat]')]
      .map(node => [node.dataset.stat, node]));
    this.resetMeasurements();
  }

  selectCell(selection) {
    this.selected = selection?.cell
      ? { id: selection.cell.cellId, u: selection.u, v: selection.v }
      : null;
    this.dirty = true;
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

  sync({ wallDt, cpuMs, tick, snapshot, mode, sourceCount, lightIntensity, effects, rendererInfo }) {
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

    if (this.selected) {
      const { id, u, v } = this.selected;
      const { phase, coverage } = snapshot.cells[id];
      this.selection.textContent = `Ô ${id} · ${phases[phase]} · UV (${u.toFixed(3)}, ${v.toFixed(3)}) · Còn ${Math.round(coverage * 100)}%`;
    } else {
      this.selection.textContent = 'Chưa chọn ô.';
    }
    const { render, memory, programs } = rendererInfo;
    const stats = {
      mode: modes[mode], time: `${snapshot.simTime.toFixed(2)} s`, revision: snapshot.revision,
      sources: sourceCount, light: lightIntensity.toFixed(4),
      fps: this.fps, cpu: `${this.frameCost} ms`, dropped: `${this.dropped.toFixed(3)} s`,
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

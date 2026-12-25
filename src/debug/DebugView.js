const labels = { fire: 'Lửa', smoke: 'Khói', ribbons: 'Sợi khói', embers: 'Tàn' };
const modes = { fixture: 'Cảnh mẫu', intact: 'Giấy nguyên', ready: 'Chưa châm', running: 'Đang chạy', paused: 'Tạm dừng', finished: 'Đã tàn' };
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
    this.steps = this.stepMs = 0;
    this.stepCost = '—';
    this.frames = 0;
    this.elapsed = 0;
    this.cpuMs = 0;
    this.dropped = 0;
    this.fps = '—';
    this.frameCost = '—';
    this.dirty = true;
  }

  sync({ ash, wallDt, cpuMs, tick, snapshot, mode, stepMs, mask, sourceCount, lightIntensity, effects, rendererInfo }) {
    if (mode !== this.mode) {
      this.mode = mode;
      this.outputs.mode.dataset.state = mode;
      this.dirty = true;
    }
    this.steps += tick.steps;
    this.stepMs += stepMs;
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
      this.stepCost = this.steps ? (this.stepMs / this.steps).toFixed(2) + ' ms' : '—';
      this.stepMs = this.steps = 0;
      this.elapsed = this.frames = this.cpuMs = 0;
    }

    if (this.selected) {
      const { id, u, v } = this.selected;
      const { phase, coverage, present } = mask.sample(u, v);
      this.selection.textContent = `Ô ${id} · ${present ? phases[phase] : phases.gone} · UV (${u.toFixed(3)}, ${v.toFixed(3)}) · Ô còn ${Math.round(coverage * 100)}%`;
    } else {
      this.selection.textContent = 'Chưa chọn ô.';
    }
    const { render, memory, programs } = rendererInfo;
    const particles = Object.entries(effects).map(([name, effect]) => [labels[name], effect.getStats()]);
    const counts = key => particles.filter(([, s]) => Number.isFinite(s[key]))
      .map(([label, s]) => label + ' ' + s[key]).join(' · ') || '—';
    const stats = {
      ...(this.outputs.falling ? {falling: ash?.airborne ?? 0, settled: ash?.settled ?? 0} : {}),
      stepCpu: this.stepCost, births: counts('droppedBirths'), missed: counts('missedSamples'),
      mode: modes[mode], time: `${snapshot.simTime.toFixed(2)} s`, revision: snapshot.revision,
      sources: sourceCount, light: lightIntensity.toFixed(4),
      fps: this.fps, cpu: `${this.frameCost} ms`, dropped: `${this.dropped.toFixed(3)} s`,
      gpu: `${render.calls} lượt vẽ · ${memory.geometries} hình học · ${memory.textures} texture · ${programs?.length ?? 0} chương trình`,
      particles: particles.map(([label, s]) => label + ' ' + s.alive + '/' + s.capacity).join(' · '),
    };
    for (const [name, value] of Object.entries(stats)) this.outputs[name].textContent = value;
    this.dirty = false;
  }
}

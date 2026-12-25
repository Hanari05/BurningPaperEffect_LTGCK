import { DEFAULT_RUNTIME } from '../config/defaults.js';
import { DEFAULT_QUALITY, QUALITY_PRESETS } from '../config/qualityPresets.js';
import { PaperMask } from '../scene/PaperMask.js';
import { PaperSurface } from '../scene/PaperSurface.js';
import { assertSnapshot } from '../shared/assertSnapshot.js';
import { SimulationClock } from './SimulationClock.js';

const restartsRun = ({ type }) => type === 'reset' || type === 'load-fixture';

/** Sở hữu một đồng hồ và một vòng RAF cho cả cảnh. Mô hình/hiệu ứng được truyền qua API chung. */
export class SceneController {
  constructor({ model, preview, view, wind, fireLight, createEffects, debug, onIgnition, onError, onFinish }) {
    Object.assign(this, { model, preview, view, wind, fireLight, createEffects, debug, onIgnition, onError, onFinish });
    this.clock = new SimulationClock();
    this.settings = { paused: DEFAULT_RUNTIME.paused, timeScale: DEFAULT_RUNTIME.timeScale };
    this.commands = [];
    this.runState = 'ready';
    this.snapshot = this.readSnapshot(0, true);
    this.surface = view.surface ?? new PaperSurface(this.snapshot.surface);
    this.mask = new PaperMask(this.snapshot, view.paperMaterial.edge);
    this.sources = this.surface.createSources(this.snapshot);
    this.pendingQuality = null;
    this.setQuality(DEFAULT_QUALITY);
  }

  enqueue(command) { this.commands.push(command); }

  isResetPending() { return this.commands.some(command => command.type === 'reset'); }

  readSnapshot(expectedTime, validate = false) {
    const snapshot = this.model.getSnapshot();
    if (validate) assertSnapshot(snapshot);
    if (!Number.isFinite(snapshot.simTime) || Math.abs(snapshot.simTime - expectedTime) > 1e-6) {
      throw new Error('Snapshot và SimulationClock đang lệch thời gian mô phỏng.');
    }
    return snapshot;
  }

  setQuality(quality) {
    if (!Object.hasOwn(QUALITY_PRESETS, quality) || quality === this.quality) return;
    const preset = QUALITY_PRESETS[quality];
    const effects = this.createEffects(preset, this.snapshot.seed);
    for (const effect of Object.values(this.effects ?? {})) effect.dispose();
    this.effects = effects;
    this.quality = quality;
    this.view.setPixelRatioLimit(preset.pixelRatio);
    this.debug.resetMeasurements();
  }

  syncPaper() {
    this.surface.syncMesh?.();
    this.view.paperMaterial.sync(this.snapshot);
    this.mask.sync(this.snapshot);
  }

  resetRun(type, seed) {
    if (type === 'load-fixture') this.preview.loadFixture({ seed });
    else this.model.reset({ seed });

    this.runState = 'ready';
    this.clock.reset();
    this.snapshot = this.readSnapshot(0, true);
    if (this.pendingQuality) {
      this.setQuality(this.pendingQuality);
      this.pendingQuality = null;
      this.onQuality?.(this.quality, null);
    }
    this.sources = this.surface.createSources(this.snapshot);
    for (const effect of Object.values(this.effects)) effect.reset({ seed: this.snapshot.seed });
    this.view.ash?.reset(this.snapshot);
    this.fireLight.reset();
    this.wind.reset({ seed: this.snapshot.seed });
    this.syncPaper();
    this.debug.resetMeasurements();
    this.onIgnition({ reason: type });
  }

  drainCommands() {
    const commands = this.commands.splice(0);
    const lastRestart = commands.findLastIndex(command => restartsRun(command)
      && (command.type !== 'load-fixture' || this.preview));
    let rebaseTime = false;
    commands.forEach(({ type, payload = {} }, index) => {
      switch (type) {
        case 'ignite':
          if (index > lastRestart) {
            const result = this.preview ? { accepted: false, reason: 'preview' } : this.model.ignite(payload);
            if (result.accepted) this.runState = 'running';
            this.onIgnition(result, payload);
          }
          break;
        case 'reset':
        case 'load-fixture':
          if (type === 'load-fixture' && !this.preview) break;
          this.resetRun(type, payload.seed ?? this.snapshot.seed);
          rebaseTime = true;
          break;
        case 'set-paused':
          if (this.settings.paused !== payload.paused) {
            this.settings.paused = payload.paused;
            this.clock.clearBacklog();
            this.debug.resetMeasurements();
            rebaseTime = true;
          }
          break;
        case 'set-wind': this.wind.setSettings(payload); break;
        case 'set-time-scale': this.settings.timeScale = payload.timeScale; break;
        case 'set-debug-mode': this.view.paperMaterial.setDebugMode(payload.mode); break;
        case 'set-quality': {
          const next = payload.quality;
          if (!Object.hasOwn(QUALITY_PRESETS, next)) break;
          // A pool owns its particles. Do not replace it while the scene is in use.
          if (this.runState === 'ready' || this.preview) this.setQuality(next);
          this.pendingQuality = next === this.quality ? null : next;
          this.onQuality?.(this.quality, this.pendingQuality);
          break;
        }
        case 'set-view': this.view.setCameraView(payload.view); break;
      }
    });
    return rebaseTime;
  }

  frame(wallDt) {
    const frameStart = performance.now();
    const rebaseTime = this.drainCommands();
    const effects = Object.values(this.effects);
    // Keep the render loop and event queue alive even when simulation time is frozen.
    const paused = this.settings.paused || (!this.preview && this.runState !== 'running');
    let stepMs = 0;
    const tick = this.clock.advance(rebaseTime ? 0 : wallDt, { ...this.settings, paused }, (dt, nextTime) => {
      const start = performance.now();
      this.model.step(dt);
      this.snapshot = this.readSnapshot(nextTime);
      if (!this.preview) this.sources = this.surface.createSources(this.snapshot);
      const context = { simTime: nextTime, snapshot: this.snapshot, sources: this.sources, wind: this.wind, surface: this.surface };
      for (const effect of effects) effect.step(dt, context);
      if (!this.preview) this.view.ash?.step(dt, context);
      stepMs += performance.now() - start;
    });
    if (tick.steps > 0 && !this.preview) this.syncPaper();
    for (const effect of effects) effect.sync(tick.alpha);
    if (this.runState === 'finished' && !this.settings.paused && !rebaseTime) {
      this.view.ash?.afterBurn(Math.min(.1,wallDt)*this.settings.timeScale,this.wind,this.snapshot.simTime);
    }
    this.view.ash?.sync();
    const ash = this.view.ash?.getStats();
    this.fireLight.sync(this.snapshot, this.sources);
    if (tick.steps && !this.preview && this.runState === 'running'
        && this.model.hasPendingActivity?.() === false
        && this.fireLight.light.intensity === 0
        && (!ash || ash.alive === 0)
        && effects.every(effect => effect.getStats().alive === 0)) {
      this.runState = 'finished';
      this.onFinish?.();
      this.clock.clearBacklog();
    }
    this.view.render();
    this.debug.sync({
      wallDt: rebaseTime ? 0 : wallDt, cpuMs: performance.now() - frameStart, tick,
      snapshot: this.snapshot, stepMs, mask: this.mask,
      mode: this.settings.paused ? 'paused' : (this.preview?.mode ?? this.runState),
      sourceCount: this.sources.length, lightIntensity: this.fireLight.light.intensity,
      ash, effects: this.effects, rendererInfo: this.view.renderer.info,
    });
  }

  animate = timestamp => {
    this.rafId = undefined;
    const wallDt = this.timestamp === undefined ? 0 : (timestamp - this.timestamp) / 1000;
    this.timestamp = timestamp;
    try {
      this.frame(wallDt);
      this.rafId = requestAnimationFrame(this.animate);
    } catch (error) {
      this.onError(error);
    }
  };

  setVisible(visible) {
    if (this.disposed) return;
    if (this.rafId !== undefined) cancelAnimationFrame(this.rafId);
    this.rafId = undefined;
    this.timestamp = undefined;
    this.clock.clearBacklog();
    this.debug.resetMeasurements();
    if (visible) this.rafId = requestAnimationFrame(this.animate);
  }

  dispose() {
    if (this.disposed) return;
    this.setVisible(false);
    this.disposed = true;
    for (const effect of Object.values(this.effects)) effect.dispose();
    this.fireLight.dispose();
    this.model.dispose?.();
    this.commands.length = 0;
  }
}

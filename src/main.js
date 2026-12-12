import './styles.css';
import fixture from '../docs/fixtures/paper-snapshot.v2.json';
import { DEFAULT_RUNTIME, DEFAULT_SURFACE, DEFAULT_WIND } from './config/defaults.js';
import { FixturePreview } from './core/FixturePreview.js';
import { SceneController } from './core/SceneController.js';
import { DebugView } from './debug/DebugView.js';
import { FixtureFlame } from './debug/FixtureFlame.js';
import { EmberEffect } from './effects/EmberEffect.js';
import { SmokeEffect } from './effects/SmokeEffect.js';
import { WindField } from './environment/WindField.js';
import { IgnitionController } from './interaction/IgnitionController.js';
import { createScene } from './scene/createScene.js';
import { assertSnapshot } from './shared/assertSnapshot.js';
import { Controls } from './ui/Controls.js';

// Khi nhánh của TV1/TV2 được ghép, Vite nhúng export đã chốt ngay khi build.
const combustionPath = './simulation/CombustionModel.js';
const firePath = './effects/FireEffect.js';
const modelModules = import.meta.glob('./simulation/CombustionModel.js', { eager: true, import: 'CombustionModel' });
const fireModules = import.meta.glob('./effects/FireEffect.js', { eager: true, import: 'FireEffect' });
const CombustionModel = modelModules[combustionPath];
const FireEffect = fireModules[firePath] ?? FixtureFlame;

const root = document.querySelector('#app');
const canvas = root.querySelector('#scene');
const lifetime = new AbortController();
const { signal } = lifetime;
let view;
let controller;

function dispose() {
  lifetime.abort();
  controller?.dispose();
  view?.dispose();
  view = undefined;
}

function showError(error) {
  dispose();
  const message = root.querySelector('#error');
  message.hidden = false;
  message.textContent = `Không mở được cảnh PaperFire. ${error.message}`;
  console.error(error);
}

try {
  const options = { surface: DEFAULT_SURFACE, seed: DEFAULT_RUNTIME.seed };
  const preview = CombustionModel ? undefined : new FixturePreview(fixture, options);
  const model = preview ?? new CombustionModel(options);
  const snapshot = assertSnapshot(model.getSnapshot());
  view = createScene(canvas, snapshot);
  const { scene, camera, paper } = view;
  const wind = new WindField({ ...DEFAULT_WIND, seed: snapshot.seed });
  const enqueue = command => controller.enqueue(command);
  const controls = new Controls(root, { enqueue, preview, signal });
  controller = new SceneController({
    model, preview, view, wind, debug: new DebugView(root), onError: showError,
    onIgnition: result => controls.showResult(result),
    createEffects: (preset, seed) => ({
      fire: new FireEffect({ scene, seed, capacity: preset.fire }),
      smoke: new SmokeEffect({ scene, seed, capacity: preset.smoke, parameters: {
        maxRatePerM2: 80000, opacity: 0.08, initialSize: 0.03, growthRate: 0.02,
        lifetimeMin: 1.8, lifetimeMax: 2.8,
      } }),
      embers: new EmberEffect({ scene, seed, capacity: preset.embers, parameters: { maxRatePerM2: 20000 } }),
    }),
  });
  new IgnitionController({ canvas, camera, paper, mask: controller.mask, enqueue, signal,
    onSelection: selection => controls.showSelection(selection) });
  document.addEventListener('visibilitychange', () => controller.setVisible(!document.hidden), { signal });
  window.addEventListener('pagehide', event => {
    if (event.persisted) controller.setVisible(false);
    else dispose();
  }, { signal });
  window.addEventListener('pageshow', event => {
    if (event.persisted) controller.setVisible(!document.hidden);
  }, { signal });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    controller.setVisible(false);
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => controller.setVisible(!document.hidden), { signal });
  controller.setVisible(!document.hidden);
  if (import.meta.hot) import.meta.hot.dispose(dispose);
} catch (error) {
  showError(error);
}

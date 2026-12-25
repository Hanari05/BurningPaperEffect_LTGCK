import './styles.css';
import { bindPresentation } from './ui/Presentation.js';
import { DEFAULT_RUNTIME, DEFAULT_SURFACE, DEFAULT_WIND } from './config/defaults.js';
import { createParticleEffects } from './core/createParticleEffects.js';
import { SceneController } from './core/SceneController.js';
import { DebugView } from './debug/DebugView.js';
import { FireLight } from './effects/FireLight.js';
import { WindField } from './environment/WindField.js';
import { IgnitionController } from './interaction/IgnitionController.js';
import { createScene } from './scene/createScene.js';
import { assertSnapshot } from './shared/assertSnapshot.js';
import { CombustionModel } from './simulation/CombustionModel.js';
import { Controls } from './ui/Controls.js';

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
  const model = new CombustionModel({ surface: DEFAULT_SURFACE, seed: DEFAULT_RUNTIME.seed, parameters: { maskSubdivision: 8 } });
  const snapshot = assertSnapshot(model.getSnapshot());
  view = createScene(canvas, snapshot);
  const toggle = root.querySelector('#ash-toggle');
  toggle.addEventListener('click', () => {
    const visible = toggle.getAttribute('aria-pressed') !== 'true';
    for (const part of view.ash.parts) part.visible = visible;
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.textContent = visible ? 'Ẩn tro' : 'Hiện tro';
  }, {signal});
  const { scene, camera, paper } = view;
  const wind = new WindField({ ...DEFAULT_WIND, seed: snapshot.seed });
  const enqueue = command => controller.enqueue(command);
  const controls = new Controls(root, { enqueue, signal });
  const debug = new DebugView(root);
  controller = new SceneController({
    model, view, wind, debug, onError: showError,
    onFinish: () => controls.showResult({ reason: 'finished' }),
    // Sàn chỉ cách giấy 3,6 cm. Giới hạn quầng sáng để vẫn thấy lỗ thủng.
    fireLight: new FireLight({ scene, parameters: { intensityScale: 32, distance: 0.32 } }),
    onIgnition: (result, payload) => {
      if (result.reason === 'reset') debug.selectCell(null);
      if (result.accepted) {
        const { u, v } = payload;
        debug.selectCell({ u, v, cell: controller.mask.sample(u, v) });
      }
      controls.showResult(result);
    },
    createEffects: (preset, seed) => createParticleEffects(scene, preset, seed),
  });
  bindPresentation(root, controller, view, signal);
  const picking = new IgnitionController({ canvas, camera, paper, mask: controller.mask, enqueue, signal,
    isResetPending: () => controller.isResetPending(),
    onSelection: selection => {
      debug.selectCell(selection);
      controls.showResult(selection);
    } });
  root.querySelector('#ignite-center').addEventListener('click',
    () => picking.selectUV({ x: 0.5, y: 0.5 }), { signal });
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FixturePreview } from '../src/core/FixturePreview.js';
import { SceneController } from '../src/core/SceneController.js';
import { IgnitionController } from '../src/interaction/IgnitionController.js';
import { PaperMask } from '../src/scene/PaperMask.js';

const fixture = JSON.parse(readFileSync(new URL('../docs/fixtures/paper-snapshot.v2.json', import.meta.url), 'utf8'));

function setup({ real = false } = {}) {
  const preview = new FixturePreview(fixture);
  const events = [];
  const model = real ? {
    getSnapshot: () => preview.getSnapshot(),
    step: dt => { events.push('model step'); preview.step(dt); },
    ignite: ({ u }) => {
      events.push(['model ignite', u]);
      return u === 0.1 ? { accepted: false, reason: 'hole' } : { accepted: true, reason: 'accepted' };
    },
    reset: options => { events.push('model reset'); preview.reset(options); },
    dispose: () => events.push('model dispose'),
  } : preview;
  const view = {
    renderer: { info: {} },
    paperMaterial: { sync: snapshot => events.push(['paper', snapshot.revision]) },
    render: () => events.push('render'),
    setPixelRatioLimit: limit => events.push(['dpr', limit]),
  };
  const controller = new SceneController({
    model, preview: real ? undefined : preview, view,
    fireLight: {
      light: { intensity: 0 },
      sync: (snapshot, sources) => events.push(['light sync', snapshot.revision, sources.length]),
      reset: () => events.push('light reset'),
      dispose: () => events.push('light dispose'),
    },
    wind: { setSettings: payload => events.push(['wind settings', payload]), reset: () => events.push('wind reset') },
    debug: { resetMeasurements() {}, sync() {} }, onIgnition: result => events.push(['result', result.reason]),
    createEffects: preset => ({ smoke: {
      step: (dt, context) => events.push(['effect', dt, context.simTime, context.snapshot.simTime]),
      sync: () => events.push('effect sync'), reset: () => events.push('effect reset'),
      dispose: () => events.push(['effect dispose', preset.smoke]),
    } }),
  });
  events.length = 0;
  const send = (type, payload) => controller.enqueue({ type, payload });
  return { controller, events, send, preview };
}

test('fixture 64×48 có lỗ, nguồn chỉ khói và reset sang giấy nguyên', () => {
  const { controller, send, preview } = setup();
  const { surface, cells } = preview.getSnapshot();
  assert.deepEqual([surface.cols, surface.rows], [64, 48]);
  assert.ok(controller.sources.some(source => source.smokeIntensity > 0 && source.fireIntensity === 0));
  const hole = cells.find(cell => cell.phase === 'gone');
  assert.equal(controller.mask.sample(hole.u, hole.v).present, false);
  controller.frame(1 / 60);
  assert.equal(fixture.simTime, 0);
  send('reset');
  controller.frame(0.1);
  assert.equal(preview.getSnapshot().simTime, 0);
  assert.ok(preview.getSnapshot().cells.every(cell => cell.coverage === 1 && cell.fuel === 1));
  assert.equal(controller.mask.sample(hole.u, hole.v).ignitable, true);
  assert.deepEqual(controller.sources, []);
  send('load-fixture');
  controller.frame(0);
  assert.equal(controller.mask.sample(hole.u, hole.v).present, false);
});

test('picking bỏ lỗ và tro, chỉ xếp lệnh châm cho ô hợp lệ', () => {
  const selections = [];
  const commands = [];
  const picking = new IgnitionController({ canvas: new EventTarget(), mask: new PaperMask(fixture),
    enqueue: command => commands.push(command), onSelection: selection => selections.push(selection) });
  picking.selectUV();
  for (const phase of ['gone', 'spent', 'unburned']) {
    const { u, v } = fixture.cells.find(cell => cell.phase === phase);
    picking.selectUV({ x: u, y: v });
  }
  assert.deepEqual(selections.map(selection => selection.reason), ['outside', 'hole', 'no-fuel', 'queued']);
  assert.equal(commands.length, 1);
  assert.equal(commands[0].type, 'ignite');
  assert.equal(commands[0].payload.radius, 0.012);
});

test('lệnh áp dụng theo thứ tự trước substep và chuyển tiếp kết quả từ chối của model', () => {
  const { controller, send, events } = setup({ real: true });
  const dt = 1 / 60;
  send('ignite', { u: 0.1 });
  send('set-wind', { speed: 0.2 });
  controller.frame(dt);
  assert.deepEqual(events, [
    ['model ignite', 0.1], ['result', 'hole'], ['wind settings', { speed: 0.2 }],
    'model step', ['effect', dt, dt, dt], ['paper', 1], 'effect sync',
    ['light sync', 1, controller.sources.length], 'render',
  ]);
});

test('reset bỏ ignite trước nó, giữ lựa chọn UI và nhận ignite sau nó dù đang pause', () => {
  const { controller, send, events } = setup({ real: true });
  send('set-time-scale', { timeScale: 2 });
  send('set-paused', { paused: true });
  send('set-quality', { quality: 'low' });
  send('ignite', { u: 0.3 });
  send('reset');
  send('ignite', { u: 0.5 });
  controller.frame(0.1);
  assert.deepEqual(events, [
    ['effect dispose', 1024], ['dpr', 1], 'model reset', 'effect reset', 'light reset', 'wind reset', ['paper', 0],
    ['result', 'reset'], ['model ignite', 0.5], ['result', 'accepted'], 'effect sync', ['light sync', 0, 0], 'render',
  ]);
  assert.equal(controller.settings.timeScale, 2);
  assert.equal(controller.quality, 'low');
  assert.equal(controller.clock.simTime, 0);
  send('set-paused', { paused: false });
  controller.frame(0.1);
  assert.equal(controller.clock.simTime, 0);
  controller.frame(1 / 60);
  assert.equal(controller.clock.simTime, 2 / 60);
});

test('đổi tab và dispose xóa backlog, giữ pause và thu hồi effect một lần', () => {
  const { controller, send, events } = setup({ real: true });
  controller.frame(0.01);
  assert.ok(controller.clock.accumulator > 0);
  controller.setVisible(false);
  assert.equal(controller.clock.accumulator, 0);
  send('set-paused', { paused: true });
  controller.frame(0);
  controller.setVisible(false);
  assert.equal(controller.settings.paused, true);
  controller.dispose();
  controller.dispose();
  assert.equal(events.filter(event => event[0] === 'effect dispose').length, 1);
  assert.equal(events.filter(event => event === 'model dispose').length, 1);
  assert.equal(events.filter(event => event === 'light dispose').length, 1);
});

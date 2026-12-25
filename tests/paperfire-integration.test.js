import { IgnitionController } from '../src/interaction/IgnitionController.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Scene } from 'three';
import { SceneController } from '../src/core/SceneController.js';
import { FireLight } from '../src/effects/FireLight.js';
import { WindField } from '../src/environment/WindField.js';
import { CombustionModel } from '../src/simulation/CombustionModel.js';

register('./helpers/glsl-loader.mjs', import.meta.url);
const { createParticleEffects } = await import('../src/core/createParticleEffects.js');
const { PaperMaterial } = await import('../src/effects/PaperMaterial.js');

test('đổi nhiều lần khi chạy chỉ áp dụng lựa chọn cuối tại reset', t => {
  const { controller, send, advance } = setup(t);
  send('ignite', {u:.5, v:.5});
  advance(2);
  const old = controller.effects;
  send('set-quality',{quality:'low'});
  send('set-quality',{quality:'high'});
  advance(.1);
  assert.equal(controller.effects, old);
  assert.equal(controller.pendingQuality, 'high');
  assert.ok(old.fire.getStats().alive > 0);
  send('reset');
  advance(.1);
  assert.equal(controller.pendingQuality, null);
  assert.equal(controller.quality, 'high');
  assert.notEqual(controller.effects, old);
  const current = controller.effects;
  send('reset');
  advance(.1);
  assert.equal(controller.effects, current);
});

// Dùng model, texture, hệ hạt và đèn thật. Bỏ qua DOM và bước vẽ WebGL.
function setup(t) {
  const scene = new Scene();
  const model = new CombustionModel({ seed: 2026 });
  const paperMaterial = new PaperMaterial(model.getSnapshot());
  const fireLight = new FireLight({ scene });
  const controller = new SceneController({
    model, fireLight, wind: new WindField({ seed: 2026 }),
    createEffects: (preset, seed) => createParticleEffects(scene, preset, seed),
    view: { paperMaterial, renderer: { info: {} }, setPixelRatioLimit() {}, render() {} },
    debug: { resetMeasurements() {}, sync() {} },
    onIgnition() {},
  });
  t.after(() => {
    controller.dispose();
    paperMaterial.dispose();
    assert.equal(scene.children.length, 0);
  });
  const send = (type, payload) => controller.enqueue({ type, payload });
  const advance = seconds => {
    for (let i = 0; i < seconds * 10; i++) controller.frame(0.1);
  };
  return { scene, controller, send, advance, light: fireLight.light, paperMaterial };
}

test('châm giữa giấy, giữ một đèn khi dừng và đổi preset, reset khôi phục cả mask và texture', t => {
  const { scene, controller, send, advance, light, paperMaterial } = setup(t);
  const alive = () => Object.values(controller.effects).map(effect => effect.getStats().alive);
  assert.equal(light.intensity, 0);
  send('ignite', { u: 0.5, v: 0.5 });
  advance(8);
  const center = controller.mask.sample(0.5, 0.5);
  assert.equal(center.present, false);
  assert.equal(paperMaterial.maskData[center.cellId * 4], 0);
  assert.ok(light.intensity > 0);
  assert.ok(alive().every(count => count > 0));
  const original = controller.effects;
  const initialObjects = scene.children.length;
  assert.equal(scene.children.filter(item => item.name === 'SmokeRibbon').length, 1);
  const frozenCounts = alive();
  const before = [controller.snapshot.simTime, light.intensity, ...light.position, ...alive()];
  send('set-paused', { paused: true });
  advance(1);
  assert.deepEqual([controller.snapshot.simTime, light.intensity, ...light.position, ...alive()], before);
  for (const quality of ['high', 'low', 'balanced']) {
    send('set-quality', { quality });
    controller.frame(0);
    assert.deepEqual(scene.children.filter(item => item.isPointLight), [light]);
    assert.equal(light.intensity, before[1]);
    assert.equal(scene.children.length, initialObjects);
    assert.equal(controller.effects, original);
    assert.deepEqual(alive(), frozenCounts);
    assert.equal(controller.pendingQuality, quality === 'balanced' ? null : quality);
  }
  send('reset');
  controller.frame(0.1);
  assert.equal(controller.effects, original);
  assert.equal(controller.snapshot.simTime, 0);
  assert.equal(controller.mask.sample(0.5, 0.5).ignitable, true);
  assert.equal(paperMaterial.maskData[center.cellId * 4], 255);
  assert.equal(light.intensity, 0);
  assert.deepEqual(alive(), [0, 0, 0, 0]);
  assert.equal(controller.effects.ribbons.mesh.visible, false);
});

test('cùng điều kiện sau 10 lượt reset và đổi chất lượng, không nhân đôi đèn', t => {
  const { controller, send, scene } = setup(t);
  for (let i = 0; i < 10; i++) {
    const scale = i % 2 ? 4 : 0.25;
    send('set-quality', { quality: ['low', 'balanced', 'high', 'balanced'][i % 4] });
    send('set-time-scale', { timeScale: scale });
    send('set-paused', { paused: false });
    send('ignite', { u: 0.5, v: 0.5 });
    controller.frame(0);
    for (let j = 0; j < 60; j++) controller.frame(1 / 60);
    assert.ok(Math.abs(controller.snapshot.simTime - scale) < 1e-6);
    send('set-paused', { paused: true });
    controller.frame(0);
    send('reset');
    controller.frame(0);
    assert.equal(controller.snapshot.revision, 0);
    assert.equal(controller.sources.length, 0);
    assert.equal(scene.children.filter(item => item.isPointLight).length, 1);
    for (const effect of Object.values(controller.effects)) {
      const stats = effect.getStats();
      assert.equal(stats.alive, 0);
      if (effect === controller.effects.ribbons) {
        assert.equal(effect.mesh.geometry.drawRange.count, 0);
        assert.equal(scene.children.filter(item => item.name === 'SmokeRibbon').length, 1);
      } else {
        assert.equal(stats.droppedBirths + (stats.missedSamples ?? 0), 0);
      }
    }
  }
});

test('châm gần mép, ánh than còn khi hết lửa, đèn tắt và hạt tự tan khi nguội', t => {
  const { controller, send, advance, light } = setup(t);
  send('ignite', { u: 0.259, v: 0.832 });
  advance(5);
  assert.ok(controller.sources.every(source => source.fireIntensity === 0));
  assert.ok(controller.sources.some(source => source.glowIntensity > 0));
  assert.ok(light.intensity > 0);
  advance(3);
  assert.equal(controller.model.hasPendingActivity(), false);
  assert.ok(controller.effects.smoke.getStats().alive > 0);
  assert.equal(controller.runState, 'running');
  advance(6);
  assert.equal(controller.runState, 'finished');
  assert.equal(controller.sources.length, 0);
  const ended = controller.snapshot.simTime;
  send('set-paused', { paused: true });
  send('ignite', { u: 0.259, v: 0.832 });
  advance(1);
  assert.equal(controller.snapshot.simTime, ended);
  assert.equal(controller.runState, 'running');
  assert.equal(light.intensity, 0);
  for (const effect of Object.values(controller.effects)) assert.equal(effect.getStats().alive, 0);
  send('set-paused', { paused: false });
  advance(1);
  assert.ok(controller.snapshot.simTime > ended);
});

test('châm ngay sau reset dùng giấy mới, châm vào lỗ khi không reset vẫn bị chặn', t => {
  const { controller, send, advance } = setup(t);
  const selections = [];
  const results = [];
  controller.onIgnition = result => results.push(result.reason);
  const picking = new IgnitionController({
    canvas: new EventTarget(), mask: controller.mask,
    isResetPending: () => controller.isResetPending(),
    enqueue: command => controller.enqueue(command),
    onSelection: selection => selections.push(selection.reason),
  });
  const center = { x: 0.5, y: 0.5 };
  picking.selectUV(center);
  advance(7);
  assert.equal(controller.mask.sample(.5, .5).present, false);
  picking.selectUV(center);
  assert.equal(selections.at(-1), 'hole');
  assert.equal(controller.commands.length, 0);

  send('reset');
  picking.selectUV(center);
  controller.frame(.1);
  assert.deepEqual(results.slice(-2), ['reset', 'accepted']);
  assert.equal(controller.runState, 'running');
  assert.equal(controller.snapshot.simTime, 0);
  assert.equal(controller.mask.sample(.5, .5).present, true);
  advance(1);
  assert.ok(controller.effects.fire.getStats().alive > 0);
});

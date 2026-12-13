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
  const before = [controller.snapshot.simTime, light.intensity, ...light.position, ...alive()];
  send('set-paused', { paused: true });
  advance(1);
  assert.deepEqual([controller.snapshot.simTime, light.intensity, ...light.position, ...alive()], before);
  for (const quality of ['high', 'low', 'balanced']) {
    send('set-quality', { quality });
    controller.frame(0);
    assert.deepEqual(scene.children.filter(item => item.isPointLight), [light]);
    assert.equal(light.intensity, before[1]);
    assert.equal(scene.children.length, 4);
  }
  send('reset');
  controller.frame(0.1);
  assert.equal(controller.snapshot.simTime, 0);
  assert.equal(controller.mask.sample(0.5, 0.5).ignitable, true);
  assert.equal(paperMaterial.maskData[center.cellId * 4], 255);
  assert.equal(light.intensity, 0);
  assert.deepEqual(alive(), [0, 0, 0]);
});

test('châm gần mép, ánh than còn khi hết lửa, đèn tắt và hạt tự tan khi nguội', t => {
  const { controller, send, advance, light } = setup(t);
  send('ignite', { u: 0.259, v: 0.832 });
  advance(5);
  assert.ok(controller.sources.every(source => source.fireIntensity === 0));
  assert.ok(controller.sources.some(source => source.glowIntensity > 0));
  assert.ok(light.intensity > 0);
  advance(9);
  assert.equal(controller.sources.length, 0);
  assert.equal(light.intensity, 0);
  for (const effect of Object.values(controller.effects)) assert.equal(effect.getStats().alive, 0);
});

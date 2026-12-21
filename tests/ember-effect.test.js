import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EmberEffect } from '../src/effects/EmberEffect.js';
import { SmokeEffect } from '../src/effects/SmokeEffect.js';
import { PaperSurface } from '../src/scene/PaperSurface.js';
import { WindField } from '../src/environment/WindField.js';

function setup({ capacity = 32, seed = 42, cols = 4, rows = 2, parameters = {} } = {}) {
  const scene = new THREE.Scene();
  const surface = { id: 'paper-sheet', length: 0.4, width: 0.2, height: 0.035, cols, rows };
  const cells = Array.from({ length: cols * rows }, (_, id) => ({ id,
    u: (id % cols + 0.5) / cols, v: (Math.floor(id / cols) + 0.5) / rows,
    coverage: 1, emberIntensity: id === 0 ? 1 : 0,
    smokeIntensity: 0, fireIntensity: 0, frontIntensity: 0, glowIntensity: 0 }));
  const snapshot = { surface, cells, simTime: 0 };
  const mapping = new PaperSurface(surface);
  const effect = new EmberEffect({ scene, capacity, seed, parameters: {
    maxRatePerM2: 1000, lifetimeMin: 10, lifetimeMax: 10,
    launchSpeed: 0, lateralSpeed: 0, gravity: 0, ...parameters,
  } });
  const calm = new WindField({ speed: 0 });
  function step(dt, sources = mapping.createSources(snapshot), wind = calm, emissionSurface) {
    snapshot.simTime += dt;
    effect.step(dt, { snapshot, simTime: snapshot.simTime, sources, wind,
      surface: emissionSurface });
  }
  return { scene, snapshot, mapping, effect, step };
}

test('ember-only phát đúng area × coverage × emberIntensity, không cần khói/lửa/front', () => {
  const { effect, snapshot, step } = setup({ parameters: { maxRatePerM2: 400 } });
  snapshot.cells[0].coverage = 0.5;
  snapshot.cells[0].emberIntensity = 0.5;
  step(1);
  assert.equal(effect.getStats().alive, 1);
  effect.dispose();
});

test('lượng tàn phát không phụ thuộc FPS, độ mịn lưới hoặc tốc độ gió', () => {
  for (const fps of [30, 60, 120]) {
    for (const [cols, rows] of [[4, 2], [8, 4]]) {
      const { effect, snapshot, step } = setup({ capacity: 100, cols, rows });
      snapshot.cells.forEach(cell => { cell.emberIntensity = 1; });
      const wind = new WindField({ speed: fps === 30 ? 0 : 0.5, gustStrength: 1 });
      for (let i = 0; i < fps; i++) step(1 / fps, undefined, wind);
      assert.equal(effect.getStats().alive, 80);
      effect.dispose();
    }
  }
});

test('sinh trong ô chữ nhật đúng normal; gone hoặc intensity bằng 0 không phát', () => {
  const { effect, snapshot, mapping, step } = setup({ capacity: 100, cols: 4, rows: 1,
    parameters: { maxRatePerM2: 50000 } });
  const sources = mapping.createSources(snapshot);
  step(0.1, sources);
  const a = effect.pool.arrays;
  const zPositions = [];
  effect.pool.forEachAlive(id => {
    assert.ok(a.x[id] >= -0.2 && a.x[id] <= -0.1);
    assert.ok(a.z[id] >= -0.1 && a.z[id] <= 0.1);
    assert.ok(Math.abs(a.y[id] - 0.036) < 1e-7);
    zPositions.push(a.z[id]);
  });
  assert.equal(zPositions.length, 100);
  assert.ok(zPositions.some(z => Math.abs(z) > 0.08));
  effect.reset();
  snapshot.cells[0].coverage = 0;
  step(0.1, sources); // Guard lỗ kể cả source cũ.
  assert.equal(effect.getStats().alive, 0);
  snapshot.cells[0].coverage = 1;
  snapshot.cells[0].emberIntensity = 0;
  snapshot.cells[0].smokeIntensity = 1;
  step(0.1);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('nguồn tắt vẫn nâng rồi rơi do trọng lực, chịu gió, mờ và hết đời', () => {
  const { effect, step } = setup({ parameters: {
    launchSpeed: 0.07, gravity: 0.08, lifetimeMin: 2, lifetimeMax: 2,
  } });
  step(0.1);
  const a = effect.pool.arrays;
  const initial = { x: a.x[0], y: a.y[0], vy: a.vy[0], age: a.age[0], alpha: a.alpha[0] };
  assert.ok(initial.y > 0.036);
  assert.ok(initial.vy > 0);
  step(0);
  assert.equal(a.age[0], initial.age);
  step(1, [], new WindField({ speed: 0.1 }));
  assert.equal(effect.getStats().alive, 1);
  assert.ok(a.vy[0] < 0);
  assert.ok(a.x[0] > initial.x);
  assert.ok(a.alpha[0] < initial.alpha);
  step(1, []);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('tàn đi dưới nền được thu hồi, không nảy hoặc tích tro', () => {
  const { effect, step } = setup({ parameters: { gravity: 10 } });
  step(0.1);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('tàn dùng điểm sinh giấy cong và đếm riêng lượt thiếu điểm hợp lệ', () => {
  const { effect, step } = setup({ capacity: 1, parameters: { maxRatePerM2: 1000 } });
  step(0.2, undefined, undefined, { sampleEmission: () => null });
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 1,
    droppedBirths: 1, missedSamples: 1 });
  effect.reset();
  step(0.1, undefined, undefined, { sampleEmission: () => ({
    position: { x: 0.01, y: 0.08, z: -0.02 }, normal: { x: 0, y: 1, z: 0 },
  }) });
  assert.deepEqual(effect.getStats(), { alive: 1, capacity: 1,
    droppedBirths: 0, missedSamples: 0 });
  assert.ok(Math.abs(effect.pool.arrays.y[0] - 0.081) < 1e-7);
  effect.reset();
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 1,
    droppedBirths: 0, missedSamples: 0 });
  effect.dispose();
});

test('capacity đầy bỏ births, không xả backlog khi có chỗ trống', () => {
  const { effect, step } = setup({ capacity: 1 });
  step(0.5);
  assert.deepEqual(effect.getStats(), { alive: 1, capacity: 1, droppedBirths: 4, missedSamples: 0 });
  effect.pool.release(0);
  step(0.01);
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 1, droppedBirths: 4, missedSamples: 0 });
  effect.dispose();
});

test('sync giữ buffer, không chạy thời gian; heat giảm theo tuổi và reset xóa draw count', () => {
  const { effect, step } = setup();
  const attributes = { ...effect.geometry.attributes };
  step(0.1);
  const age = effect.pool.arrays.age[0];
  effect.sync(0);
  const heat = attributes.particleHeat.getX(0);
  effect.sync(0.7);
  assert.equal(effect.pool.arrays.age[0], age);
  assert.equal(effect.geometry.drawRange.count, 1);
  assert.equal(effect.material.depthWrite, false);
  assert.equal(effect.material.blending, THREE.AdditiveBlending);
  for (const key of Object.keys(attributes)) assert.equal(effect.geometry.attributes[key], attributes[key]);
  effect.points.onBeforeRender({ getCurrentViewport: value => value.set(0, 0, 1000, 700) });
  assert.equal(effect.material.uniforms.viewportHeight.value, 700);
  step(0.2, []);
  effect.sync();
  assert.ok(attributes.particleHeat.getX(0) < heat);
  effect.reset();
  assert.equal(effect.geometry.drawRange.count, 0);
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 32, droppedBirths: 0, missedSamples: 0 });
  effect.dispose();
});

test('reset tái hiện seed, xóa phần lẻ/thống kê; namespace tàn độc lập khói', () => {
  const first = setup({ parameters: { lateralSpeed: 0.01 } });
  const repeat = setup({ parameters: { lateralSpeed: 0.01 } });
  const smoke = new SmokeEffect({ scene: first.scene, seed: 42,
    parameters: { maxRatePerM2: 1000, lifetimeMin: 10, lifetimeMax: 10 } });
  first.snapshot.cells[0].smokeIntensity = 1;
  const wind = new WindField({ speed: 0 });
  for (let frame = 0; frame < 60; frame++) {
    first.step(1 / 60);
    smoke.step(1 / 60, { snapshot: first.snapshot, simTime: first.snapshot.simTime,
      sources: first.mapping.createSources(first.snapshot), wind });
    repeat.step(1 / 60);
  }
  for (const key of Object.keys(first.effect.pool.arrays)) {
    assert.deepEqual(first.effect.pool.arrays[key], repeat.effect.pool.arrays[key]);
  }
  assert.notEqual(first.effect.pool.arrays.x[0], smoke.pool.arrays.x[0]);
  first.effect.reset({ seed: 42 });
  repeat.effect.reset({ seed: 42 });
  first.step(0.1); repeat.step(0.1);
  assert.deepEqual(first.effect.pool.arrays.x, repeat.effect.pool.arrays.x);
  const previousX = [...first.effect.pool.arrays.x];
  first.effect.reset({ seed: 43 });
  first.step(0.1);
  assert.notDeepEqual([...first.effect.pool.arrays.x], previousX);
  first.effect.reset(); first.step(0.05);
  first.effect.reset(); first.step(0.05);
  assert.equal(first.effect.getStats().alive, 0);
  smoke.dispose(); first.effect.dispose(); repeat.effect.dispose();
});

test('dispose lặp chỉ hủy tài nguyên tàn, không hủy scene hoặc effect khác', () => {
  const { effect, scene, step } = setup();
  const other = new THREE.Object3D(); scene.add(other);
  let geometryDisposals = 0;
  let materialDisposals = 0;
  effect.geometry.addEventListener('dispose', () => geometryDisposals++);
  effect.material.addEventListener('dispose', () => materialDisposals++);
  step(0.1);
  effect.dispose(); effect.dispose(); effect.sync(); step(0.1);
  assert.deepEqual(scene.children, [other]);
  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
});

test('tham số sai bị từ chối trước khi đổi trạng thái', () => {
  const { effect, snapshot, step } = setup();
  step(0.1);
  const before = effect.getStats();
  const context = { snapshot, simTime: snapshot.simTime, sources: [], wind: new WindField() };
  for (const dt of [-1, NaN, Infinity]) assert.throws(() => effect.step(dt, context), RangeError);
  assert.throws(() => effect.step(0.1, { ...context, simTime: 100 }), RangeError);
  assert.throws(() => effect.reset({ seed: -1 }), RangeError);
  assert.throws(() => effect.sync(1), RangeError);
  assert.deepEqual(effect.getStats(), before);
  for (const parameters of [{ gravity: -1 }, { launchSpeed: NaN }, { lifetimeMin: 0 }, { opacity: 2 }]) {
    assert.throws(() => new EmberEffect({ scene: new THREE.Scene(), parameters }), RangeError);
  }
  effect.dispose();
});

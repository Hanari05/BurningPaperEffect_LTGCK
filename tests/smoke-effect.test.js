import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SmokeEffect } from '../src/effects/SmokeEffect.js';
import { PaperSurface } from '../src/scene/PaperSurface.js';
import { WindField } from '../src/environment/WindField.js';
import { SimulationClock } from '../src/core/SimulationClock.js';

function setup({ capacity = 16, parameters = {}, seed = 42, cols = 4, rows = 2 } = {}) {
  const scene = new THREE.Scene();
  const surface = { id: 'paper-sheet', length: 0.4, width: 0.2, height: 0.035, cols, rows };
  const cells = Array.from({ length: cols * rows }, (_, id) => ({ id,
    u: (id % cols + 0.5) / cols, v: (Math.floor(id / cols) + 0.5) / rows,
    coverage: 1, smokeIntensity: id === 0 ? 1 : 0,
    fireIntensity: id === 0 ? 1 : 0, frontIntensity: 0, glowIntensity: 0, emberIntensity: 0 }));
  const snapshot = { surface, cells, simTime: 0 };
  const mapping = new PaperSurface(surface);
  const wind = new WindField({ speed: 0 });
  const effect = new SmokeEffect({ scene, capacity, seed, parameters: {
    maxRatePerM2: 1000, lifetimeMin: 10, lifetimeMax: 10, ...parameters } });
  function step(dt, sources = mapping.createSources(snapshot), field = wind, emissionSurface) {
    snapshot.simTime += dt;
    effect.step(dt, { simTime: snapshot.simTime, snapshot, sources, wind: field,
      surface: emissionSurface });
  }
  return { scene, snapshot, mapping, effect, step };
}

test('khói có thể sinh trước khi bén lửa, rate vẫn chỉ nhân area, coverage và smokeIntensity một lần', () => {
  const { effect, snapshot, step } = setup({ parameters: { maxRatePerM2: 400 } });
  snapshot.cells[0].fireIntensity = 0;
  snapshot.cells[0].coverage = 0.5;
  snapshot.cells[0].smokeIntensity = 0.5;
  step(1); // .01 m² * .5 coverage * .5 intensity * 400 = 1 hạt/s.
  assert.equal(effect.getStats().alive, 1);
  effect.dispose();
});

test('khói âm ỉ sau khi hết lửa và tan sau khi hết nguồn khói', () => {
  const { effect, snapshot, step } = setup({ parameters: {
    maxRatePerM2: 1000, lifetimeMin: 1, lifetimeMax: 1,
  } });
  step(0.1);
  assert.equal(effect.getStats().alive, 1);
  const startY = effect.pool.arrays.y[0];
  snapshot.cells[0].fireIntensity = 0;
  snapshot.cells[0].phase = "smoldering";
  step(0.2);
  assert.equal(effect.getStats().alive, 3);
  snapshot.cells[0].smokeIntensity = 0;
  assert.ok(effect.pool.arrays.y[0] > startY);
  step(1);
  assert.equal(effect.getStats().alive, 0);
  step(0.5);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('ngân sách phần lẻ cho lượng phát tương đương 30/60/120 FPS và độ mịn lưới', () => {
  for (const fps of [30, 60, 120]) {
    for (const [cols, rows] of [[4, 2], [8, 4]]) {
      const { effect, snapshot, step } = setup({ cols, rows, capacity: 100 });
      snapshot.cells.forEach(cell => { cell.smokeIntensity = 1; cell.fireIntensity = 1; });
      for (let frame = 0; frame < fps; frame++) step(1 / fps);
      assert.equal(effect.getStats().alive, 80);
      effect.dispose();
    }
  }
});

test('điểm sinh nằm trong ô chữ nhật và lệch normal, nguồn gone không phát', () => {
  const { effect, snapshot, mapping, step } = setup({ cols: 4, rows: 1, capacity: 100,
    parameters: { riseSpeed: 0, turbulenceStrength: 0, maxRatePerM2: 50000 } });
  const sources = mapping.createSources(snapshot);
  step(0.1, sources);
  const a = effect.pool.arrays;
  const zPositions = [];
  effect.pool.forEachAlive(id => {
    assert.ok(a.x[id] >= -0.2 && a.x[id] <= -0.1);
    assert.ok(a.z[id] >= -0.1 && a.z[id] <= 0.1);
    assert.ok(Math.abs(a.y[id] - 0.036) < 1e-7);
    assert.ok(a.lifetime[id] > 0);
    zPositions.push(a.z[id]);
  });
  assert.equal(zPositions.length, 100);
  // Ô rộng .1 theo X nhưng .2 theo Z: không thu hẹp Z thành sqrt(area).
  assert.ok(zPositions.some(z => Math.abs(z) > 0.08));
  snapshot.cells[0].coverage = 0;
  step(0.1, sources); // Nguồn cũ không được tái sinh hạt tại ô đã mất.
  assert.equal(effect.getStats().alive, 100);
  effect.dispose();
});

test('nguồn mất vẫn nâng, bám gió, nở, tan và thu hồi hạt hết đời', () => {
  const { effect, step } = setup({ parameters: { lifetimeMin: 1, lifetimeMax: 1 } });
  step(0.1);
  const a = effect.pool.arrays;
  const initial = { x: a.x[0], y: a.y[0], size: a.size[0], alpha: a.alpha[0], age: a.age[0] };
  step(0);
  assert.equal(a.age[0], initial.age);
  assert.equal(effect.getStats().alive, 1);
  step(0.6, [], new WindField({ speed: 0.1, angleDeg: 0 }));
  assert.equal(effect.getStats().alive, 1);
  assert.ok(a.x[0] > initial.x);
  assert.ok(a.y[0] > initial.y);
  assert.ok(a.size[0] > initial.size);
  assert.ok(a.alpha[0] < initial.alpha);
  assert.ok(a.age[0] > initial.age);
  step(1, []);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('đầy capacity bỏ births, không giữ backlog để xả khi có chỗ trống', () => {
  const { effect, step } = setup({ capacity: 1 });
  step(0.5); // 5 births, chỉ giữ 1.
  assert.deepEqual(effect.getStats(), { alive: 1, capacity: 1, droppedBirths: 4, missedSamples: 0 });
  effect.pool.release(0);
  step(0.01); // Chỉ tích lũy .1 birth, không xả 4 births đã bỏ.
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 1, droppedBirths: 4, missedSamples: 0 });
  effect.dispose();
});

test('điểm sinh trên giấy cong: null được đếm riêng, reset xóa cả hai bộ đếm', () => {
  const { effect, step } = setup({ capacity: 1, parameters: {
    maxRatePerM2: 1000, riseSpeed: 0, turbulenceStrength: 0,
  } });
  const missingSurface = { sampleEmission: () => null };
  step(0.2, undefined, undefined, missingSurface);
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 1,
    droppedBirths: 1, missedSamples: 1 });
  effect.reset();
  const curvedSurface = { sampleEmission: () => ({
    position: { x: 0.01, y: 0.08, z: -0.02 }, normal: { x: 0, y: 1, z: 0 },
  }) };
  step(0.1, undefined, undefined, curvedSurface);
  assert.deepEqual(effect.getStats(), { alive: 1, capacity: 1,
    droppedBirths: 0, missedSamples: 0 });
  assert.ok(Math.abs(effect.pool.arrays.y[0] - 0.081) < 1e-7);
  effect.reset();
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 1,
    droppedBirths: 0, missedSamples: 0 });
  effect.dispose();
});

test('gió 0 giữ gốc gần thẳng; gió bốn hướng vẫn kéo khói đúng trục', () => {
  for (const angleDeg of [null, 0, 90, 180, 270]) {
    const { effect, step } = setup({ capacity: 1, parameters: {
      maxRatePerM2: 1000, lifetimeMin: 5.5, lifetimeMax: 5.5,
    } });
    const wind = new WindField({ speed: angleDeg === null ? 0 : 0.05,
      angleDeg: angleDeg ?? 0 });
    step(0.1, undefined, wind);
    const a = effect.pool.arrays;
    const start = { x: a.x[0], y: a.y[0], z: a.z[0] };
    for (let i = 0; i < 30; i++) step(1 / 60, [], wind);
    const dx = a.x[0] - start.x;
    const dz = a.z[0] - start.z;
    assert.ok(a.y[0] > start.y);
    if (angleDeg === null) assert.ok(Math.hypot(dx, dz) < 0.002);
    if (angleDeg === 0) assert.ok(dx > 0.003);
    if (angleDeg === 90) assert.ok(dz > 0.003);
    if (angleDeg === 180) assert.ok(dx < -0.003);
    if (angleDeg === 270) assert.ok(dz < -0.003);
    effect.dispose();
  }
});

test('nguồn khói tắt thì hạt tan theo giờ mô phỏng ở 0.25x và 4x', () => {
  for (const timeScale of [0.25, 4]) {
    const { effect, step } = setup({ capacity: 2, parameters: {
      maxRatePerM2: 1000, lifetimeMin: 5.5, lifetimeMax: 5.5,
    } });
    const clock = new SimulationClock();
    clock.advance(0.1, {}, dt => step(dt));
    assert.equal(effect.getStats().alive, 1);
    while (clock.simTime < 5.6) {
      clock.advance(1 / 60, { timeScale }, dt => step(dt, []));
    }
    assert.equal(effect.getStats().alive, 0);
    effect.dispose();
  }
});

test('sync chỉ tải instance buffers, không tăng tuổi/sinh hạt; reset xóa instance count', () => {
  const { effect, scene, step } = setup();
  const attributes = { ...effect.geometry.attributes };
  step(0.1);
  const before = { ...effect.getStats(), age: effect.pool.arrays.age[0] };
  effect.sync(0);
  effect.sync(0.75);
  assert.deepEqual({ ...effect.getStats(), age: effect.pool.arrays.age[0] }, before);
  assert.equal(effect.geometry.instanceCount, 1);
  assert.ok(effect.mesh.isMesh);
  assert.ok(effect.geometry.isInstancedBufferGeometry);
  assert.equal(effect.geometry.index.count, 6); // Một quad, tái sử dụng cho các hạt.
  assert.equal(effect.geometry.attributes.position.count, 4);
  for (const [name, field] of [['particlePosition', 'x'], ['particleVelocity', 'vx']]) {
    assert.ok(effect.geometry.attributes[name].isInstancedBufferAttribute);
    assert.equal(effect.geometry.attributes[name].getX(0), effect.pool.arrays[field][0]);
  }
  for (const key of Object.keys(attributes)) assert.equal(effect.geometry.attributes[key], attributes[key]);
  assert.equal(effect.material.depthWrite, false);
  assert.equal(effect.material.depthTest, true);
  assert.equal(effect.material.uniforms.maxStretch.value, effect.parameters.maxStretch);
  assert.equal(effect.material.uniforms.stretchTime.value, effect.parameters.stretchTime);
  effect.reset();
  assert.deepEqual(effect.getStats(), { alive: 0, capacity: 16, droppedBirths: 0, missedSamples: 0 });
  assert.equal(effect.geometry.instanceCount, 0);
  assert.equal(scene.children.length, 1);
  effect.dispose();
});

test('reset cùng seed tái hiện dữ liệu hạt và xóa cả ngân sách phần lẻ', () => {
  const { effect, snapshot, step } = setup();
  step(0.1);
  const first = Object.fromEntries(Object.entries(effect.pool.arrays).map(([key, values]) => [key, [...values]]));
  effect.reset({ seed: 42 });
  snapshot.simTime = 0;
  step(0.1);
  for (const [key, values] of Object.entries(first)) assert.deepEqual([...effect.pool.arrays[key]], values);
  effect.reset({ seed: 43 });
  snapshot.simTime = 0;
  step(0.1);
  assert.notDeepEqual([...effect.pool.arrays.x], first.x);
  effect.reset();
  step(0.05);
  effect.reset();
  step(0.05);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('dispose lặp không lỗi, chỉ gỡ và hủy tài nguyên effect sở hữu', () => {
  const { effect, scene, step } = setup();
  const other = new THREE.Object3D();
  scene.add(other);
  let geometryDisposals = 0;
  let materialDisposals = 0;
  effect.geometry.addEventListener('dispose', () => geometryDisposals++);
  effect.material.addEventListener('dispose', () => materialDisposals++);
  step(0.1);
  effect.dispose();
  effect.dispose();
  effect.sync();
  step(0.1);
  assert.deepEqual(scene.children, [other]);
  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
  assert.equal(effect.getStats().alive, 0);
});

test('từ chối dt/time/seed/tham số sai trước khi thay trạng thái', () => {
  const { effect, snapshot, step } = setup();
  step(0.1);
  const before = effect.getStats();
  const context = { simTime: snapshot.simTime, snapshot, sources: [], wind: new WindField() };
  for (const dt of [-1, NaN, Infinity]) assert.throws(() => effect.step(dt, context), RangeError);
  assert.throws(() => effect.step(0.1, { ...context, simTime: 999 }), RangeError);
  assert.throws(() => effect.reset({ seed: -1 }), RangeError);
  assert.throws(() => effect.sync(1), RangeError);
  assert.deepEqual(effect.getStats(), before);
  for (const parameters of [{ lifetimeMin: 0 }, { lifetimeMax: 0.1 }, { opacity: 2 }, { maxRatePerM2: -1 },
    { maxStretch: 0.5 }, { stretchTime: -1 }, { turbulenceStrength: -1 }]) {
    assert.throws(() => new SmokeEffect({ scene: new THREE.Scene(), parameters }), RangeError);
  }
  effect.dispose();
});

test('opacity xuất hiện mềm, giữ giữa vòng đời rồi tan; fade-in không thu hồi hạt mới', () => {
  const { effect, step } = setup({ parameters: {
    maxRatePerM2: 100000, lifetimeMin: 1, lifetimeMax: 1, opacity: 0.2,
  } });
  step(0.001);
  const a = effect.pool.arrays;
  const newbornAlpha = a.alpha[0];
  assert.equal(effect.getStats().alive, 1);
  assert.ok(newbornAlpha > 0 && newbornAlpha < 0.02);
  step(0.009, []);
  const plateauAlpha = a.alpha[0];
  assert.ok(plateauAlpha > newbornAlpha);
  assert.ok(plateauAlpha >= 0.16 - 1e-7 && plateauAlpha <= 0.2 + 1e-7);
  step(0.49, []);
  assert.ok(Math.abs(a.alpha[0] - plateauAlpha) < 1e-7);
  step(0.25, []);
  assert.ok(a.alpha[0] > 0 && a.alpha[0] < plateauAlpha);
  step(0.3, []);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('mỗi hạt có tốc độ bay lên và độ đậm lệch nhẹ', () => {
  const { effect, step } = setup({ capacity: 32, parameters: { maxRatePerM2: 20000 } });
  step(0.1);
  const speeds = [];
  const alphas = [];
  effect.pool.forEachAlive(id => {
    speeds.push(effect.pool.arrays.vy[id]);
    alphas.push(effect.pool.arrays.alpha[id]);
  });
  assert.equal(speeds.length, 20);
  assert.ok(speeds.every(speed => speed >= effect.parameters.riseSpeed * 0.9 - 1e-7
    && speed <= effect.parameters.riseSpeed * 1.1 + 1e-7));
  assert.ok(alphas.every(alpha => alpha >= effect.parameters.opacity * 0.8 - 1e-7
    && alpha <= effect.parameters.opacity + 1e-7));
  assert.ok(new Set(speeds).size > 1);
  assert.ok(new Set(alphas).size > 1);
  effect.dispose();
});

test('khói âm ỉ bay chậm hơn, giữ kiểu nguồn lúc sinh và không đổi độ đậm', () => {
  const { effect, snapshot, step } = setup();
  step(0.1);
  const flamingSpeed = effect.pool.arrays.vy[0];
  snapshot.cells[0].phase = 'smoldering';
  snapshot.cells[0].fireIntensity = 0;
  step(0.1);
  const smolderingSpeed = effect.pool.arrays.vy[1];
  assert.equal(effect.getStats().alive, 2);
  assert.ok(flamingSpeed >= effect.parameters.riseSpeed * 0.9 - 1e-7);
  assert.ok(smolderingSpeed <= effect.parameters.riseSpeed * 0.88 + 1e-7);
  assert.ok(smolderingSpeed < flamingSpeed);
  assert.equal(effect.pool.arrays.vy[0], flamingSpeed);
  assert.ok(effect.pool.arrays.alpha[0] <= effect.parameters.opacity + 1e-7);
  assert.ok(effect.pool.arrays.alpha[1] <= effect.parameters.opacity + 1e-7);
  effect.dispose();
});

test('hạt khói mới có kích thước nhỏ khác nhau và vẫn nở sau khi nguồn ngừng', () => {
  const { effect, step } = setup({ capacity: 32, parameters: { maxRatePerM2: 20000 } });
  step(0.1);
  const sizes = [];
  effect.pool.forEachAlive(id => sizes.push(effect.pool.arrays.size[id]));
  assert.ok(sizes.length > 1);
  assert.ok(sizes.every(size => size >= effect.parameters.initialSize * 0.72
    && size <= effect.parameters.initialSize + effect.parameters.growthRate * 0.1 + 1e-7));
  assert.ok(new Set(sizes).size > 1);
  const firstSize = effect.pool.arrays.size[0];
  step(0.2, []);
  assert.ok(effect.pool.arrays.size[0] > firstSize);
  assert.equal(effect.material.uniforms.stretchTime.value, 0.5);
  effect.dispose();
});

test('khói chậm hơn vẫn lên cao nhờ tuổi thọ dài hơn', () => {
  const { effect, step } = setup({ parameters: {
    maxRatePerM2: 1000, riseSpeed: 0.024, lifetimeMin: 5, lifetimeMax: 5,
  } });
  step(0.1);
  const startY = effect.pool.arrays.y[0];
  step(4.5, []);
  assert.equal(effect.getStats().alive, 1);
  assert.ok(effect.pool.arrays.y[0] - startY > 0.1);
  step(0.5, []);
  assert.equal(effect.getStats().alive, 0);
  effect.dispose();
});

test('đổi tốc độ và gust không thay số hạt phát hoặc ngân sách emission', () => {
  const calm = setup({ capacity: 100 });
  const windy = setup({ capacity: 100 });
  const strongWind = new WindField({ speed: 0.5, gustStrength: 1 });
  for (let frame = 0; frame < 60; frame++) {
    calm.step(1 / 60);
    windy.step(1 / 60, undefined, strongWind);
  }
  assert.deepEqual(windy.effect.getStats(), calm.effect.getStats());
  assert.equal(windy.effect.getStats().alive, 10);
  assert.ok(windy.effect.pool.arrays.x[0] > calm.effect.pool.arrays.x[0]);
  calm.effect.dispose(); windy.effect.dispose();
});

test('xoáy nhẹ lặp lại theo seed, bị chặn biên độ và có thể tắt', () => {
  const parameters = { maxRatePerM2: 10000, riseSpeed: 0, turbulenceStrength: 0.02 };
  const first = setup({ parameters });
  const repeat = setup({ parameters });
  const still = setup({ parameters: { ...parameters, turbulenceStrength: 0 } });
  for (const run of [first, repeat, still]) run.step(0.01);
  const start = { x: first.effect.pool.arrays.x[0], z: first.effect.pool.arrays.z[0] };
  const stillStart = { x: still.effect.pool.arrays.x[0], z: still.effect.pool.arrays.z[0] };
  for (let frame = 0; frame < 100; frame++) {
    for (const run of [first, repeat, still]) run.step(0.01, []);
    assert.ok(Math.abs(first.effect.pool.arrays.vx[0]) <= 0.020001);
    assert.ok(Math.abs(first.effect.pool.arrays.vz[0]) <= 0.020001);
  }
  const a = first.effect.pool.arrays;
  assert.ok(Math.hypot(a.x[0] - start.x, a.z[0] - start.z) > 0.00001);
  assert.ok(Math.abs(a.x[0] - start.x) <= 0.020001);
  assert.ok(Math.abs(a.z[0] - start.z) <= 0.020001);
  for (const key of Object.keys(a)) assert.deepEqual(a[key], repeat.effect.pool.arrays[key]);
  assert.equal(still.effect.pool.arrays.x[0], stillStart.x);
  assert.equal(still.effect.pool.arrays.z[0], stillStart.z);
  first.effect.dispose(); repeat.effect.dispose(); still.effect.dispose();
});

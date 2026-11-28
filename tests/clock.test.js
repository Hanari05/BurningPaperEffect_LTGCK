import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationClock } from '../src/core/SimulationClock.js';

test('30/60/120 FPS cho cùng số bước trong một giây', () => {
  for (const fps of [30, 60, 120]) {
    const clock = new SimulationClock();
    let ticks = 0;
    for (let i = 0; i < fps; i++) clock.advance(1 / fps, {}, () => ticks++);
    assert.equal(ticks, 60);
    assert.ok(Math.abs(clock.simTime - 1) < 1e-9);
  }
});

test('timeScale 4 chỉ nhân một lần và vẫn có bước cố định', () => {
  const clock = new SimulationClock();
  let ticks = 0;
  for (let i = 0; i < 30; i++) clock.advance(1 / 30, { timeScale: 4 }, dt => {
    assert.equal(dt, 1 / 60); ticks++;
  });
  assert.equal(ticks, 240);
  assert.ok(Math.abs(clock.simTime - 4) < 1e-9);
});

test('pause không tích lũy thời gian và reset trở về 0', () => {
  const clock = new SimulationClock();
  clock.advance(1 / 120);
  clock.advance(20, { paused: true }, () => assert.fail('pause vẫn tick'));
  assert.equal(clock.simTime, 0);
  assert.equal(clock.accumulator, 0);
  clock.advance(1 / 60);
  assert.ok(Math.abs(clock.simTime - 1 / 60) < 1e-9);
  clock.reset();
  assert.equal(clock.simTime, 0);
  assert.equal(clock.accumulator, 0);
});

test('frame quá dài bị giới hạn, không xả backlog ở frame sau', () => {
  const clock = new SimulationClock();
  const result = clock.advance(5, { timeScale: 4 });
  assert.equal(result.steps, 8);
  assert.ok(result.droppedSimulationSeconds > 19);
  assert.ok(result.alpha >= 0 && result.alpha < 1);
  assert.equal(clock.advance(0).steps, 0);
});

test('từ chối tham số thời gian không hợp lệ', () => {
  const clock = new SimulationClock();
  assert.throws(() => clock.advance(NaN), RangeError);
  assert.throws(() => clock.advance(-1), RangeError);
  assert.throws(() => clock.advance(0.1, { timeScale: 0 }), RangeError);
});

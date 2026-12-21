import test from 'node:test';
import assert from 'node:assert/strict';
import { WindField } from '../src/environment/WindField.js';
import { DEFAULT_RUNTIME, DEFAULT_WIND } from '../src/config/defaults.js';

const origin = { x: 0, y: 0, z: 0 };
function close(actual, expected) {
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(actual[axis] - expected[axis]) < 1e-12);
}

test('mặc định dùng cấu hình chung; bốn hướng là nơi gió thổi tới', () => {
  const defaults = new WindField();
  assert.deepEqual(defaults.sample(origin, 0), new WindField({ ...DEFAULT_WIND,
    seed: DEFAULT_RUNTIME.seed }).sample(origin, 0));
  assert.deepEqual(defaults.sample(origin, 0), { x: 0, y: 0, z: 0 });
  for (const [angleDeg, x, z] of [[0, 0.2, 0], [90, 0, 0.2], [180, -0.2, 0], [270, 0, -0.2]]) {
    close(new WindField({ speed: 0.2, angleDeg }).sample(origin, 0), { x, y: 0, z });
  }
});

test('gust bằng 0 giữ gió nền; speed bằng 0 tắt cả gió giật', () => {
  const steady = new WindField({ speed: 0.5, angleDeg: 45, gustStrength: 0 });
  close(steady.sample(origin, 0), steady.sample({ x: 1, y: 2, z: 3 }, 100));
  const calm = new WindField({ speed: 0, gustStrength: 1 });
  for (const time of [0, 1, 100]) assert.deepEqual(calm.sample(origin, time), { x: 0, y: 0, z: 0 });
});

test('gust thay đổi theo vị trí/thời gian, không đảo hướng và có biên độ đúng', () => {
  const wind = new WindField({ speed: 0.2, angleDeg: 0, gustStrength: 1, seed: 0 });
  close(wind.sample(origin, 0), { x: 0.2, y: 0, z: 0 });
  close(wind.sample(origin, 1), { x: 0.4, y: 0, z: 0 });
  close(wind.sample(origin, 3), { x: 0, y: 0, z: 0 });
  close(wind.sample({ x: 0.125, y: 0, z: 0 }, 0), { x: 0.4, y: 0, z: 0 });
  close(wind.sample({ x: 0, y: 0, z: 0.125 }, 0), { x: 0.4, y: 0, z: 0 });
});

test('sample thuần, không phụ thuộc thứ tự gọi và không sửa position', () => {
  const first = new WindField({ gustStrength: 0.8, seed: 123 });
  const second = new WindField({ gustStrength: 0.8, seed: 123 });
  const point = Object.freeze({ x: 0.1, y: 0.2, z: -0.3 });
  const expected = first.sample(point, 1.25);
  first.sample(origin, 99);
  second.sample(origin, 3);
  assert.deepEqual(first.sample(point, 1.25), expected);
  assert.deepEqual(second.sample(point, 1.25), expected);
});

test('đổi settings và reset giữ thông số gió, seed tái hiện được', () => {
  const wind = new WindField({ gustStrength: 1, seed: 12 });
  wind.setSettings({ speed: 0.3, angleDeg: 90 });
  const before = wind.sample(origin, 0.5);
  wind.reset({ seed: 34 });
  assert.notDeepEqual(wind.sample(origin, 0.5), before);
  const expected = new WindField({ speed: 0.3, angleDeg: 90, gustStrength: 1, seed: 34 });
  assert.deepEqual(wind.sample(origin, 0.5), expected.sample(origin, 0.5));
  wind.reset();
  assert.deepEqual(wind.sample(origin, 0.5), expected.sample(origin, 0.5));
  wind.reset({ seed: 12 });
  assert.deepEqual(wind.sample(origin, 0.5), before);
});

test('từ chối cấu hình sai mà không cập nhật settings hoặc seed một phần', () => {
  const wind = new WindField({ speed: 0.2, angleDeg: 45, gustStrength: 1, seed: 17 });
  const before = wind.sample(origin, 0.3);
  for (const settings of [{ speed: -1 }, { speed: 0.51 }, { speed: NaN }, { speed: '0.1' },
    { angleDeg: -1 }, { angleDeg: 360 }, { angleDeg: Infinity },
    { gustStrength: -0.1 }, { gustStrength: 1.1 }, { gustStrength: NaN },
    { speed: 0.4, angleDeg: 360 }]) {
    assert.throws(() => wind.setSettings(settings), RangeError);
    assert.deepEqual(wind.sample(origin, 0.3), before);
    assert.throws(() => new WindField(settings), RangeError);
  }
  for (const seed of [-1, 0x100000000, 1.5, NaN, Infinity, '1']) {
    assert.throws(() => wind.reset({ seed }), RangeError);
    assert.deepEqual(wind.sample(origin, 0.3), before);
    assert.throws(() => new WindField({ seed }), RangeError);
  }
  assert.doesNotThrow(() => new WindField({ seed: 0xffffffff }));
});

test('sample từ chối vị trí hoặc thời gian không hữu hạn', () => {
  const wind = new WindField();
  for (const point of [null, {}, { x: 0, y: NaN, z: 0 }, { x: Infinity, y: 0, z: 0 }]) {
    assert.throws(() => wind.sample(point, 0), RangeError);
  }
  for (const time of [NaN, Infinity, undefined, '1']) {
    assert.throws(() => wind.sample(origin, time), RangeError);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticlePool } from '../src/particles/ParticlePool.js';

test('capacity phải là số nguyên dương; tạo đủ các mảng dữ liệu hạt', () => {
  for (const capacity of [0, -1, 1.5, NaN, Infinity, '3', undefined]) {
    assert.throws(() => new ParticlePool(capacity), RangeError);
  }
  const pool = new ParticlePool(3);
  assert.equal(pool.capacity, 3);
  assert.equal(pool.aliveCount, 0);
  assert.deepEqual(Object.keys(pool.arrays),
    ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'lifetime', 'size', 'alpha']);
  for (const array of Object.values(pool.arrays)) {
    assert.ok(array instanceof Float32Array);
    assert.equal(array.length, 3);
  }
});

test('cấp phát không vượt capacity, thu hồi và tái sử dụng slot với dữ liệu bằng 0', () => {
  const pool = new ParticlePool(2);
  const first = pool.acquire();
  const second = pool.acquire();
  assert.notEqual(first, second);
  assert.equal(pool.aliveCount, 2);
  assert.equal(pool.acquire(), -1);
  for (const array of Object.values(pool.arrays)) array[first] = 7;
  pool.arrays.x[second] = 9;
  assert.equal(pool.release(first), true);
  assert.equal(pool.release(first), false);
  assert.equal(pool.aliveCount, 1);
  assert.equal(pool.acquire(), first);
  for (const array of Object.values(pool.arrays)) assert.equal(array[first], 0);
  assert.equal(pool.arrays.x[second], 9);
  assert.equal(pool.aliveCount, 2);
});

test('release id không hợp lệ không thay đổi pool', () => {
  const pool = new ParticlePool(2);
  const id = pool.acquire();
  for (const invalid of [-1, 2, 0.5, NaN, Infinity, '0', undefined]) {
    assert.equal(pool.release(invalid), false);
  }
  assert.equal(pool.aliveCount, 1);
  assert.equal(pool.release(id), true);
});

test('thu hồi ngay khi duyệt không bỏ sót hoặc duyệt lặp các hạt còn lại', () => {
  const pool = new ParticlePool(4);
  const ids = Array.from({ length: 4 }, () => pool.acquire());
  pool.release(ids[1]);
  const visited = [];
  pool.forEachAlive(id => {
    visited.push(id);
    assert.equal(pool.release(id), true);
  });
  assert.deepEqual(visited, ids.filter(id => id !== ids[1]));
  assert.equal(pool.aliveCount, 0);
  pool.forEachAlive(() => assert.fail('Pool đã rỗng'));
});

test('không acquire trong lượt duyệt và khôi phục trạng thái khi callback ném lỗi', () => {
  const pool = new ParticlePool(2);
  pool.acquire();
  assert.throws(() => pool.forEachAlive(() => pool.acquire()), /Không acquire/);
  assert.equal(pool.aliveCount, 1);
  assert.notEqual(pool.acquire(), -1);
});

test('reset xóa dữ liệu, giữ tham chiếu mảng và khôi phục toàn bộ capacity', () => {
  const pool = new ParticlePool(3);
  const arrays = pool.arrays;
  const references = { ...arrays };
  pool.acquire();
  pool.acquire();
  for (const array of Object.values(arrays)) array.fill(5);
  pool.reset();
  pool.reset();
  assert.equal(pool.aliveCount, 0);
  assert.equal(pool.arrays, arrays);
  for (const [field, array] of Object.entries(arrays)) {
    assert.equal(array, references[field]);
    assert.deepEqual([...array], [0, 0, 0]);
  }
  const ids = Array.from({ length: 3 }, () => pool.acquire());
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every(id => id >= 0 && id < 3));
  assert.equal(pool.acquire(), -1);
});

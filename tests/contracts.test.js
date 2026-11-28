import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertSnapshot } from '../src/shared/assertSnapshot.js';

const fixture = () => JSON.parse(readFileSync(new URL('../docs/fixtures/snapshot.v1.json', import.meta.url), 'utf8'));

test('fixture hợp lệ và có nguồn khói khi không có lửa', () => {
  const snapshot = fixture();
  assert.equal(assertSnapshot(snapshot), snapshot);
  assert.ok(snapshot.cells.some(cell => cell.smokeIntensity > 0 && cell.fireIntensity === 0));
});

test('từ chối khác phiên bản, sai thứ tự và UV bị lật', () => {
  for (const mutate of [s => { s.contractVersion = '2.0.0'; },
    s => { s.cells[0].id = 1; }, s => { s.cells[0].v = 0.75; }]) {
    const snapshot = fixture(); mutate(snapshot);
    assert.throws(() => assertSnapshot(snapshot), TypeError);
  }
});

test('từ chối số không hữu hạn, âm và tổng vật liệu không hợp lệ', () => {
  for (const mutate of [s => { s.cells[0].heat = NaN; },
    s => { s.cells[0].fuel = -0.1; }, s => { s.cells[0].char = 0.2; },
    s => { s.cells[0].emberIntensity = 1.1; }]) {
    const snapshot = fixture(); mutate(snapshot);
    assert.throws(() => assertSnapshot(snapshot), TypeError);
  }
});

test('từ chối thiếu ô và trạng thái không thuộc enum', () => {
  const missing = fixture(); missing.cells.pop();
  assert.throws(() => assertSnapshot(missing), TypeError);
  const phase = fixture(); phase.cells[0].phase = 'unknown';
  assert.throws(() => assertSnapshot(phase), TypeError);
});

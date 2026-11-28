import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertSnapshot } from '../src/shared/assertSnapshot.js';
import { BURN_PHASES } from '../src/shared/contracts.js';

const fixture = () => JSON.parse(readFileSync(new URL('../docs/fixtures/paper-snapshot.v2.json', import.meta.url), 'utf8'));

test('fixture giấy có đủ bảy phase và khói không có lửa', () => {
  const s = fixture();
  assert.equal(assertSnapshot(s), s);
  assert.deepEqual([...new Set(s.cells.map(c => c.phase))].sort(), [...BURN_PHASES].sort());
  assert.ok(s.cells.some(c => c.smokeIntensity > 0 && c.fireIntensity === 0));
});
test('từ chối schema cũ, sai ID/UV và thiếu ô', () => {
  for (const change of [s => { s.contractVersion = '1.0.0'; },
    s => { s.surface.id = 'wrong'; }, s => { s.cells[0].id = 1; },
    s => { s.cells[0].v = 0.9; }, s => s.cells.pop()]) {
    const s = fixture(); change(s); assert.throws(() => assertSnapshot(s), TypeError);
  }
});
test('từ chối số không hợp lệ, tổng vật liệu và thiếu coverage/front', () => {
  for (const change of [s => { s.cells[0].heat = NaN; },
    s => { s.cells[0].fuel = -0.1; }, s => { s.cells[0].char = 0.5; },
    s => { delete s.cells[0].coverage; }, s => { s.cells[0].frontIntensity = 2; }]) {
    const s = fixture(); change(s); assert.throws(() => assertSnapshot(s), TypeError);
  }
});
test('lỗ phải chuẩn hóa gone, không còn nhiệt, vật liệu hoặc emission', () => {
  for (const field of ['heat','fuel','char','ash','frontIntensity','fireIntensity','smokeIntensity','glowIntensity','emberIntensity']) {
    const s = fixture(); s.cells.find(c => c.phase === 'gone')[field] = 0.1;
    assert.throws(() => assertSnapshot(s), TypeError);
  }
  const s = fixture(); s.cells.find(c => c.phase === 'gone').coverage = 0.009;
  assert.throws(() => assertSnapshot(s), TypeError);
});
test('âm ỉ không có lửa, lửa cần front và spent không phát hiệu ứng', () => {
  for (const change of [s => { s.cells.find(c => c.phase === 'smoldering').fireIntensity = 0.1; },
    s => { s.cells.find(c => c.phase === 'flaming').frontIntensity = 0; },
    s => { s.cells.find(c => c.phase === 'spent').glowIntensity = 0.1; }]) {
    const s = fixture(); change(s); assert.throws(() => assertSnapshot(s), TypeError);
  }
});
test('hết fuel vẫn có thể còn than/tro và coverage lớn hơn 0', () => {
  const s = fixture();
  assertSnapshot(s);
  assert.ok(s.cells.some(c => c.fuel === 0 && c.coverage > 0 && c.char + c.ash > 0));
});

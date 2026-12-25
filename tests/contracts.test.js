import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertSnapshot, hydrateSnapshotFineMask } from '../src/shared/assertSnapshot.js';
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

test('xác thực fineMask tùy chọn: kiểm tra kích thước, kiểu Uint8Array 0/255 và khôi phục từ JSON', () => {
  const makeWithMask = (subdivision = 4) => {
    const s = fixture();
    const cols = s.surface.cols * subdivision;
    const rows = s.surface.rows * subdivision;
    const data = new Uint8Array(cols * rows).fill(255);
    data[0] = 0;
    s.fineMask = { cols, rows, subdivision, data };
    return s;
  };

  assert.equal(assertSnapshot(makeWithMask(1)).fineMask.subdivision, 1);
  assert.equal(assertSnapshot(makeWithMask(8)).fineMask.subdivision, 8);

  for (const mutate of [
    s => { s.fineMask = null; },
    s => { s.fineMask = []; },
    s => { s.fineMask.subdivision = 0; },
    s => { s.fineMask.subdivision = 9; },
    s => { s.fineMask.subdivision = 2.5; },
    s => { s.fineMask.cols += 1; },
    s => { s.fineMask.rows -= 1; },
    s => { delete s.fineMask.data; },
    s => { s.fineMask.data = Array.from(s.fineMask.data); },
    s => { s.fineMask.data = new Uint8Array(s.fineMask.cols * s.fineMask.rows - 1); },
    s => { s.fineMask.data[1] = 128; },
    s => { s.fineMask.data[2] = 1; },
  ]) {
    const bad = makeWithMask(4);
    mutate(bad);
    assert.throws(() => assertSnapshot(bad), TypeError);
  }

  // Lưu qua JSON (dạng object chỉ số của Uint8Array hoặc mảng số) rồi chuyển lại về Uint8Array trước khi đọc.
  const fromObjectJson = JSON.parse(JSON.stringify(makeWithMask(4)));
  assert.throws(() => assertSnapshot(fromObjectJson), TypeError);
  hydrateSnapshotFineMask(fromObjectJson);
  assert.ok(fromObjectJson.fineMask.data instanceof Uint8Array);
  assertSnapshot(fromObjectJson);

  const withArray = makeWithMask(4);
  withArray.fineMask.data = Array.from(withArray.fineMask.data);
  const fromArrayJson = JSON.parse(JSON.stringify(withArray));
  hydrateSnapshotFineMask(fromArrayJson);
  assert.ok(fromArrayJson.fineMask.data instanceof Uint8Array);
  assertSnapshot(fromArrayJson);
});

for (const form of ['array', 'object']) {
  test('fineMask JSON ' + form + ' từ chối giá trị sai trước khi ép kiểu và giữ nguyên dữ liệu', () => {
    for (const value of [-1, 256, null, 0.5, '255', false, 128, 1, [], {}]) {
      const values = [0, value, 255];
      const data = form === 'array' ? values : { ...values };
      const snapshot = { fineMask: { data } };
      assert.throws(() => hydrateSnapshotFineMask(snapshot), TypeError, JSON.stringify(value));
      assert.equal(snapshot.fineMask.data, data);
      assert.deepEqual(Object.values(data), [0, value, 255]);
    }
  });
}

test('fineMask từ chối mảng và object thiếu chỉ số ở giữa', () => {
  for (const data of [[0, , 255], { 0: 0, 2: 255 }]) {
    assert.throws(() => hydrateSnapshotFineMask({ fineMask: { data } }), TypeError);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRACT_VERSION, DEFAULT_RUNTIME, DEFAULT_SURFACE } from '../src/config/defaults.js';
import {
  DEFAULT_COMBUSTION_PARAMETERS,
  DEFAULT_IGNITION,
  createCombustionParameters,
} from '../src/config/combustionParameters.js';
import { assertSnapshot } from '../src/shared/assertSnapshot.js';
import { FinePaperMask, isFineMaskPresentAtUV } from '../src/shared/fineMask.js';
import { cellIdAtUV } from '../src/shared/paperRules.js';
import { SimulationClock } from '../src/core/SimulationClock.js';
import { PaperSurface } from '../src/scene/PaperSurface.js';
import { PaperMask } from '../src/scene/PaperMask.js';
import { BurnGrid, PHASE_INDEX, sampleFbm2D } from '../src/simulation/BurnGrid.js';
import { CombustionModel } from '../src/simulation/CombustionModel.js';

test('khởi tạo mặc định 64x48 khớp hợp đồng v2.0.0, PaperSurface và PaperMask', () => {
  const model = new CombustionModel();
  const snapshot = model.getSnapshot();

  assert.equal(assertSnapshot(snapshot), snapshot);
  assert.equal(snapshot.contractVersion, CONTRACT_VERSION);
  assert.equal(snapshot.seed, DEFAULT_RUNTIME.seed);
  assert.equal(snapshot.revision, 0);
  assert.equal(snapshot.simTime, 0);
  assert.deepEqual(snapshot.surface, DEFAULT_SURFACE);
  assert.equal(snapshot.cells.length, 64 * 48);

  for (const cell of snapshot.cells) {
    assert.equal(cell.fuel, 1);
    assert.equal(cell.coverage, 1);
    assert.equal(cell.heat, 0);
    assert.equal(cell.char, 0);
    assert.equal(cell.ash, 0);
    assert.equal(cell.frontIntensity, 0);
    assert.equal(cell.fireIntensity, 0);
    assert.equal(cell.smokeIntensity, 0);
    assert.equal(cell.glowIntensity, 0);
    assert.equal(cell.emberIntensity, 0);
    assert.equal(cell.phase, 'unburned');
  }

  const surface = new PaperSurface(snapshot.surface);
  assert.deepEqual(surface.createSources(snapshot), []);

  const mask = new PaperMask(snapshot);
  const corner = mask.sample(1, 1);
  assert.equal(corner.cellId, 64 * 48 - 1);
  assert.equal(corner.present, true);
  assert.equal(corner.ignitable, true);
  assert.equal(corner.phase, 'unburned');
});

test('mô-đun simulation, fineMask và tham số thuần JS, không import Three.js', () => {
  for (const relPath of [
    '../src/config/combustionParameters.js',
    '../src/shared/fineMask.js',
    '../src/simulation/BurnGrid.js',
    '../src/simulation/CombustionModel.js',
  ]) {
    const source = readFileSync(new URL(relPath, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\bfrom\s+['"]three['"]|\bimport\s+['"]three['"]/);
  }
});

test('từ chối cấu hình surface, seed, parameters, step và ignite ngoài miền', () => {
  assert.throws(() => new CombustionModel({ surface: { ...DEFAULT_SURFACE, id: 'log' } }), RangeError);
  assert.throws(() => new CombustionModel({ surface: { ...DEFAULT_SURFACE, cols: 0 } }), RangeError);
  assert.throws(() => new CombustionModel({ seed: -1 }), RangeError);
  assert.throws(() => new CombustionModel({ seed: 1.5 }), RangeError);
  assert.throws(() => createCombustionParameters({ ignitionThreshold: 0.1 }), RangeError);
  assert.throws(() => createCombustionParameters({ charYield: 0.8, directAshYield: 0.3 }), RangeError);
  assert.throws(() => createCombustionParameters({ cflLimit: 0.8 }), RangeError);

  const model = new CombustionModel();
  assert.throws(() => model.step(0), RangeError);
  assert.throws(() => model.step(-0.1), RangeError);
  assert.throws(() => model.step(NaN), RangeError);

  for (const badReq of [
    { u: -0.01, v: 0.5 },
    { u: 0.5, v: 1.01 },
    { u: 0.5, v: 0.5, radius: 0 },
    { u: 0.5, v: 0.5, radius: 0.11 },
    { u: 0.5, v: 0.5, power: -0.1 },
    { u: 0.5, v: 0.5, power: 1.1 },
    { u: 0.5, v: 0.5, duration: 0 },
    { u: 0.5, v: 0.5, duration: 5.1 },
  ]) {
    assert.throws(() => model.ignite(badReq), RangeError);
  }
});

test('ignite đăng ký nguồn không tự chạy step; step cấp nhiệt, chuyển heating và hết hạn đúng duration', () => {
  const model = new CombustionModel();
  const targetU = 0.5;
  const targetV = 0.5;
  const centerId = cellIdAtUV(DEFAULT_SURFACE, targetU, targetV);

  const res = model.ignite({
    u: targetU,
    v: targetV,
    radius: DEFAULT_IGNITION.radius,
    power: 1,
    duration: 0.25,
  });
  assert.deepEqual(res, { accepted: true, reason: 'accepted' });

  // Trước khi step: chưa thay đổi revision, simTime hay phase.
  const before = model.getSnapshot();
  assert.equal(before.revision, 0);
  assert.equal(before.simTime, 0);
  assert.equal(before.cells[centerId].heat, 0);
  assert.equal(before.cells[centerId].phase, 'unburned');

  // Chạy 0.25s theo bước cố định 1/60s.
  const dt = 1 / 60;
  for (let i = 0; i < 15; i += 1) {
    model.step(dt);
  }
  const mid = model.getSnapshot();
  assertSnapshot(mid);
  assert.equal(mid.revision, 15);
  assert.ok(Math.abs(mid.simTime - 0.25) < 1e-6);
  assert.ok(mid.cells[centerId].heat > DEFAULT_COMBUSTION_PARAMETERS.heatingThreshold);
  assert.equal(mid.cells[centerId].phase, 'heating');
  assert.equal(mid.cells[0].heat, 0);
  assert.equal(mid.cells[0].phase, 'unburned');

  // Nguồn đã hết duration và chưa đạt ignitionThreshold: nhiệt giảm dần nhờ khuếch tán & thất thoát môi trường.
  const heatAtExpire = mid.cells[centerId].heat;
  assert.ok(heatAtExpire < DEFAULT_COMBUSTION_PARAMETERS.ignitionThreshold);
  model.step(dt);
  model.step(dt);
  const after = model.getSnapshot();
  assertSnapshot(after);
  assert.ok(after.cells[centerId].heat < heatAtExpire);
});

test('radius nhỏ hơn kích thước ô vẫn tác động tối thiểu ô được chọn; biên UV 0 và 1 hợp lệ', () => {
  const surface = { ...DEFAULT_SURFACE, cols: 12, rows: 8 };
  const model = new CombustionModel({ surface });

  assert.deepEqual(model.ignite({ u: 0, v: 0, radius: 0.0005, power: 1, duration: 0.5 }), {
    accepted: true,
    reason: 'accepted',
  });
  assert.deepEqual(model.ignite({ u: 1, v: 1, radius: 0.0005, power: 1, duration: 0.5 }), {
    accepted: true,
    reason: 'accepted',
  });

  model.step(0.1);
  const snapshot = model.getSnapshot();
  assertSnapshot(snapshot);
  assert.ok(snapshot.cells[0].heat > 0);
  assert.ok(snapshot.cells[12 * 8 - 1].heat > 0);
});

test('nhiều nguồn chồng lấn tuân thủ trần maxExternalHeatRate và giới hạn maxActiveSources', () => {
  const model = new CombustionModel({
    parameters: {
      ignitionHeatRate: 2.0,
      maxExternalHeatRate: 1.5,
      maxActiveSources: 3,
    },
  });
  const u = 0.5;
  const v = 0.5;
  const centerId = cellIdAtUV(DEFAULT_SURFACE, u, v);

  for (let i = 0; i < 5; i += 1) {
    model.ignite({ u, v, radius: 0.02, power: 1, duration: 1 });
  }
  assert.equal(model.activeSources.length, 3);

  const dt = 0.1;
  model.step(dt);
  const snap = model.getSnapshot();
  assertSnapshot(snap);
  // Tối đa không vượt trần 1.5 * 0.1 = 0.15 (sau khi trừ thêm khuếch tán/làm nguội trong bước).
  assert.ok(snap.cells[centerId].heat > 0);
  assert.ok(snap.cells[centerId].heat <= 1.5 * dt + 1e-6);
});

test('từ chối châm ô gone (hole) và ô spent không còn nhiên liệu (no-fuel), nguồn ngoài không hồi sinh lỗ', () => {
  const surface = { ...DEFAULT_SURFACE, cols: 12, rows: 8 };
  const model = new CombustionModel({ surface });

  const holeId = cellIdAtUV(surface, 0.25, 0.5);
  const spentId = cellIdAtUV(surface, 0.75, 0.5);

  // Mô phỏng trạng thái một ô gone và một ô spent (tro trơ còn che phủ).
  model.grid.coverage[holeId] = 0;
  model.grid.normalizeCell(holeId);

  model.grid.fuel[spentId] = 0;
  model.grid.char[spentId] = 0;
  model.grid.ash[spentId] = 0.45;
  model.grid.coverage[spentId] = 0.5;
  model.grid.phaseIndex[spentId] = PHASE_INDEX.spent;
  model.grid.syncSnapshotCells();
  assertSnapshot(model.getSnapshot());

  assert.deepEqual(model.ignite({ u: 0.25, v: 0.5 }), { accepted: false, reason: 'hole' });
  assert.deepEqual(model.ignite({ u: 0.75, v: 0.5 }), { accepted: false, reason: 'no-fuel' });
  assert.equal(model.activeSources.length, 0);

  // Châm ngay cạnh lỗ với bán kính phủ lên lỗ: lỗ vẫn phải giữ nguyên gone và toàn bộ trường = 0.
  const neighborU = model.grid.uCoords[holeId + 1];
  const neighborV = model.grid.vCoords[holeId + 1];
  assert.deepEqual(model.ignite({ u: neighborU, v: neighborV, radius: 0.05, power: 1, duration: 0.5 }), {
    accepted: true,
    reason: 'accepted',
  });

  model.step(0.1);
  const snap = model.getSnapshot();
  assertSnapshot(snap);
  assert.equal(snap.cells[holeId].phase, 'gone');
  assert.equal(snap.cells[holeId].coverage, 0);
  assert.equal(snap.cells[holeId].heat, 0);
  assert.ok(snap.cells[holeId + 1].heat > 0);
});

test('lặp lại chính xác theo seed, khác seed cho trường fBM khác nhau, và reset khôi phục sạch', () => {
  const m1 = new CombustionModel({ seed: 2026 });
  const m2 = new CombustionModel({ seed: 2026 });
  const m3 = new CombustionModel({ seed: 9999 });

  assert.deepEqual(Array.from(m1.grid.conductivityFactor), Array.from(m2.grid.conductivityFactor));
  assert.deepEqual(Array.from(m1.grid.burnRateFactor), Array.from(m2.grid.burnRateFactor));
  assert.deepEqual(Array.from(m1.grid.ashFragility), Array.from(m2.grid.ashFragility));
  assert.notDeepEqual(Array.from(m1.grid.conductivityFactor), Array.from(m3.grid.conductivityFactor));

  // Kiểm tra fBM nằm trong [0, 1] và lặp lại theo seed.
  const vA = sampleFbm2D(0.37, 0.61, 2026, 6, 3);
  const vB = sampleFbm2D(0.37, 0.61, 2026, 6, 3);
  assert.equal(vA, vB);
  assert.ok(vA >= 0 && vA <= 1);

  m1.ignite({ u: 0.3, v: 0.4, radius: 0.02, power: 0.8, duration: 0.5 });
  m2.ignite({ u: 0.3, v: 0.4, radius: 0.02, power: 0.8, duration: 0.5 });
  for (let i = 0; i < 10; i += 1) {
    m1.step(1 / 60);
    m2.step(1 / 60);
  }
  assert.deepEqual(m1.getSnapshot(), m2.getSnapshot());

  // Reset xóa nguồn nhiệt, đặt simTime=0, revision=0, mọi ô về unburned/coverage=1.
  m1.reset({ seed: 9999 });
  const afterReset = m1.getSnapshot();
  assertSnapshot(afterReset);
  assert.equal(afterReset.seed, 9999);
  assert.equal(afterReset.simTime, 0);
  assert.equal(afterReset.revision, 0);
  assert.equal(m1.activeSources.length, 0);
  assert.deepEqual(Array.from(m1.grid.conductivityFactor), Array.from(m3.grid.conductivityFactor));
  assert.ok(afterReset.cells.every(c => c.phase === 'unburned' && c.heat === 0 && c.fuel === 1 && c.coverage === 1));
});

test('phối hợp đồng bộ với SimulationClock: khớp simTime và pause không làm hết hạn nguồn', () => {
  const clock = new SimulationClock();
  const model = new CombustionModel();
  const centerId = cellIdAtUV(DEFAULT_SURFACE, 0.5, 0.5);

  model.ignite({ u: 0.5, v: 0.5, radius: 0.012, power: 1, duration: 0.5 });

  // Khi pause: không chạy step, nguồn không mất duration.
  clock.advance(0.1, { paused: true, timeScale: 1 }, dt => model.step(dt));
  assert.equal(model.getSnapshot().revision, 0);
  assert.equal(model.getSnapshot().simTime, 0);
  assert.equal(model.activeSources[0].remainingDuration, 0.5);

  // Khi chạy: simTime của snapshot khớp clock.simTime trong sai số <= 1e-6.
  for (let frame = 0; frame < 6; frame += 1) {
    clock.advance(0.05, { paused: false, timeScale: 1 }, (dt, nextTime) => {
      model.step(dt);
      assert.ok(Math.abs(model.getSnapshot().simTime - nextTime) <= 1e-6);
    });
  }
  assertSnapshot(model.getSnapshot());
  assert.ok(model.getSnapshot().cells[centerId].heat > 0);
});

test('dispose giải phóng an toàn, gọi lặp lại không lỗi và chặn sử dụng sau khi hủy', () => {
  const model = new CombustionModel();
  model.dispose();
  assert.doesNotThrow(() => model.dispose());
  assert.throws(() => model.step(1 / 60), Error);
  assert.throws(() => model.ignite({ u: 0.5, v: 0.5 }), Error);
  assert.throws(() => model.getSnapshot(), Error);
  assert.throws(() => model.reset(), Error);

  const grid = new BurnGrid({
    surface: DEFAULT_SURFACE,
    seed: 2026,
    parameters: createCombustionParameters(),
  });
  grid.dispose();
  assert.doesNotThrow(() => grid.dispose());
});

test('Mốc 2: châm mặc định tạo cháy lan, fuel=0 còn coverage>0, tạo lỗ gone và coverage không bao giờ tăng', () => {
  const model = new CombustionModel();
  const originU = 0.5;
  const originV = 0.5;
  assert.deepEqual(model.ignite({ u: originU, v: originV }), { accepted: true, reason: 'accepted' });

  const prevCoverage = Float32Array.from(model.grid.coverage);
  let sawSpreadOutsideRadius = false;
  let sawNoFuelWithCoverage = false;
  let sawFlaming = false;
  let sawSmoldering = false;
  let holeCell = null;

  const dt = 1 / 60;
  for (let s = 1; s <= 600; s += 1) {
    model.step(dt);
    const snap = model.getSnapshot();
    if (s % 60 === 0) assertSnapshot(snap);

    for (let id = 0; id < snap.cells.length; id += 1) {
      const c = snap.cells[id];
      assert.ok(c.coverage <= prevCoverage[id] + 1e-7, `cell ${id}: coverage không được tự tăng`);
      prevCoverage[id] = c.coverage;

      if (c.phase === 'flaming') {
        sawFlaming = true;
        const dist = Math.hypot((c.u - originU) * snap.surface.length, (c.v - originV) * snap.surface.width);
        if (dist > DEFAULT_IGNITION.radius * 2) sawSpreadOutsideRadius = true;
      }
      if (c.phase === 'smoldering') sawSmoldering = true;
      if (c.fuel === 0 && c.coverage > 0 && c.char + c.ash > 0) sawNoFuelWithCoverage = true;
      if (!holeCell && c.phase === 'gone') holeCell = c;
    }
  }

  assert.equal(sawFlaming, true, 'phải xuất hiện pha flaming');
  assert.equal(sawSmoldering, true, 'phải xuất hiện pha smoldering');
  assert.equal(sawSpreadOutsideRadius, true, 'cháy phải lan ra ngoài bán kính nguồn châm ban đầu');
  assert.equal(sawNoFuelWithCoverage, true, 'hết fuel chưa biến mất ngay, vẫn còn lớp than/tro che phủ');
  assert.ok(holeCell, 'phải hình thành lỗ thủng gone');

  // Châm lại vào lỗ vừa tạo phải bị từ chối và lỗ không tự hồi phục.
  assert.deepEqual(model.ignite({ u: holeCell.u, v: holeCell.v }), { accepted: false, reason: 'hole' });
  model.step(dt);
  const afterHole = model.getSnapshot().cells[holeCell.id];
  assert.equal(afterHole.phase, 'gone');
  assert.equal(afterHole.coverage, 0);
  assert.equal(afterHole.heat, 0);
});

test('Mốc 2: vách lỗ gone chặn tuyệt đối cầu truyền nhiệt qua vật liệu', () => {
  const surface = { ...DEFAULT_SURFACE, cols: 24, rows: 16 };
  const model = new CombustionModel({ surface });
  const barrierCol = 12;

  // Tạo vách lỗ gone liên tục chia đôi tờ giấy theo chiều dọc.
  for (let row = 0; row < surface.rows; row += 1) {
    const id = row * surface.cols + barrierCol;
    model.grid.coverage[id] = 0;
    model.grid.normalizeCell(id);
  }
  model.grid.syncSnapshotCells();
  assertSnapshot(model.getSnapshot());

  // Châm mạnh ở nửa trái (bán kính nhỏ hơn khoảng cách tới vách lỗ).
  assert.deepEqual(model.ignite({ u: 0.35, v: 0.5, radius: 0.015, power: 1, duration: 1 }), {
    accepted: true,
    reason: 'accepted',
  });

  for (let s = 0; s < 360; s += 1) {
    model.step(1 / 60);
  }
  const snap = model.getSnapshot();
  assertSnapshot(snap);

  let leftBurned = 0;
  for (let row = 0; row < surface.rows; row += 1) {
    for (let col = 0; col < surface.cols; col += 1) {
      const c = snap.cells[row * surface.cols + col];
      if (col < barrierCol && c.fuel < 0.5) leftBurned += 1;
      if (col === barrierCol) {
        assert.equal(c.phase, 'gone');
        assert.equal(c.heat, 0);
      }
      if (col > barrierCol) {
        assert.equal(c.heat, 0, 'nhiệt không được truyền qua vách gone sang nửa phải');
        assert.equal(c.fuel, 1);
        assert.equal(c.phase, 'unburned');
      }
    }
  }
  assert.ok(leftBurned > 0, 'nửa trái phải cháy mạnh để kiểm chứng khả năng chắn của vách');
});

test('Mốc 2: châm yếu nguội về unburned; ô cạn chất cháy nguội dưới ngưỡng giữ lại tro spent', () => {
  // 1) Châm yếu/ngắn: nóng lên rồi nguội tự tắt về unburned.
  const weakModel = new CombustionModel({ surface: { ...DEFAULT_SURFACE, cols: 24, rows: 16 } });
  weakModel.ignite({ u: 0.5, v: 0.5, radius: 0.01, power: 0.6, duration: 0.3 });
  for (let s = 0; s < 180; s += 1) weakModel.step(1 / 60);
  const weakSnap = weakModel.getSnapshot();
  assertSnapshot(weakSnap);
  assert.ok(weakSnap.cells.every(c => c.phase === 'unburned' && c.coverage === 1));

  // 2) Ô đã cháy gần hết nhiên liệu/than nhưng nguội dưới collapseHeatThreshold dừng rã và thành spent.
  const spentModel = new CombustionModel({
    surface: { ...DEFAULT_SURFACE, cols: 12, rows: 8 },
    parameters: { collapseHeatThreshold: 0.5 },
  });
  const id = cellIdAtUV(spentModel.surface, 0.5, 0.5);
  spentModel.grid.fuel[id] = 0;
  spentModel.grid.char[id] = 0.04;
  spentModel.grid.ash[id] = 0.25;
  spentModel.grid.heat[id] = 0.35;
  spentModel.grid.coverage[id] = 0.65;
  spentModel.grid.phaseIndex[id] = PHASE_INDEX.smoldering;
  spentModel.grid.syncSnapshotCells();

  for (let s = 0; s < 1200; s += 1) spentModel.step(1 / 60);
  const spentSnap = spentModel.getSnapshot();
  assertSnapshot(spentSnap);
  const cell = spentSnap.cells[id];
  assert.equal(cell.phase, 'spent');
  assert.equal(cell.fuel, 0);
  assert.equal(cell.char, 0);
  assert.ok(cell.ash > 0.25);
  assert.ok(Math.abs(cell.coverage - 0.65) < 1e-6, 'coverage không rã khi nhiệt dưới collapseHeatThreshold');
  assert.deepEqual(spentModel.ignite({ u: cell.u, v: cell.v }), { accepted: false, reason: 'no-fuel' });
});

test('Mốc 2: double-buffer đối xứng không lệch hướng và ổn định số giữa lưới 32x24 với 64x48', () => {
  // Tắt nhiễu thớ giấy để kiểm chứng đối xứng hoàn hảo 4 hướng khi châm đúng tâm.
  const symSurface = { ...DEFAULT_SURFACE, cols: 25, rows: 19 };
  const symModel = new CombustionModel({
    surface: symSurface,
    parameters: { conductivityJitter: 0, burnRateJitter: 0, fragilityJitter: 0 },
  });
  symModel.ignite({ u: 0.5, v: 0.5, radius: 0.015, power: 1, duration: 0.75 });
  for (let s = 0; s < 120; s += 1) symModel.step(1 / 60);
  const symSnap = symModel.getSnapshot();
  assertSnapshot(symSnap);

  const midC = 12;
  const midR = 9;
  const left = symSnap.cells[midR * 25 + (midC - 2)];
  const right = symSnap.cells[midR * 25 + (midC + 2)];
  const up = symSnap.cells[(midR - 2) * 25 + midC];
  const down = symSnap.cells[(midR + 2) * 25 + midC];
  assert.ok(Math.abs(left.heat - right.heat) < 1e-6, 'đối xứng trái-phải');
  assert.ok(Math.abs(up.heat - down.heat) < 1e-6, 'đối xứng trên-dưới');

  // So sánh tốc độ lan vật lý giữa 32x24 và 64x48 sau 6 giây.
  const measureRadius = (cols, rows) => {
    const surface = { ...DEFAULT_SURFACE, cols, rows };
    const m = new CombustionModel({ surface, seed: 2026 });
    m.ignite({ u: 0.5, v: 0.5 });
    for (let s = 0; s < 360; s += 1) m.step(1 / 60);
    const snap = m.getSnapshot();
    assertSnapshot(snap);
    let maxR = 0;
    for (const c of snap.cells) {
      if (c.phase !== 'unburned') {
        const r = Math.hypot((c.u - 0.5) * surface.length, (c.v - 0.5) * surface.width);
        if (r > maxR) maxR = r;
      }
    }
    return maxR;
  };

  const r32 = measureRadius(32, 24);
  const r64 = measureRadius(64, 48);
  assert.ok(r32 > 0.03 && r64 > 0.03, 'cả hai độ phân giải đều lan rõ rệt');
  assert.ok(Math.abs(r32 - r64) / r64 < 0.25, `tốc độ lan vật lý tương đồng (32x24=${r32.toFixed(4)}m, 64x48=${r64.toFixed(4)}m)`);
});

test('Mốc 3: frontIntensity và 4 cường độ khớp đúng từng phase, mép lạnh luôn = 0', () => {
  const model = new CombustionModel();
  model.ignite({ u: 0.5, v: 0.5 });

  // Kiểm tra tại t = 8s khi tâm đã mở lỗ và 4 góc tờ giấy vẫn nguyên, lạnh.
  for (let s = 0; s < 480; s += 1) model.step(1 / 60);
  const snap = model.getSnapshot();
  assertSnapshot(snap);

  // Bốn góc nguyên, lạnh trên mép giấy không bao giờ tự phát sáng hay phát lửa.
  const { cols, rows } = snap.surface;
  for (const cornerId of [0, cols - 1, (rows - 1) * cols, rows * cols - 1]) {
    const corner = snap.cells[cornerId];
    assert.equal(corner.phase, 'unburned');
    assert.equal(corner.frontIntensity, 0);
    assert.equal(corner.fireIntensity, 0);
    assert.equal(corner.smokeIntensity, 0);
    assert.equal(corner.glowIntensity, 0);
    assert.equal(corner.emberIntensity, 0);
  }

  let flamingCount = 0;
  let smolderingCount = 0;
  let heatingCount = 0;
  let goneCount = 0;

  for (const c of snap.cells) {
    if (c.phase === 'flaming') {
      flamingCount += 1;
      assert.ok(c.frontIntensity > 0);
      assert.ok(c.fireIntensity > 0);
      assert.ok(c.smokeIntensity > 0);
      assert.ok(c.glowIntensity > 0);
      assert.ok(c.emberIntensity <= 0.1, 'ember giữ vừa phải khớp pool TV3');
    } else if (c.phase === 'smoldering') {
      smolderingCount += 1;
      assert.ok(c.frontIntensity > 0);
      assert.equal(c.fireIntensity, 0, 'smoldering tuyệt đối không có fireIntensity');
      assert.ok(c.smokeIntensity > 0);
      assert.ok(c.glowIntensity > 0);
    } else if (c.phase === 'cooling') {
      assert.equal(c.frontIntensity, 0);
      assert.equal(c.fireIntensity, 0);
      assert.equal(c.emberIntensity, 0);
    } else if (c.phase === 'heating') {
      heatingCount += 1;
      assert.equal(c.frontIntensity, 0);
      assert.equal(c.fireIntensity, 0);
      assert.equal(c.glowIntensity, 0);
      assert.equal(c.emberIntensity, 0);
    } else if (c.phase === 'gone' || c.phase === 'spent' || c.phase === 'unburned') {
      if (c.phase === 'gone') goneCount += 1;
      assert.equal(c.frontIntensity, 0);
      assert.equal(c.fireIntensity, 0);
      assert.equal(c.smokeIntensity, 0);
      assert.equal(c.glowIntensity, 0);
      assert.equal(c.emberIntensity, 0);
    }
  }

  assert.ok(flamingCount > 0 && smolderingCount > 0 && heatingCount > 0 && goneCount > 0);
});

test('Mốc 3: PaperSurface.createSources đồng bộ mô hình động và giữ tổng phát ổn định khi đổi độ phân giải', () => {
  const measureEmission = (cols, rows) => {
    const surface = { ...DEFAULT_SURFACE, cols, rows };
    const ps = new PaperSurface(surface);
    const m = new CombustionModel({ surface, seed: 2026 });
    m.ignite({ u: 0.5, v: 0.5 });
    for (let s = 0; s < 720; s += 1) m.step(1 / 60);
    const snap = m.getSnapshot();
    assertSnapshot(snap);
    const sources = ps.createSources(snap);

    let fireTotal = 0;
    let smokeTotal = 0;
    let emberTotal = 0;
    let hasSmokeOnly = false;
    for (const src of sources) {
      const cell = snap.cells[src.cellId];
      assert.notEqual(cell.phase, 'gone');
      assert.notEqual(cell.phase, 'unburned');
      assert.notEqual(cell.phase, 'spent');
      if (src.fireIntensity === 0 && src.smokeIntensity > 0) hasSmokeOnly = true;
      const w = src.areaM2 * src.coverage;
      fireTotal += w * src.fireIntensity;
      smokeTotal += w * src.smokeIntensity;
      emberTotal += w * src.emberIntensity;
    }
    assert.equal(hasSmokeOnly, true, 'phải tồn tại nguồn chỉ phát khói (smoldering/heating/cooling)');
    return { count: sources.length, fireTotal, smokeTotal, emberTotal };
  };

  const e32 = measureEmission(32, 24);
  const e64 = measureEmission(64, 48);
  assert.ok(e32.count > 0 && e64.count > 0);
  // Tăng 4x số ô không tự nhân 4x tổng lượng phát (sai lệch giữ trong biên vật lý hợp lý).
  assert.ok(Math.abs(e64.fireTotal - e32.fireTotal) / e64.fireTotal < 0.35);
  assert.ok(Math.abs(e64.smokeTotal - e32.smokeTotal) / e64.smokeTotal < 0.35);
  assert.ok(Math.abs(e64.emberTotal - e32.emberTotal) / e64.emberTotal < 0.35);
});

test('Mốc 3: đa lượt reset lặp lại từng bit với cùng seed và đổi hình thái khi đổi seed', () => {
  const surface = { ...DEFAULT_SURFACE, cols: 32, rows: 24 };
  const model = new CombustionModel({ surface, seed: 2026 });

  const runEpisode = () => {
    model.ignite({ u: 0.5, v: 0.5 });
    for (let s = 0; s < 480; s += 1) model.step(1 / 60);
    return structuredClone(model.getSnapshot());
  };

  const run1 = runEpisode();
  assertSnapshot(run1);
  assert.ok(run1.cells.some(c => c.fireIntensity > 0 && c.frontIntensity > 0));

  // Reset giữ nguyên seed 2026: kết quả lượt 2 phải giống hệt lượt 1 (kể cả front và 4 intensity).
  model.reset({ seed: 2026 });
  assert.ok(model.getSnapshot().cells.every(c => c.coverage === 1 && c.phase === 'unburned' && c.frontIntensity === 0));
  const run2 = runEpisode();
  assert.deepEqual(run2, run1);

  // Reset đổi seed 4242: vẫn hợp lệ hợp đồng nhưng khác hình thái cháy do trường fBM khác.
  model.reset({ seed: 4242 });
  const run3 = runEpisode();
  assertSnapshot(run3);
  assert.notDeepEqual(run3.cells.map(c => c.heat), run1.cells.map(c => c.heat));
});

test('Cải thiện 2: Ca A châm yếu không phát hiệu ứng; tiền nhiệt phân chỉ sinh khói khi có phân hủy', () => {
  const model = new CombustionModel({ seed: 2026 });
  const ps = new PaperSurface(DEFAULT_SURFACE);

  assert.equal(model.hasPendingActivity(), false);
  assert.deepEqual(model.ignite({ u: 0.5, v: 0.5, power: 0.1, duration: 0.1 }), {
    accepted: true,
    reason: 'accepted',
  });
  assert.equal(model.hasPendingActivity(), true);

  for (let s = 1; s <= 180; s += 1) {
    model.step(1 / 60);
    const snap = model.getSnapshot();
    assert.equal(ps.createSources(snap).length, 0, 'châm yếu không sinh nguồn hiệu ứng hay lửa');
    assert.ok(snap.cells.every(c => c.phase !== 'flaming' && c.smokeIntensity === 0));
  }
  assert.equal(model.hasPendingActivity(), false);

  // Ô ấm dưới pyrolysisThreshold (heating) không được phát khói; vượt ngưỡng mới có tiền nhiệt phân & khói sớm.
  const pyroModel = new CombustionModel({ surface: { ...DEFAULT_SURFACE, cols: 12, rows: 8 } });
  const id = cellIdAtUV(pyroModel.surface, 0.5, 0.5);
  pyroModel.ignite({ u: 0.5, v: 0.5, radius: 0.012, power: 0.5, duration: 0.45 });

  let sawWarmWithoutSmoke = false;
  let sawPrePyrolysisSmoke = false;
  for (let s = 1; s <= 40; s += 1) {
    pyroModel.step(1 / 60);
    const cell = pyroModel.getSnapshot().cells[id];
    if (cell.phase === 'heating' && cell.heat < DEFAULT_COMBUSTION_PARAMETERS.pyrolysisThreshold) {
      assert.equal(cell.smokeIntensity, 0, 'chưa nhiệt phân không phát khói');
      assert.equal(cell.fuel, 1);
      sawWarmWithoutSmoke = true;
    }
    if (cell.phase === 'heating' && cell.heat > DEFAULT_COMBUSTION_PARAMETERS.pyrolysisThreshold && cell.fuel < 1) {
      assert.ok(cell.char > 0 && cell.smokeIntensity > 0);
      sawPrePyrolysisSmoke = true;
    }
  }
  assert.equal(sawWarmWithoutSmoke, true);
  assert.equal(sawPrePyrolysisSmoke, true);
});

test('Cải thiện 2: Ca C tự tắt do nguội khi còn fuel, hasPendingActivity về false và cho phép châm lại', () => {
  const model = new CombustionModel({ seed: 2026 });
  const ps = new PaperSurface(DEFAULT_SURFACE);
  const cid = cellIdAtUV(DEFAULT_SURFACE, 0.259, 0.832);

  model.ignite({ u: 0.259, v: 0.832 });
  let sawFlameAfterSourceExpired = false;
  for (let s = 1; s <= 720; s += 1) {
    model.step(1 / 60);
    const snap = model.getSnapshot();
    if (s > 50 && snap.cells[cid].phase === 'flaming') sawFlameAfterSourceExpired = true;
  }
  assert.equal(sawFlameAfterSourceExpired, true, 'đám cháy phải tự duy trì sau khi mồi 0.75s đã tắt');

  const cooled = model.getSnapshot();
  assertSnapshot(cooled);
  const cell = cooled.cells[cid];
  assert.equal(ps.createSources(cooled).length, 0);
  assert.equal(model.hasPendingActivity(), false);
  assert.ok(cell.fuel > 0 && cell.char > 0, 'ô tắt do nguội vẫn còn nhiên liệu/than');

  // Châm lại vào ô nguội còn nhiên liệu phải được chấp nhận và bén cháy lại.
  assert.deepEqual(model.ignite({ u: 0.259, v: 0.832 }), { accepted: true, reason: 'accepted' });
  assert.equal(model.hasPendingActivity(), true);
  for (let s = 0; s < 45; s += 1) model.step(1 / 60);
  assert.ok(model.getSnapshot().cells[cid].heat > DEFAULT_COMBUSTION_PARAMETERS.ignitionThreshold);
});

test('Cải thiện 2: chặn cầu dẫn nhiệt chéo khi cả hai ô cạnh kề đều là gone', () => {
  const surface = { ...DEFAULT_SURFACE, cols: 6, rows: 6 };
  const model = new CombustionModel({ surface });

  // Tạo 2 ô đi chéo (2,2) và (3,3) bị ngăn hoàn toàn bởi 2 ô lỗ gone tại (3,2) và (2,3),
  // đồng thời bọc lỗ xung quanh (3,3) để đường duy nhất có thể chạm (3,3) là góc chéo từ (2,2).
  const keep = new Set([2 * 6 + 2, 3 * 6 + 3]);
  for (let id = 0; id < 36; id += 1) {
    if (!keep.has(id)) {
      model.grid.coverage[id] = 0;
      model.grid.normalizeCell(id);
    }
  }
  model.grid.heat[2 * 6 + 2] = 0.95;
  model.grid.syncSnapshotCells();
  model.fineMask.syncFromGrid(model.grid.coverage);

  for (let s = 0; s < 120; s += 1) model.step(1 / 60);
  const snap = model.getSnapshot();
  assertSnapshot(snap);
  assert.equal(snap.cells[3 * 6 + 3].heat, 0, 'không được truyền nhiệt chéo xuyên qua 2 ô cạnh đã gone');
  assert.equal(snap.cells[3 * 6 + 3].phase, 'unburned');
});

test('Cải thiện 2: hai đám cháy gặp nhau tại (0.3,0.5) và (0.7,0.5) an toàn, tổng vật liệu <= 1', () => {
  const model = new CombustionModel({ seed: 2026 });
  assert.deepEqual(model.ignite({ u: 0.3, v: 0.5 }), { accepted: true, reason: 'accepted' });
  assert.deepEqual(model.ignite({ u: 0.7, v: 0.5 }), { accepted: true, reason: 'accepted' });

  for (let s = 1; s <= 600; s += 1) {
    model.step(1 / 60);
    if (s % 120 === 0) {
      const snap = model.getSnapshot();
      assertSnapshot(snap);
      for (const c of snap.cells) {
        assert.ok(c.fuel + c.char + c.ash <= 1 + 1e-6);
      }
    }
  }
  // Vùng giữa (0.5, 0.5) đã bị hai đám cháy gặp nhau đốt qua.
  const midId = cellIdAtUV(DEFAULT_SURFACE, 0.5, 0.5);
  assert.ok(model.getSnapshot().cells[midId].fuel < 0.5);
});

test('Cải thiện 2: FinePaperMask kiểm tra phần còn giấy và phần thủng trong cùng một ô, đơn điệu và reset kín', () => {
  const model = new CombustionModel({ seed: 2026 });
  const mask = new PaperMask(model.getSnapshot());
  model.ignite({ u: 0.5, v: 0.5 });

  let partialCellId = -1;
  for (let s = 1; s <= 360; s += 1) {
    model.step(1 / 60);
    for (let id = 0; id < model.grid.cellCount; id += 1) {
      const p = model.fineMask.presentCounts[id];
      if (p > 0 && p < model.fineMask.pointsPerCell && model.grid.canIgnite(id)) {
        partialCellId = id;
        break;
      }
    }
    if (partialCellId !== -1) break;
  }
  assert.notEqual(partialCellId, -1, 'phải tồn tại ô đang rã có cả điểm còn giấy và điểm thủng');

  const snap = model.getSnapshot();
  mask.sync(snap);
  const sub = snap.fineMask.subdivision;
  const cellCol = partialCellId % snap.surface.cols;
  const cellRow = Math.floor(partialCellId / snap.surface.cols);

  let holeUV = null;
  let solidUV = null;
  for (let sy = 0; sy < sub; sy += 1) {
    for (let sx = 0; sx < sub; sx += 1) {
      const mx = cellCol * sub + sx;
      const my = cellRow * sub + sy;
      const uv = { u: (mx + 0.5) / snap.fineMask.cols, v: (my + 0.5) / snap.fineMask.rows };
      const val = snap.fineMask.data[my * snap.fineMask.cols + mx];
      if (val === 0 && !holeUV) holeUV = uv;
      if (val > 0 && !solidUV) solidUV = uv;
    }
  }
  assert.ok(holeUV && solidUV, 'cùng một ô phải có cả điểm thủng lẫn điểm còn giấy');

  // Cả PaperMask (CPU picking) và CombustionModel.ignite() đều từ chối phần thủng và chấp nhận phần còn giấy.
  assert.equal(mask.sample(holeUV.u, holeUV.v).present, false);
  assert.deepEqual(model.ignite(holeUV), { accepted: false, reason: 'hole' });
  assert.equal(mask.sample(solidUV.u, solidUV.v).present, true);
  assert.deepEqual(model.ignite(solidUV), { accepted: true, reason: 'accepted' });

  // Đơn điệu xóa điểm: lưu bản sao mask rồi chạy thêm bước, không điểm 0 nào được hồi thành 255.
  const beforeData = Uint8Array.from(snap.fineMask.data);
  for (let s = 0; s < 30; s += 1) model.step(1 / 60);
  for (let i = 0; i < beforeData.length; i += 1) {
    if (beforeData[i] === 0) assert.equal(snap.fineMask.data[i], 0);
  }

  // Reset khôi phục mặt nạ mịn kín hoàn toàn.
  model.reset({ seed: 2026 });
  assert.ok(model.getSnapshot().fineMask.data.every(v => v === 255));
});

test('Cải thiện 2: ổn định số CFL (substeps <= 16) trên lưới 96x72 và 128x96', () => {
  for (const [cols, rows] of [[96, 72], [128, 96]]) {
    const surface = { ...DEFAULT_SURFACE, cols, rows };
    const model = new CombustionModel({ surface, seed: 2026 });
    model.ignite({ u: 0.5, v: 0.5 });
    for (let s = 0; s < 60; s += 1) {
      model.step(1 / 60);
      assert.ok(model.lastSubsteps >= 1 && model.lastSubsteps <= DEFAULT_COMBUSTION_PARAMETERS.maxInternalSubsteps);
    }
    const snap = model.getSnapshot();
    assertSnapshot(snap);
    assert.ok(snap.cells.some(c => c.phase === 'flaming'));
  }
});

test('Đợt cuối: khóa lỗi đối xứng FinePaperMask 2x1 (subdivision 4, ngưỡng 0.33) và kiểm tra điểm trong cùng ô', () => {
  const createUniformMask = () => {
    const mask = new FinePaperMask({ cols: 2, rows: 1, seed: 2026, subdivision: 4 });
    mask.thresholds.fill(0.33);
    return mask;
  };

  const maskForward = createUniformMask();
  const maskReverse = createUniformMask();
  const covForward = new Float32Array([0.1, 0.5]);
  const covReverse = new Float32Array([0.5, 0.1]);

  // Chạy cùng số bước (bước 1 làm cạn ô 0.1 sau lượt nội suy; bước 2 cập nhật biên ô 0.5 kế bên).
  for (let step = 0; step < 3; step += 1) {
    maskForward.syncFromGrid(covForward, id => { covForward[id] = 0; });
    maskReverse.syncFromGrid(covReverse, id => { covReverse[id] = 0; });

    const copyF = Uint8Array.from(maskForward.getView().data);
    const copyR = Uint8Array.from(maskReverse.getView().data);

    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        assert.equal(
          copyF[y * 8 + x],
          copyR[y * 8 + (7 - x)],
          `bước ${step}: lệch đối xứng tại (${x}, ${y})`,
        );
      }
    }
  }

  // Ô còn giấy (coverage = 0.5, cột 1 của forward -> mx = 4..7) phải có cả phần thủng (mx=4) và phần còn giấy (mx=5..7).
  const finalView = maskForward.getView();
  assert.equal(isFineMaskPresentAtUV(finalView, 4.5 / 8, 0.5), false, 'phần sát biên lỗ trong ô 0.5 đã thủng');
  assert.equal(isFineMaskPresentAtUV(finalView, 7.5 / 8, 0.5), true, 'phần bên trong ô 0.5 vẫn còn giấy');
});

test('Đợt cuối: cấu hình cảnh thật maskSubdivision=8 (512x384) bảo toàn thứ tự pha, lúc tắt lửa còn than nóng và reset cùng seed', () => {
  const model = new CombustionModel({ seed: 2026, parameters: { maskSubdivision: 8 } });
  const ps = new PaperSurface(DEFAULT_SURFACE);
  const initSnap = assertSnapshot(model.getSnapshot());
  assert.equal(initSnap.fineMask.cols, 512);
  assert.equal(initSnap.fineMask.rows, 384);

  model.ignite({ u: 0.5, v: 0.5 });
  const prevCoverage = Float32Array.from(model.grid.coverage);
  const phaseOrder = [];
  let sawHotCharAfterFlameOut = false;

  for (let s = 1; s <= 360; s += 1) {
    model.step(1 / 60);
    const snap = model.getSnapshot();
    if (s % 120 === 0) assertSnapshot(snap);

    const center = snap.cells[1568];
    if (phaseOrder[phaseOrder.length - 1] !== center.phase) {
      phaseOrder.push(center.phase);
    }
    if (center.phase === 'smoldering') {
      assert.equal(center.fireIntensity, 0);
      if (center.smokeIntensity > 0 && center.glowIntensity > 0) {
        sawHotCharAfterFlameOut = true;
      }
    }

    for (let id = 0; id < snap.cells.length; id += 1) {
      const c = snap.cells[id];
      assert.ok(c.coverage <= prevCoverage[id] + 1e-7);
      prevCoverage[id] = c.coverage;
      assert.ok(c.fuel + c.char + c.ash <= 1 + 1e-6);
      if (c.phase === 'gone') {
        assert.equal(c.fireIntensity + c.smokeIntensity + c.glowIntensity + c.emberIntensity, 0);
      }
    }
  }

  assert.deepEqual(phaseOrder, ['unburned', 'heating', 'flaming', 'smoldering', 'gone']);
  assert.equal(sawHotCharAfterFlameOut, true);
  assert.ok(ps.createSources(model.getSnapshot()).every(src => model.getSnapshot().cells[src.cellId].phase !== 'gone'));

  const firstCells = structuredClone(model.getSnapshot().cells);
  const firstMask = Uint8Array.from(model.getSnapshot().fineMask.data);

  model.reset({ seed: 2026 });
  assertSnapshot(model.getSnapshot());
  model.ignite({ u: 0.5, v: 0.5 });
  for (let s = 1; s <= 360; s += 1) model.step(1 / 60);

  assert.deepEqual(model.getSnapshot().cells, firstCells);
  assert.deepEqual(Uint8Array.from(model.getSnapshot().fineMask.data), firstMask);

  // Ca C trên cùng cấu hình maskSubdivision=8 (ô 2512): tự tắt khi còn nhiên liệu, báo hết hoạt động và châm lại được.
  model.reset({ seed: 2026 });
  model.ignite({ u: 0.259, v: 0.832 });
  for (let s = 1; s <= 500; s += 1) model.step(1 / 60);
  const edgeCell = model.getSnapshot().cells[2512];
  assert.equal(model.hasPendingActivity(), false);
  assert.equal(edgeCell.phase, 'cooling');
  assert.ok(edgeCell.fuel > 0 && edgeCell.char > 0);
  assert.deepEqual(model.ignite({ u: 0.259, v: 0.832 }), { accepted: true, reason: 'accepted' });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LogSurface } from '../src/scene/LogSurface.js';
import { CONTRACT_VERSION } from '../src/config/defaults.js';

test('bốn góc và phép chọn ở biên u/v = 1', () => {
  const surface = new LogSurface();
  assert.deepEqual(surface.toWorld(0, 0), { x: -1.2, y: 0.5, z: -0.4 });
  assert.deepEqual(surface.toWorld(1, 1), { x: 1.2, y: 0.5, z: 0.4 });
  assert.deepEqual(surface.toWorld(0, 1), { x: -1.2, y: 0.5, z: 0.4 });
  assert.deepEqual(surface.toWorld(1, 0), { x: 1.2, y: 0.5, z: -0.4 });
  assert.equal(surface.cellIdAt(0, 0), 0);
  assert.equal(surface.cellIdAt(1, 1), 511);
  assert.equal(surface.cellIdAt(1, 0), 31);
  assert.equal(surface.cellIdAt(0, 1), 480);
});

test('đổi tọa độ qua lại và từ chối điểm không thuộc mặt chẻ', () => {
  const surface = new LogSurface();
  const uv = surface.worldToUV(surface.toWorld(0.3, 0.7));
  assert.ok(Math.abs(uv.u - 0.3) < 1e-9 && Math.abs(uv.v - 0.7) < 1e-9);
  assert.equal(surface.worldToUV({ x: 2, y: 0.5, z: 0 }), null);
  assert.equal(surface.worldToUV({ x: 0, y: 0, z: 0 }), null);
  assert.throws(() => surface.cellIdAt(-0.01, 0.5), RangeError);
});

test('nguồn phát giữ vùng chỉ có khói và đúng cấu hình mặt', () => {
  const fixture = JSON.parse(readFileSync(new URL('../docs/fixtures/snapshot.v1.json', import.meta.url), 'utf8'));
  const surface = new LogSurface(fixture.surface);
  const sources = surface.createSources(fixture);
  assert.ok(sources.some(s => s.fireIntensity === 0 && s.smokeIntensity > 0));
  assert.ok(sources.every(s => s.areaM2 === 0.24));
  assert.throws(() => new LogSurface().createSources(fixture), /cùng surface/);
});

test('diện tích có trọng số không nhân tổng rate khi tăng số ô', () => {
  const totals = [];
  for (const [cols, rows] of [[16, 8], [32, 16]]) {
    const surface = new LogSurface({ id: 'log-top', length: 2.4, width: 0.8, topY: 0.5, cols, rows });
    const cells = Array.from({ length: cols * rows }, (_, id) => ({
      id, u: ((id % cols) + 0.5) / cols, v: (Math.floor(id / cols) + 0.5) / rows,
      heat: 0.8, fuel: 0.5, char: 0.2, ash: 0.1, phase: 'flaming',
      fireIntensity: 0.7, smokeIntensity: 0.5, glowIntensity: 0.3, emberIntensity: 0.1,
    }));
    const snapshot = { contractVersion: CONTRACT_VERSION, revision: 0, simTime: 0, seed: 2026,
      surface: surface.config, cells };
    totals.push(surface.createSources(snapshot).reduce((sum, s) => sum + 100 * s.areaM2 * s.smokeIntensity, 0));
  }
  assert.ok(Math.abs(totals[0] - totals[1]) < 1e-9);
  assert.ok(Math.abs(totals[0] - 96) < 1e-9);
});

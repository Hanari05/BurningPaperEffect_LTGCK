import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createPaperMesh } from '../src/scene/PaperMesh.js';
import { PaperSurface } from '../src/scene/PaperSurface.js';
import { DEFAULT_SURFACE } from '../src/config/defaults.js';

const fixture = () => JSON.parse(readFileSync(new URL('../docs/fixtures/paper-snapshot.v2.json', import.meta.url), 'utf8'));

test('mesh có đúng kích thước, UV theo +X/+Z, normal +Y và nhận vật liệu hai mặt', () => {
  const config = { ...DEFAULT_SURFACE, length: 0.32, width: 0.18, height: 0.045 };
  const surface = new PaperSurface(config);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = createPaperMesh(config, material);
  const { position, uv, normal } = mesh.geometry.attributes;
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7);
  assert.equal(mesh.material, material);
  assert.equal(mesh.geometry.index.count, 6);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], index) => {
    const world = surface.toWorld(u, v);
    close(position.getX(index), world.x);
    close(position.getY(index), world.y);
    close(position.getZ(index), world.z);
    assert.deepEqual([uv.getX(index), uv.getY(index)], [u, v]);
    assert.deepEqual([normal.getX(index), normal.getY(index), normal.getZ(index)], [0, 1, 0]);
  });
  const u = (17.5 / config.cols);
  const v = (12.5 / config.rows);
  const { x, y, z } = surface.toWorld(u, v);
  for (const sign of [-1, 1]) {
    const hit = new Raycaster(new Vector3(x, y + sign, z), new Vector3(0, -sign, 0)).intersectObject(mesh)[0];
    close(hit.uv.x, u);
    close(hit.uv.y, v);
    assert.equal(surface.cellIdAt(hit.uv.x, hit.uv.y), 12 * config.cols + 17);
  }
  mesh.geometry.dispose();
  material.dispose();
});

test('bốn góc giấy, height không phải độ dày, chọn đúng biên UV=1', () => {
  const s = new PaperSurface();
  for (const [u,v] of [[0,0],[1,0],[0,1],[1,1]]) {
    const p = s.toWorld(u,v);
    assert.equal(p.x, (u-.5)*.297); assert.equal(p.z, (v-.5)*.21); assert.equal(p.y,.035);
  }
  assert.equal(s.cellIdAt(0,0),0);
  assert.equal(s.cellIdAt(1,0),63);
  assert.equal(s.cellIdAt(0,1),47*64);
  assert.equal(s.cellIdAt(1,1),64*48-1);
});
test('đổi tọa độ hai chiều và từ chối điểm không thuộc mặt giấy', () => {
  const s = new PaperSurface();
  const uv = s.worldToUV(s.toWorld(.3,.7));
  assert.ok(Math.abs(uv.u-.3)<1e-9 && Math.abs(uv.v-.7)<1e-9);
  assert.equal(s.worldToUV({x:1,y:.035,z:0}), null);
  assert.equal(s.worldToUV({x:0,y:0,z:0}), null);
  assert.throws(() => s.cellIdAt(-.01,.5), RangeError);
});
test('nguồn không phát từ gone và vẫn có ô chỉ phát khói', () => {
  const f = fixture(); const s = new PaperSurface(f.surface); const sources = s.createSources(f);
  assert.ok(sources.some(c => c.fireIntensity === 0 && c.smokeIntensity > 0));
  assert.ok(sources.every(c => f.cells[c.cellId].phase !== 'gone'));
  assert.ok(sources.every(c => c.areaM2 > 0 && c.coverage > 0));
  const a = sources[0]; const c = f.cells[a.cellId];
  assert.deepEqual(a.position, s.toWorld(c.u,c.v));
  assert.throws(() => new PaperSurface().createSources(f), /cùng surface/);
});
test('emission không tăng theo số ô và coverage được tính đúng một lần', () => {
  const totalRate = (cols, rows, coverage) => {
    const surface = { ...DEFAULT_SURFACE, cols, rows };
    const s = new PaperSurface(surface);
    const cells = Array.from({length:cols*rows},(_,id)=>({id,
      u:((id%cols)+.5)/cols,v:(Math.floor(id/cols)+.5)/rows,
      coverage,frontIntensity:1,fireIntensity:.7,smokeIntensity:.5,glowIntensity:.3,emberIntensity:.1}));
    return s.createSources({surface,cells}).reduce((sum,c)=>sum+100*c.areaM2*c.coverage*c.smokeIntensity,0);
  };
  const full = totalRate(16,12,1);
  assert.ok(Math.abs(full-totalRate(64,48,1))<1e-9);
  assert.ok(Math.abs(totalRate(64,48,.5)-full/2)<1e-9);
  assert.ok(Math.abs(full-.297*.21*100*.5)<1e-9);
});
test('sources rỗng khi toàn bộ giấy đã mất', () => {
  const f = fixture();
  f.cells.forEach(c => Object.assign(c,{coverage:0,fireIntensity:0,smokeIntensity:0,glowIntensity:0,emberIntensity:0}));
  assert.deepEqual(new PaperSurface(f.surface).createSources(f),[]);
});

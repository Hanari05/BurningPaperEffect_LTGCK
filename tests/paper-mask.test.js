import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PaperMask } from '../src/scene/PaperMask.js';
import { PaperSurface } from '../src/scene/PaperSurface.js';
import { coverageByte, COVERAGE_CUTOFF_BYTE, isMaterialPresent, canIgniteCell } from '../src/shared/paperRules.js';

const fixture = () => JSON.parse(readFileSync(new URL('../docs/fixtures/paper-snapshot.v2.json', import.meta.url), 'utf8'));

test('lỗ không được chọn châm, giấy nguyên được chọn', () => {
  const f = fixture(); const mask = new PaperMask(f);
  const hole = f.cells.find(c=>c.phase==='gone');
  assert.equal(mask.sample(hole.u,hole.v).present,false);
  assert.equal(mask.sample(hole.u,hole.v).ignitable,false);
  const paper = f.cells.find(c=>c.phase==='unburned');
  assert.equal(mask.sample(paper.u,paper.v).ignitable,true);
});
test('tro nguội vẫn che phủ nhưng không châm được, than âm ỉ còn có thể nhận nhiệt', () => {
  const f = fixture(); const mask = new PaperMask(f);
  const ash = f.cells.find(c=>c.phase==='spent');
  const result = mask.sample(ash.u,ash.v);
  assert.equal(result.present,true); assert.equal(result.ignitable,false);
  assert.equal(canIgniteCell(f.cells.find(c=>c.phase==='smoldering')),true);
});
test('ngưỡng presence CPU khớp byte/nearest trong shader', () => {
  for(const coverage of [0,.005,.009,.01,.2,.6,1]) {
    const cpu = isMaterialPresent({coverage});
    const shader = coverageByte(coverage) >= COVERAGE_CUTOFF_BYTE + .5;
    assert.equal(cpu,shader);
  }
});
test('world picking và UV chọn đúng cùng ô; biên 1 không tràn', () => {
  const f = fixture(); const mask = new PaperMask(f); const surface = new PaperSurface(f.surface);
  for(const c of f.cells) {
    const uv = surface.worldToUV(surface.toWorld(c.u,c.v));
    assert.equal(mask.sample(uv.u,uv.v).cellId,c.id);
  }
  assert.equal(mask.sample(1,1).cellId,f.cells.length-1);
  assert.throws(()=>mask.sample(NaN,.5),RangeError);
});
test('mask nhận snapshot mới sau reset, không giữ lỗ cũ', () => {
  const f = fixture(); const mask = new PaperMask(f); const hole = f.cells.find(c=>c.phase==='gone');
  const reset = structuredClone(f);
  reset.cells.forEach(c=>Object.assign(c,{phase:'unburned',coverage:1,fuel:1,char:0,ash:0}));
  mask.sync(reset);
  assert.equal(mask.sample(hole.u,hole.v).present,true);
  assert.equal(mask.sample(hole.u,hole.v).ignitable,true);
});

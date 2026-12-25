import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SURFACE } from '../src/config/defaults.js';
import { CurvedPaper } from '../src/scene/CurvedPaper.js';

function sheetAtRest() {
  const surface = DEFAULT_SURFACE;
  const cells = Array.from({length: surface.cols * surface.rows}, (_, id) => ({
    id, heat: 0, coverage: 1, fuel: 1
  }));
  const sheet = new CurvedPaper(surface);
  sheet.update({ cells, revision: 0 });
  return { sheet, cells };
}

test('Localized heat wrinkles and shrinks the sheet before a hole opens; reset clears all axes', () => {
  const { sheet, cells } = sheetAtRest();
  const before = [sheet.x.slice(), sheet.y.slice(), sheet.z.slice()];
  const far = sheet.toWorld(.1,.1);
  for (const cell of cells) {
    if (cell.id % 64 >= 44 && cell.id / 64 >= 28) cell.heat = 1;
  }
  const warm = sheetAtRest().sheet.toWorld(1,1);
  for (let revision=1; revision<=30; revision++) sheet.update({cells,revision});
  const p = sheet.toWorld(1,1);
  assert.ok(p.x < warm.x && p.z < warm.z && p.y > warm.y);
  assert.deepEqual(sheet.toWorld(.1,.1),far);
  for (const cell of cells) if (cell.heat) cell.fuel = cell.coverage = 0;
  for (let revision=31; revision<=60; revision++) sheet.update({cells,revision});
  const curled = sheet.toWorld(1,1);
  assert.ok(curled.y > p.y + .005 && curled.x < p.x);
  for (const cell of cells) Object.assign(cell,{heat:0, fuel:1, coverage:1});
  sheet.update({cells,revision:0});
  assert.deepEqual([sheet.x,sheet.y,sheet.z],before);
});

test('Contracted sheet retains upward normals and reversible UV mapping on both triangles', () => {
  const { sheet, cells } = sheetAtRest();
  for (const cell of cells) {
    if (cell.id%64 > 50 && Math.floor(cell.id/64)>34) cell.fuel = cell.coverage = 0;
  }
  sheet.update({cells,revision:0});
  for (let j=60; j<sheet.h; j++) for (let i=90; i<sheet.w; i++) {
    for (const offset of [.2,.8]) {
      const u=(i+offset)/sheet.w, v=(j+1-offset)/sheet.h;
      const {position,normal} = sheet.at(u,v);
      assert.ok(normal.y>0);
      assert.ok(Math.abs(Math.hypot(normal.x,normal.y,normal.z)-1)<1e-6);
      const uv = sheet.worldToUV(position);
      assert.ok(uv && Math.abs(u-uv.u)<1e-6 && Math.abs(v-uv.v)<1e-6);
    }
  }
  assert.equal(sheet.worldToUV({x:.7,y:0,z:0}),null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, Vector3 } from 'three';
import { DEFAULT_SURFACE } from '../src/config/defaults.js';
import { CurvedPaper } from '../src/scene/CurvedPaper.js';
import { PaperEdgeField } from '../src/scene/PaperEdgeField.js';

test('Final: dynamic normals and picking bounds cover the folded mesh including corners', () => {
  const config = DEFAULT_SURFACE;
  const sheet = new CurvedPaper(config);
  const cells = Array.from({length:config.cols*config.rows}, (_, i) => ({
    fuel: i%config.cols < 21 ? .2 : .9, heat: .55, coverage: i%config.cols < 16 ? 0 : 1
  }));
  const mesh = sheet.buildMesh(new MeshBasicMaterial());
  sheet.update({cells, revision:0});
  sheet.syncMesh();
  const { attributes:{position,normal}, boundingSphere } = mesh.geometry;
  const point = new Vector3();
  for (let i=0;i<position.count;i++) {
    assert.ok(boundingSphere.containsPoint(point.fromBufferAttribute(position,i)));
    point.fromBufferAttribute(normal,i);
    assert.ok(point.y>0 && Math.abs(point.length()-1)<1e-6);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('Final: grouped mask updates match byte sampling on offset views and a partial last word', () => {
  const cols=13, rows=7, n=cols*rows;
  const aligned = new PaperEdgeField(cols,rows);
  const offset = new PaperEdgeField(cols,rows);
  const data = new Uint8Array(n).fill(255);
  const bytes = new Uint8Array(n+1).subarray(1);
  for (const i of [0,1,2,3,31,37,n-1,n-2,0,37]) {
    data[i] ^= 255;
    bytes.set(data);
    assert.equal(aligned.sync({cols,rows,data}),true);
    assert.equal(offset.sync({cols,rows,data:bytes}),true);
    assert.deepEqual(aligned.data,offset.data);
    assert.deepEqual(aligned.previous,data);
    assert.equal(aligned.sync({cols,rows,data}),false);
  }
});

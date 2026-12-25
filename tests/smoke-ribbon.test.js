import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { WindField } from '../src/environment/WindField.js';
import { SmokeRibbon } from '../src/effects/SmokeRibbon.js';

function setup(speed = 0, angleDeg = 0) {
  const scene = new Scene();
  const effect = new SmokeRibbon({scene, capacity: 1, seed: 22});
  const cell = {u: .5,v: .5,coverage: 1,smokeIntensity: .8,phase:'smoldering'};
  const mask = {cols:1, rows:1, data:new Uint8Array([255])};
  const context = {
    sources:[{cellId:0, smokeIntensity:.8, position:{x:0,y:.04,z:0}}],
    snapshot:{cells:[cell],fineMask:mask}, wind:new WindField({speed,angleDeg}),simTime:0
  };
  function advance(n) {
    for(let i=0;i<n;i++) {
      context.simTime += 1/60;
      effect.step(1/60,context);
    }
    effect.sync();
  }
  return {scene,effect,mask,advance};
}

test('No ribbons on a hole; detached parcels disperse after losing their root',()=>{
  const {mask,effect,advance}=setup();
  mask.data[0]=0;
  advance(30);
  assert.equal(effect.getStats().alive,0);
  mask.data[0]=255;
  advance(50);
  assert.equal(effect.mesh.visible,true);
  const count=effect.strips[0].count;
  mask.data[0]=0;
  advance(10);
  assert.equal(effect.strips[0].count,count);
  advance(180);
  assert.equal(effect.getStats().alive,0);
  assert.equal(effect.mesh.geometry.drawRange.count,0);
  effect.dispose();
});

test('Wind bends smoke along X or Z, zero wind ignores the selected direction',()=>{
  const run=(speed,angle)=>{
    const {effect,advance}=setup(speed,angle);
    advance(60);
    const p=effect.strips[0].points[0];
    effect.dispose();
    return p;
  };
  const calm=run(0,0);
  assert.deepEqual(run(0,90),calm);
  assert.ok(calm.y>.04);
  assert.ok(run(.15,0).x>calm.x+.05);
  assert.ok(run(.15,90).z>calm.z+.05);
});

test('Bounded geometry, frozen sync, deterministic reset and clean disposal',()=>{
  const {effect,scene,advance}=setup();
  advance(75);
  const g=effect.mesh.geometry;
  assert.equal(effect.getStats().alive,1);
  assert.ok(g.drawRange.count>0 && g.drawRange.count<=g.index.count);
  const frozen=g.attributes.position.array.slice();
  effect.sync();
  assert.deepEqual(g.attributes.position.array,frozen);
  effect.reset();
  assert.equal(effect.mesh.visible,false);
  const other=setup();
  other.advance(75);
  assert.deepEqual(other.effect.mesh.geometry.attributes.position.array,frozen);
  other.effect.dispose();
  effect.dispose();
  assert.equal(scene.children.length,0);
});

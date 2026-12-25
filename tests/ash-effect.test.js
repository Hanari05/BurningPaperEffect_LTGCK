import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { AshEffect } from '../src/effects/AshEffect.js';

function trial(t, speed=0) {
  const scene = new Scene();
  const snapshot = {seed:2026, surface:{length:.297,width:.21,cols:2,rows:1},
    cells:[{id:0,phase:'flaming',heat:1,fuel:.5,glowIntensity:1,fireIntensity:1},
      {id:1,phase:'smoldering',heat:.6,fuel:0,glowIntensity:.3,fireIntensity:0}],
    fineMask:{cols:64,rows:64,data:new Uint8Array(4096).fill(255)}};
  const ash = new AshEffect({scene,snapshot,groundY:-.001});
  const context = {snapshot, surface:{toWorld:(x,z)=>({x,y:.035,z})},
    wind:{sample:()=>({x:speed,z:0})},simTime:0};
  const advance = n => {
    for(let i=0;i<n;i++) {
      context.simTime+=1/60;
      ash.step(1/60,context);
    }
    ash.sync();
  };
  t.after(()=>{ash.dispose();assert.equal(scene.children.length,0)});
  return {ash,advance,snapshot,mask:snapshot.fineMask.data};
}

test('Ash only uses newly lost surface and stays after cooling until reset',t=>{
  const {ash,advance,snapshot,mask}=trial(t);
  advance(10);
  assert.equal(ash.flakes.length,0);
  mask.fill(0,0,500);
  advance(1);
  const count=ash.getStats().airborne;
  assert.ok(count>0);
  const area=()=>ash.flakes.reduce((sum,p)=>sum+p.size**2*p.aspect,0);
  const initial=area();
  advance(250);
  assert.ok(ash.getStats().settled>count);
  assert.ok(Math.abs(initial-area())<1e-10);
  assert.equal(ash.getStats().alive,0);
  assert.equal(ash.parts.reduce((n,m)=>n+m.count,0),ash.flakes.length);
  assert.ok(ash.flakes.every(p=>p.y===p.floor && p.heat===0));
  const strong={sample:()=>({x:.5,z:0})};
  ash.afterBurn(.1,strong,5);
  assert.ok(ash.airborne>0);
  assert.ok(ash.flakes.filter(p=>!p.landed).every(p=>p.size<=.0034));
  for(let i=0;i<60;i++) ash.afterBurn(.1,strong,5);
  assert.equal(ash.airborne,0);
  ash.reset(snapshot);
  advance(30);
  assert.ok(ash.parts.every(m=>m.count===0));
  assert.equal(ash.flakes.length,0);
});

test('A gust changes drift without moving settled ash',t=>{
  const calm=trial(t), gust=trial(t,.25);
  for(const run of [calm,gust]){run.mask.fill(0,0,450);run.advance(30)}
  assert.ok(gust.ash.flakes.every((p,i)=>p.x>calm.ash.flakes[i].x));
  gust.advance(220);
  const x=gust.ash.flakes.map(p=>p.x);
  gust.advance(60);
  assert.deepEqual(gust.ash.flakes.map(p=>p.x),x);
});

test('Last combustion state survives the loss of a cell and drives size and drift',()=>{
  function run(flaming){
    const c={id:0,fuel:1,phase:'heating',heat:0,glowIntensity:0,fireIntensity:0};
    const snapshot={seed:2026,cells:[c],surface:{length:.297,width:.21,cols:1,rows:1},
      fineMask:{cols:32,rows:32,data:new Uint8Array(1024).fill(255)}};
    const ash=new AshEffect({scene:new Scene(),snapshot,groundY:0});
    const ctx={snapshot,surface:{toWorld:()=>({x:0,y:.035,z:0})},wind:{sample:()=>({x:.2,z:0})}};
    Object.assign(c,flaming?{phase:'flaming',fuel:.985,heat:1,glowIntensity:1,fireIntensity:1}:
      {phase:'smoldering',fuel:.995,heat:.6,glowIntensity:.35});
    ash.step(1/60,ctx);
    Object.assign(c,{phase:'gone',heat:0,glowIntensity:0,fireIntensity:0,fuel:0});
    snapshot.fineMask.data.fill(0,0,80);
    ash.step(1/60,ctx);
    const result=ash.flakes.slice();
    ash.dispose();
    return result;
  }
  const hot=run(true),cool=run(false);
  assert.ok(hot.length>cool.length && cool.length>0);
  assert.ok(hot.every(p=>p.size<=.002));
  assert.ok(cool.every(p=>p.size>=.004));
  assert.ok(hot[0].follow>cool[0].follow && hot[0].fall<cool[0].fall);
});

test('Folded ash profiles have equal projected area, no inverted faces and raised creases',t=>{
  const {ash}=trial(t);
  const corners=[];
  for(const mesh of ash.parts){
    const {attributes:{position:p},index}=mesh.geometry;
    corners.push((p.count-1)/2);
    let area=0, height=0;
    for(let i=0;i<p.count;i++){
      assert.ok(p.getY(i)>=0);
      height=Math.max(height,p.getY(i));
    }
    for(let i=0;i<index.count;i+=3){
      const [a,b,c]=index.array.subarray(i,i+3);
      const cross=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))
        -(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
      assert.ok(cross>0);
      area+=cross/2;
    }
    assert.ok(Math.abs(area-.62)<1e-6 && height>.05);
  }
  assert.deepEqual(corners,[5,6,7,8,9]);
});

test('Rocking changes in flight, freezes on landing and is repeatable for the same seed',t=>{
  const runs=[trial(t),trial(t)];
  for(const run of runs){
    run.mask.fill(0,0,500);
    run.advance(5);
    const p=run.ash.flakes[0], initial=[p.pitch,p.roll,p.yaw];
    run.advance(9);
    assert.notDeepEqual([p.pitch,p.roll,p.yaw],initial);
    assert.ok(p.y>p.floor);
  }
  assert.deepEqual(runs[0].ash.flakes,runs[1].ash.flakes);
  const {ash,advance}=runs[0];
  advance(300);
  assert.ok(ash.flakes.every(p=>p.landed && p.roll===0 && p.pitch===0));
  const matrices=ash.parts.map(m=>m.instanceMatrix.array.slice());
  advance(60);
  assert.deepEqual(ash.parts.map(m=>m.instanceMatrix.array),matrices);
});

test('Three impact fragments separate and preserve the parent area',t=>{
  const {ash,advance,mask}=trial(t);
  mask.fill(0,0,500);
  advance(1);
  const parent=ash.flakes.find(p=>p.fracture);
  assert.ok(parent);
  const area=parent.size**2*parent.aspect, before=ash.flakes.length;
  ash.land(parent);
  const pieces=[parent,...ash.flakes.slice(before)];
  assert.equal(pieces.length,3);
  assert.ok(Math.abs(pieces.reduce((sum,p)=>sum+p.size**2*p.aspect,0)-area)<1e-12);
  assert.equal(new Set(pieces.map(p=>p.yaw)).size,3);
  assert.ok(pieces.every(p=>!p.fracture && p.vy>0));
});

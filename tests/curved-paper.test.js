import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {Scene,Raycaster,Vector3} from 'three';
import {CurvedPaper} from '../src/scene/CurvedPaper.js';
import {CombustionModel} from '../src/simulation/CombustionModel.js';
import {QUALITY_PRESETS} from '../src/config/qualityPresets.js';
import {WindField} from '../src/environment/WindField.js';
register('./helpers/glsl-loader.mjs',import.meta.url);
const {PaperMaterial}=await import('../src/effects/PaperMaterial.js');
const {createParticleEffects}=await import('../src/core/createParticleEffects.js');
test('curved paper and fine mask throughout the burn',()=>{
const m=new CombustionModel({seed:2026,parameters:{maskSubdivision:8}}),s=m.getSnapshot(),sheet=new CurvedPaper(s.surface),pm=new PaperMaterial(s),mesh=sheet.buildMesh(pm.material),scene=new Scene(),effects=createParticleEffects(scene,QUALITY_PRESETS.balanced,2026),wind=new WindField({seed:2026});
sheet.createSources(s);
const init=sheet.y.slice();m.ignite({u:.5,v:.5});
let sampled=0;
const sample=sheet.sampleEmission.bind(sheet);
sheet.sampleEmission=(id,r)=>{const p=sample(id,r);assert.ok(p?.present);assert.equal(sheet.cellIdAt(p.u,p.v),id);sampled++;return p};
for(let i=1;i<=1370;i++){
m.step(1/60);const ctx={simTime:s.simTime,snapshot:s,sources:sheet.createSources(s),wind,surface:sheet};
for(let e of Object.values(effects)){e.step(1/60,ctx);e.sync()}
if(i===480){
sheet.syncMesh();pm.sync(s);
const f=s.fineMask;assert.equal(f.cols,512);assert.equal(f.rows,384);
assert.ok(Math.max(...sheet.y.map((v,i)=>v-init[i]))>.008);
for(let k=0;k<f.data.length;k++){
const u=(k%f.cols+.5)/f.cols,v=(Math.floor(k/f.cols)+.5)/f.rows;
assert.equal(sheet.mask.sample(u,v).present,pm.fineTexture.image.data[k]>0);
}
for(const [u,v] of [[.124,.335],[.741,.888],[.865,.532]]){
const p=sheet.toWorld(u,v);
for(const sign of [-1,1]){
let hit=new Raycaster(new Vector3(p.x,p.y+sign,p.z),new Vector3(0,-sign,0)).intersectObject(mesh)[0];
assert.ok(Math.abs(hit.point.y-p.y)<1e-6&&Math.abs(hit.uv.x-u)<1e-6&&Math.abs(hit.uv.y-v)<1e-6);
}}}}
console.log('Valid particle births',sampled);assert.ok(sampled>1000);
for(let e of Object.values(effects)){assert.equal(e.getStats().alive,0);e.dispose()}
m.reset({seed:2026});sheet.createSources(m.getSnapshot());sheet.syncMesh();assert.deepEqual(sheet.y,init);assert.ok(s.fineMask.data.every(v=>v===255));
});
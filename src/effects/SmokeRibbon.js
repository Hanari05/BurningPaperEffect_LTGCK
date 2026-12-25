import * as THREE from 'three';
import { isFineMaskPresentAtUV } from '../shared/fineMask.js';

// A strip is a short history of parcels emitted by one material point.
// Age is in simulation seconds; neither rendering nor camera motion advances it.
const INTERVAL = 1 / 30;
const LIFE = 2.8;
const N = Math.ceil(LIFE / INTERVAL) + 2;
const smooth = x => { const t = Math.min(1, Math.max(0, x)); return t*t*(3-2*t); };

const vertexShader = `
  attribute vec3 along;
  attribute vec4 profile;
  varying vec3 strand;
  void main() {
    vec4 center = modelViewMatrix * vec4(position, 1.);
    vec3 direction = mat3(modelViewMatrix) * along;
    // Fade out intervals seen end-on instead of flipping the strip sideways.
    vec2 side = vec2(-direction.y, direction.x);
    float span = length(side);
    center.xy += side / max(span, 0.010) * profile.x * profile.y;
    strand = vec3(profile.x, profile.z * smoothstep(0.001, 0.012, span), profile.w);
    gl_Position = projectionMatrix * center;
  }`;

const fragmentShader = `
  varying vec3 strand;
  void main() {
    float x = strand.x;
    float phase = strand.z;
    float spine = x - 0.29 * sin(phase);
    float twin = x + 0.42 * sin(phase * 0.79 + 1.7);
    float density = 0.54 * exp(-4.6*x*x) + 0.54 * exp(-32.0*spine*spine)
                  + 0.32 * exp(-51.0*twin*twin);
    float opacity = density * strand.y * (1.0 - smoothstep(0.62,1.0,abs(x)));
    gl_FragColor = vec4(vec3(0.42,0.49,0.57), opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class SmokeRibbon {
  constructor({scene, capacity, seed}) {
    this.strips = Array.from({length:capacity}, () => ({
      points: Array.from({length:N}, () => ({}))
    }));
    const geometry = new THREE.BufferGeometry();
    for (const [key,size] of [['position',3],['along',3],['profile',4]]) {
      geometry.setAttribute(key,new THREE.BufferAttribute(new Float32Array(capacity*N*2*size),size)
        .setUsage(THREE.DynamicDrawUsage));
    }
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(capacity*(N-1)*6),1)
      .setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      vertexShader,fragmentShader,transparent:true,depthWrite:false,
      side:THREE.DoubleSide,forceSinglePass:true
    }));
    this.mesh.name = 'SmokeRibbon';
    this.mesh.frustumCulled = false;
    this.reset({seed});
    scene.add(this.mesh);
  }

  reset({seed=this.seed}={}) {
    this.seed = seed;
    this.serial = 0;
    this.cooldown = 0;
    for (const s of this.strips) { s.count=0; s.remaining=0; }
    this.mesh.geometry.setDrawRange(0,0);
    this.mesh.visible = false;
  }

  start({sources,snapshot}) {
    const free = this.strips.find(s => !s.count);
    if (!free) return;
    let best = 0, chosen;
    for (const src of sources) {
      const cell = snapshot.cells[src.cellId];
      if (src.smokeIntensity <= 0 || cell.coverage <= 0) continue;
      if (snapshot.fineMask && !isFineMaskPresentAtUV(snapshot.fineMask,cell.u,cell.v)) continue;
      // Spread roots along the front; use a separate deterministic sequence.
      const hash = Math.imul((src.cellId + this.serial*131) ^ this.seed, 0x9e3779b1) >>> 0;
      const score = src.smokeIntensity * cell.coverage * (0.45 + hash/4294967296)
        * (cell.phase === 'smoldering' ? 1.65 : 1);
      if (score <= best) continue;
      const near = this.strips.some(s => s.count && s.remaining > 0
        && (s.u-cell.u)**2 + (s.v-cell.v)**2 < .0064);
      if (!near) { best=score; chosen=src; }
    }
    if (!chosen) return;
    const cell = snapshot.cells[chosen.cellId];
    const phase = (++this.serial * 2.39996 + this.seed * .017) % (2*Math.PI);
    Object.assign(free,{id:chosen.cellId,u:cell.u,v:cell.v,phase,head:0,
      remaining:1.9+.55*Math.sin(phase),next:0,origin:chosen.position});
  }

  step(dt,ctx) {
    if (!(dt>0)) return;
    const {snapshot,wind,simTime,surface} = ctx;
    this.cooldown -= dt;
    if (this.cooldown <= 0) {
      this.start(ctx);
      this.cooldown = .18;
    }
    const follow = 1-Math.exp(-2*dt);
    for (const s of this.strips) {
      if (!s.count && s.remaining<=0) continue;
      const cell = snapshot.cells[s.id];
      if (cell.smokeIntensity<=0 || cell.coverage<=0 ||
          (snapshot.fineMask && !isFineMaskPresentAtUV(snapshot.fineMask,s.u,s.v))) s.remaining=0;
      if (s.remaining>0 && s.next<=1e-8 && s.count<N) {
        const pos = surface?.toWorld(s.u,s.v) ?? s.origin;
        const p = s.points[(s.head+s.count++)%N];
        Object.assign(p,{x:pos.x,y:pos.y+.001,z:pos.z,vx:0,vz:0,age:0,
          strength:Math.sqrt(cell.smokeIntensity),rise:cell.phase === 'smoldering' ? .036 : .046});
        s.next += INTERVAL;
      }
      s.remaining -= dt;
      s.next -= dt;
      for (let i=0;i<s.count;i++) {
        const p=s.points[(s.head+i)%N];
        const air=wind.sample(p,simTime);
        p.age += dt;
        // Rotating eddies grow away from the source. A travelling wave in
        // emission time bends adjacent parcels together without random kicks.
        const phase=s.phase+simTime*1.65-p.age*4.2;
        const swirl=.022*smooth(p.age/.85);
        const angle=phase+.48*Math.sin(p.y*68-simTime*1.4+s.phase);
        p.vx += (air.x - p.vx)*follow;
        p.vz += (air.z - p.vz)*follow;
        p.x += (p.vx+swirl*Math.cos(angle))*dt;
        p.z += (p.vz+swirl*Math.sin(angle))*dt;
        p.y += (p.rise+swirl*.19*Math.sin(phase+1.1))*dt;
      }
      while (s.count && s.points[s.head].age>=LIFE) {
        s.head=(s.head+1)%N;
        s.count--;
      }
    }
  }

  sync() {
    const geo=this.mesh.geometry;
    const {position,along,profile}=geo.attributes;
    let v=0, index=0;
    for (const s of this.strips) {
      if (s.count<3) continue;
      // A common width direction prevents adjacent quads from folding
      // over one another at a tight turn. Smooth the centreline in age space.
      const a=s.points[s.head], b=s.points[(s.head+s.count-1)%N];
      for (let i=0;i<s.count;i++) {
        const p=s.points[(s.head+i)%N];
        let x=0,y=0,z=0;
        for (let j=-4;j<=4;j++) {
          const sample=s.points[(s.head+Math.max(0,Math.min(i+j,s.count-1)))%N];
          const weight=(5-Math.abs(j))/25;
          x+=sample.x*weight; y+=sample.y*weight; z+=sample.z*weight;
        }
        const phase=s.phase+p.age*5;
        const width=(.0016+.0035*p.age)*(1+.18*Math.sin(phase));
        const fade=smooth(p.age/.29)*smooth((LIFE-p.age)/1.5)*smooth(i/6)*smooth((s.count-1-i)/4);
        const alpha=.24*p.strength*fade;
        if (i>0) {
          geo.index.array[index++]=v-2; geo.index.array[index++]=v-1; geo.index.array[index++]=v;
          geo.index.array[index++]=v; geo.index.array[index++]=v-1; geo.index.array[index++]=v+1;
        }
        for (let side=-1;side<=1;side+=2,v++) {
          position.setXYZ(v,x,y,z);
          along.setXYZ(v,b.x-a.x,b.y-a.y,b.z-a.z);
          profile.setXYZW(v,side,width,alpha,phase);
        }
      }
    }
    geo.setDrawRange(0,index);
    this.mesh.visible = index>0;
    if (index) position.needsUpdate=along.needsUpdate=profile.needsUpdate=geo.index.needsUpdate=true;
  }

  getStats() {
    return {alive:this.strips.filter(s=>s.count>0).length,capacity:this.strips.length};
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

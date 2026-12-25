import * as THREE from 'three';
import {PaperSurface} from './PaperSurface.js';
import {PaperMask} from './PaperMask.js';

const clamp = t => Math.max(0, Math.min(1, t));

// Low-pass on the thermal grid. Clamp the sheet boundary instead of wrapping.
function soften(field, tmp, w, stride, passes) {
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < field.length; i++) {
      const x = i % stride;
      tmp[i] = .25 * (field[x ? i-1 : i] + 2*field[i] + field[x<w ? i+1 : i]);
    }
    for (let i = 0; i < field.length; i++) {
      field[i] = .25 * ((tmp[i-stride] ?? tmp[i]) + 2*tmp[i] + (tmp[i+stride] ?? tmp[i]));
    }
  }
}

// The sheet has twice the vertex density of the simulation on each axis.
// Even vertices coincide with coarse corners; odd vertices bisect their spans.
function refine(field, i, dx, dz) {
  return .25 * (field[i] + field[i+dx] + field[i+dz] + field[i+dx+dz]);
}

export class CurvedPaper extends PaperSurface {
  constructor(config) {
    super(config);
    const {cols, rows, length, width, height} = config;
    const w = this.w = 2*cols, h = this.h = 2*rows;
    const n = (w+1)*(h+1), coarse = (cols+1)*(rows+1);
    this.damage = new Float32Array(coarse);
    this.loss = new Float32Array(coarse);
    this.scratch = new Float32Array(coarse);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.z = new Float32Array(n);
    this.rest = new Float32Array(n);
    this.curl = new Float32Array(n);
    this.fold = new Float32Array(n);
    for (let j=0,i=0; j<=h; j++) for (let k=0; k<=w; k++,i++) {
      const u=k/w, v=j/h, x=2*u-1, z=2*v-1;
      this.x[i] = x*length*.5;
      this.z[i] = z*width*.5;
      this.y[i] = this.rest[i] = height + .006*x*x + .003*z*z + .003*x*z
        + .0018*Math.sin(7*u+3*v) + .001*Math.cos(9*v-2*u);
      // Stable in material coordinates: fibre ridges never swim when paused.
      const grain = Math.sin(22*u+8*v) + .8*Math.cos(25*v-11*u);
      const freeEdge = Math.pow(Math.max(Math.abs(x), Math.abs(z)), 8);
      this.curl[i] = .012 + .006*grain + .004*Math.sin(44*u-38*v) + .009*freeEdge;
      this.fold[i] = .0017*Math.sin(78*u+19*v+3*grain)
        + .0012*Math.sin(51*v-33*u+2*Math.sin(23*u)) + .00045*Math.cos(141*u-61*v);
    }
  }

  update(snapshot) {
    if (!this.mask) this.mask = new PaperMask(snapshot);
    else this.mask.sync(snapshot);
    const {cols, rows, length, width} = this.config;
    const {w,h,damage,loss,scratch} = this, stride = cols+1;
    damage.fill(0);
    loss.fill(0);
    for (let j=0,id=0; j<rows; j++) for (let k=0; k<cols; k++,id++) {
      const cell = snapshot.cells[id], i = j*stride+k;
      const d = .25*clamp(.78*(1-cell.fuel) + .22*cell.heat);
      const l = .25*(1-cell.coverage);
      damage[i]+=d; damage[i+1]+=d; damage[i+stride]+=d; damage[i+stride+1]+=d;
      loss[i]+=l; loss[i+1]+=l; loss[i+stride]+=l; loss[i+stride+1]+=l;
    }
    for (let j=0,i=0; j<=rows; j++) for (let k=0; k<=cols; k++,i++) {
      const scale = (j===0||j===rows ? 2 : 1)*(k===0||k===cols ? 2 : 1);
      damage[i] *= scale;
      loss[i] *= scale;
    }
    soften(damage, scratch, cols, stride, 5);
    soften(loss, scratch, cols, stride, 3);

    // One update per simulation step, independent of render FPS.
    const response = snapshot.revision === 0 ? 1 : .16;
    for (let j=0,i=0; j<=h; j++) for (let k=0; k<=w; k++,i++) {
      const a = (j>>1)*stride + (k>>1), dx = k&1, dz = (j&1)*stride;
      const hot = refine(damage,a,dx,dz), lost = refine(loss,a,dx,dz);
      const rim = 4*lost*(1-lost);
      const shrink = .032*hot + .014*lost;
      const tx = (k/w-.5)*length*(1-shrink);
      const tz = (j/h-.5)*width*(1-.78*shrink);
      // Wrinkles start in the heated band. The exposed lip then rolls up
      // as support disappears; cooler char retains its permanent set.
      const buckle = hot*(2-hot);
      const ty = this.rest[i] + .005*hot + this.fold[i]*buckle
        + this.curl[i]*(hot*.35 + lost*lost*.82 + rim*.46);
      this.x[i] += response*(tx-this.x[i]);
      this.y[i] += response*(ty-this.y[i]);
      this.z[i] += response*(tz-this.z[i]);
    }
  }

  // Barycentric interpolation on the same diagonal as the rendered mesh.
  at(u,v) {
    const {w,h,x,y,z} = this;
    const col = Math.min(w-1,Math.floor(u*w)), row = Math.min(h-1,Math.floor(v*h));
    const p=u*w-col, q=v*h-row, i=row*(w+1)+col;
    const a = p>=q ? i : i+w+1, b = p>=q ? i+1 : i;
    const xu=x[a+1]-x[a], yu=y[a+1]-y[a], zu=z[a+1]-z[a];
    const xv=x[b+w+1]-x[b], yv=y[b+w+1]-y[b], zv=z[b+w+1]-z[b];
    const nx=yv*zu-zv*yu, ny=zv*xu-xv*zu, nz=xv*yu-yv*xu;
    const n=Math.sqrt(nx*nx+ny*ny+nz*nz);
    return {
      position:{x:x[i]+p*xu+q*xv, y:y[i]+p*yu+q*yv, z:z[i]+p*zu+q*zv},
      normal:{x:nx/n,y:ny/n,z:nz/n}
    };
  }
  toWorld(u,v){this.cellIdAt(u,v);return this.at(u,v).position}
  worldToUV({x,y,z}) {
    if (![x,y,z].every(Number.isFinite)) return null;
    const {length,width}=this.config;
    let u=clamp(x/length+.5), v=clamp(z/width+.5);
    for (let i=0;i<24;i++) {
      const p=this.at(u,v).position;
      if (Math.abs(x-p.x)+Math.abs(z-p.z)<1e-9) return Math.abs(p.y-y)<1e-5 ? {u,v} : null;
      u=clamp(u+(x-p.x)/length);
      v=clamp(v+(z-p.z)/width);
    }
    return null;
  }
  sampleAtUV(u,v){return {...this.at(u,v),u,v,present:this.mask.sample(u,v).present}}
  sampleEmission(id,random){
    const {cols,rows}=this.config,x=id%cols,y=Math.floor(id/cols);
    const u=(x+random())/cols,v=(y+random())/rows;
    if(this.mask.sample(u,v).present)return this.sampleAtUV(u,v);
    const f=this.mask.snapshot.fineMask;
    if(!f)return null;
    const s=f.subdivision,start=Math.floor(random()*s*s);
    for(let n=0;n<s*s;n++){
      const k=(start+n)%(s*s),px=x*s+k%s,py=y*s+Math.floor(k/s);
      if(f.data[py*f.cols+px])return this.sampleAtUV((px+.5)/f.cols,(py+.5)/f.rows);
    }
    return null;
  }
  createSources(s){
    this.update(s);
    const sources=super.createSources(s);
    for(const source of sources){
      const c=s.cells[source.cellId];
      source.normal=this.at(c.u,c.v).normal;
    }
    return sources;
  }
  buildMesh(material){
    const {w,h}=this;
    const geo=new THREE.BufferGeometry(), pos=new Float32Array(this.y.length*3),uv=[],indices=[];
    for(let j=0,i=0;j<=h;j++)for(let k=0;k<=w;k++,i++){
      const u=k/w,v=j/h;
      uv.push(u,v);
      if(k<w&&j<h)indices.push(i,i+w+2,i+1,i,i+w+1,i+w+2);
    }
    geo.setIndex(indices);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
    // Central tangents on the regular UV grid give smooth lighting without
    // traversing every indexed triangle. Raycasting still uses the exact mesh.
    const normals = new Float32Array(pos.length);
    geo.setAttribute('normal',new THREE.BufferAttribute(normals,3).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,this.config.height,0));
    const {x,y,z}=this, stride=w+1;
    this.syncMesh=()=>{
      let radiusSq=0;
      for(let j=0,i=0;j<=h;j++) for(let k=0;k<=w;k++,i++){
        const p=3*i;
        pos[p]=x[i]; pos[p+1]=y[i]; pos[p+2]=z[i];
        const left=k?i-1:i, right=k<w?i+1:i;
        const down=j?i-stride:i, up=j<h?i+stride:i;
        const xu=x[right]-x[left], yu=y[right]-y[left], zu=z[right]-z[left];
        const xv=x[up]-x[down], yv=y[up]-y[down], zv=z[up]-z[down];
        const nx=yv*zu-zv*yu, ny=zv*xu-xv*zu, nz=xv*yu-yv*xu;
        const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
        normals[p]=nx*inv; normals[p+1]=ny*inv; normals[p+2]=nz*inv;
        const dy=y[i]-this.config.height;
        radiusSq=Math.max(radiusSq,x[i]*x[i]+dy*dy+z[i]*z[i]);
      }
      geo.boundingSphere.radius=Math.sqrt(radiusSq)+1e-6;
      geo.attributes.position.needsUpdate=true;
      geo.attributes.normal.needsUpdate=true;
    };
    this.syncMesh();
    return new THREE.Mesh(geo,material);
  }
}

import * as THREE from 'three';
import {PaperSurface} from './PaperSurface.js';
import {PaperMask} from './PaperMask.js';

// One height per grid vertex. Smooth the damage field independently of the hole mask.
export class CurvedPaper extends PaperSurface {
  constructor(config) {
    super(config);
    const {cols:w,rows:h}=config, n=(w+1)*(h+1);
    this.y=new Float32Array(n);
    this.rest=new Float32Array(n);
    this.curl=new Float32Array(n);
    this.damage=new Float32Array(n);
    this.scratch=new Float32Array(n);
    for(let j=0,i=0;j<=h;j++)for(let k=0;k<=w;k++,i++){
      const u=k/w,v=j/h,x=2*u-1,z=2*v-1;
      this.y[i]=this.rest[i]=config.height+.006*x*x+.003*z*z+.003*x*z
        +.0018*Math.sin(7*u+3*v)+.001*Math.cos(9*v-2*u);
      this.curl[i]=.013+.0045*Math.sin(22*u+8*v)+.0035*Math.cos(25*v-11*u)+.002*Math.sin(44*u-38*v);
    }
  }
  update(snapshot){
    if(!this.mask)this.mask=new PaperMask(snapshot);
    else this.mask.sync(snapshot);
    const {cols:w,rows:h}=this.config, stride=w+1, a=this.damage,b=this.scratch;
    a.fill(0);
    for(let z=0,id=0;z<h;z++)for(let x=0;x<w;x++,id++){
      const c=snapshot.cells[id], i=z*stride+x;
      const d=(.68*(1-c.fuel)+.32*(1-c.coverage)+.12*c.heat)*.25;
      a[i]+=d;a[i+1]+=d;a[i+stride]+=d;a[i+stride+1]+=d;
    }
    for(let j=0;j<=h;j++)for(let k=0;k<=w;k++){
      if(!j||j===h)a[j*stride+k]*=2;
      if(!k||k===w)a[j*stride+k]*=2;
    }
    for(let pass=0;pass<4;pass++){
      for(let i=0;i<a.length;i++){
        const x=i%stride;
        b[i]=.25*(a[x?i-1:i]+2*a[i]+a[x<w?i+1:i]);
      }
      for(let i=0;i<a.length;i++)a[i]=.25*((b[i-stride]??b[i])+2*b[i]+(b[i+stride]??b[i]));
    }
    for(let i=0;i<a.length;i++){
      const target=this.rest[i]+this.curl[i]*a[i];
      this.y[i]=snapshot.revision===0?target:this.y[i]+.14*(target-this.y[i]);
    }
  }
  // The diagonal matches the triangles in buildMesh.
  at(u,v){
    const {cols:w,rows:h,length,width}=this.config;
    const x=Math.min(w-1,Math.floor(w*u)),z=Math.min(h-1,Math.floor(h*v));
    const i=z*(w+1)+x, a=this.y[i], b=this.y[i+1], c=this.y[i+w+1], d=this.y[i+w+2];
    const p=w*u-x,q=h*v-z, dx=p>=q?b-a:d-c,dz=p>=q?d-b:c-a;
    const nx=-dx*w/length,nz=-dz*h/width,n=Math.hypot(nx,1,nz);
    return {position:{x:(u-.5)*length,y:a+p*dx+q*dz,z:(v-.5)*width},normal:{x:nx/n,y:1/n,z:nz/n}};
  }
  toWorld(u,v){this.cellIdAt(u,v);return this.at(u,v).position}
  worldToUV({x,y,z}){
    const {length,width}=this.config,u=x/length+.5,v=z/width+.5;
    return u>=0&&v>=0&&u<=1&&v<=1&&Math.abs(this.at(u,v).position.y-y)<1e-5?{u,v}:null;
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
    const {cols:w,rows:h,length,width}=this.config;
    const geo=new THREE.BufferGeometry(), pos=new Float32Array(this.y.length*3),uv=[],indices=[];
    for(let j=0,i=0;j<=h;j++)for(let k=0;k<=w;k++,i++){
      const u=k/w,v=j/h;
      uv.push(u,v);
      pos[3*i]=(u-.5)*length;pos[3*i+2]=(v-.5)*width;
      if(k<w&&j<h)indices.push(i,i+w+2,i+1,i,i+w+1,i+w+2);
    }
    geo.setIndex(indices);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
    this.syncMesh=()=>{
      for(let i=0;i<this.y.length;i++)pos[i*3+1]=this.y[i];
      geo.attributes.position.needsUpdate=true;
      geo.computeVertexNormals();geo.computeBoundingSphere();
    };
    this.syncMesh();
    return new THREE.Mesh(geo,material);
  }
}

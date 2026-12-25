import * as THREE from 'three';

import { createAshMeshes } from './AshGeometry.js';

const unit=x=>Math.min(1,Math.max(0,x));

export class AshEffect {
  constructor({scene,snapshot,groundY,capacity=1800}) {
    this.capacity = capacity;
    this.groundY = groundY;
    this.parts = createAshMeshes(capacity);
    scene.add(...this.parts);
    this.temp = new THREE.Object3D();
    this.color = new THREE.Color();
    this.reset(snapshot);
  }

  reset(snapshot) {
    this.seed = (snapshot.seed ^ 0x617368) >>> 0;
    this.flakes = [];
    this.history=snapshot.cells?.map(c=>({fuel:c.fuel,rate:0,heat:c.heat,glow:c.glowIntensity,flame:c.fireIntensity,phase:c.phase})) ?? [];
    this.piles=new Map();
    this.acc=this.tail=0;
    this.previous = snapshot.fineMask?.data.slice();
    this.credit = this.airborne = this.cooling = 0;
    for (const mesh of this.parts) mesh.count = 0;
  }

  random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0;
    return this.seed/4294967296;
  }

  // Cell snapshots are mutable. Preserve their last measurements before phase 'gone'.
  remember(snapshot,dt) {
    if(!snapshot.cells) return;
    for(const c of snapshot.cells) {
      const h=this.history[c.id];
      if(c.phase==='gone') continue;
      h.rate=Math.max(h.rate, (h.fuel-c.fuel)/dt);
      h.fuel=c.fuel;
      h.heat=c.heat;
      h.glow=c.glowIntensity;
      h.flame=c.fireIntensity;
      h.phase=c.phase;
    }
  }

  // Approximate remaining support using a ring about one cell wide.
  support(mask,x,y,s) {
    const dx=Math.max(1,Math.round(mask.cols/s.cols));
    const dy=Math.max(1,Math.round(mask.rows/s.rows));
    let n=0;
    for(let j=y-dy;j<=y+dy;j+=dy) for(let i=x-dx;i<=x+dx;i+=dx) {
      if(i===x && j===y) continue;
      if(i>=0 && i<mask.cols && j>=0 && j<mask.rows && mask.data[j*mask.cols+i]) n++;
    }
    return n/8;
  }

  emit({snapshot,surface}) {
    const mask=snapshot.fineMask;
    if(!mask || !this.previous || this.flakes.length>=this.capacity) return;
    const {cols,rows,data}=mask, s=snapshot.surface;
    const weight=s.length*s.width*15800/data.length;
    // Compare four mask samples at once. Preserve byte order for changed
    // groups and support small, unaligned fixture masks.
    const words = data.byteOffset % 4 === 0 ? Math.floor(data.length/4) : 0;
    const now = new Uint32Array(data.buffer,words ? data.byteOffset : 0,words);
    const prev = new Uint32Array(this.previous.buffer,this.previous.byteOffset,words);
    for (let i=0; i<data.length; i++) {
      if (!(i&3) && (i>>>2)<words && now[i>>>2]===prev[i>>>2]) { i+=3; continue; }
      if(data[i] || !this.previous[i]) continue;
      this.previous[i]=0;
      const x=i%cols,y=Math.floor(i/cols),u=(x+.5)/cols,v=(y+.5)/rows;
      const id=Math.floor(v*s.rows)*s.cols+Math.floor(u*s.cols);
      const h=this.history[id] ?? {rate:.71,heat:.85,glow:.5,flame:0};
      // Calibrated for TV1's normalized fields, not SI temperature.
      const rate=unit((h.rate-.61)/.22);
      this.credit+=weight*(.78+.45*rate);
      if(this.credit<1) continue;
      this.credit--;
      const support=this.support(mask,x,y,s);
      const intensity=unit(.43*rate+.31*h.glow+.19*h.heat+.07*h.flame);
      const r=()=>this.random();
      const piece=support<=.25 && h.flame<.15 && r()<.42*(1-.6*rate);
      let mm;
      if(piece) mm=8+7*unit(.55*(1-intensity)+.45*r());
      else if(h.phase==='flaming' || intensity>.805) mm=.5+1.5*unit(2*(1-intensity)+.6*r());
      else if(intensity<.61 || h.phase==='cooling') mm=4+4*unit(.6*(1-intensity)+.55*r());
      else mm=2+3*unit(1.6*(.81-intensity)+.65*r());
      const pos=surface.toWorld(u,v);
      const heat=unit((.46*h.heat+.54*h.glow)*(.5+.5*r()));
      const p={
        ...pos,y:pos.y-.0005, age:0, landed:false,dirty:true,
        vx:(r()-.5)*.025,vz:(r()-.5)*.025,vy:.026*heat-.012,
        phase:r()*Math.PI*2,yaw:r()*6.28,aspect:.4+.55*r(),
        tint:.045+.49*r()**1.6,heat,fade:1.4+1.55*heat,
        floor:this.groundY+.00018, fracture:piece && r()<.8,
        threshold:.31+.11*r(), lifted:false, intensity
      };
      this.dynamics(p,mm*.001);
      this.flakes.push(p);
      if(this.flakes.length>=this.capacity) break;
    }
  }

  dynamics(p,size) {
    const light=unit((.008-size)/.0075);
    p.size=size;
    p.drag=2.3+light*3.8;
    p.fall=.094-.063*light;
    p.follow=.13+.46*light;
    p.flutter=.012+.025*light;
    p.spin=(this.random()-.5)*(5+light*11);
    p.frequency=5.2+4.2*light+1.3*Math.sin(p.phase);
    p.fold=.58+.66*(.5+.5*Math.cos(p.phase*3));
    p.pitch=0;
    p.roll=0;
  }

  // Limit each flake to one gust lift to allow a steady wind to settle.
  lift(p,w) {
    if(p.lifted || p.size>.0034 || w.x*w.x+w.z*w.z<p.threshold*p.threshold) return false;
    this.piles.set(p.bin,Math.max(0,this.piles.get(p.bin)-p.layer));
    p.landed=false;
    p.lifted=true;
    p.age=0;
    p.floor=this.groundY+.00018;
    p.vy=.095+.06*this.random();
    p.y+=.00025;
    return true;
  }

  land(p) {
    p.pitch=p.roll=0;
    if(p.fracture && this.flakes.length+2<=this.capacity) {
      p.fracture=false;
      // Three shards share the parent area and rebound briefly.
      const size=p.size/Math.sqrt(3);
      for(let j=0;j<3;j++) {
        const q=j===2?p:{...p};
        const angle=p.phase+2*Math.PI*j/3;
        q.phase=angle;
        q.yaw=angle+.35*Math.sin(p.yaw);
        this.dynamics(q,size);
        q.vx=.032*Math.cos(angle);
        q.vz=.032*Math.sin(angle);
        q.vy=.031+.015*this.random();
        q.y=p.floor+.00035;
        q.age=0;
        q.dirty=true;
        if(q!==p) this.flakes.push(q);
      }
      return;
    }
    p.bin=Math.floor(p.x/.007)+','+Math.floor(p.z/.007);
    const depth=this.piles.get(p.bin) || 0;
    p.layer=.00009+.04*p.size;
    this.piles.set(p.bin,depth+p.layer);
    p.y=p.floor=this.groundY+.00018+Math.min(.0024,depth);
    p.vx=p.vy=p.vz=0;
    p.landed=true;
  }
  step(dt,context) {
    if(dt<=0)return;
    this.remember(context.snapshot,dt);
    this.emit(context);
    this.move(dt,context.wind,context.simTime);
  }

  // Continue wind interaction after combustion ends, keeping the burn clock frozen.
  afterBurn(dt,wind,time) {

    if (!this.airborne && wind.maxSpeed < .31) return;
    this.acc+=dt;
    while(this.acc>=1/60) {
      this.acc-=1/60;
      this.tail+=1/60;
      this.move(1/60,wind,time+this.tail);
    }
  }

  move(dt,wind,time) {
    this.airborne=this.cooling=0;
    for(const p of this.flakes) {
      if(p.landed && !p.lifted && p.size<=.0034) this.lift(p,wind.sample(p,time));
      if(p.landed && !p.heat) continue;
      p.dirty=true;
      p.age+=dt;
      p.heat=Math.max(0,p.heat-dt/p.fade);
      if(!p.landed) {
        const w=wind.sample(p,time);
        const k=1-Math.exp(-p.drag*dt);
        // A lighter flake rocks faster. Couple its drift and descent to
        // the same rocking cycle so it slows on the broadside of each turn.
        const phase=p.age*p.frequency+p.phase;
        const sway=Math.sin(phase+.39*Math.sin(.57*phase+p.phase));
        const bank=Math.cos(.77*phase+p.phase);
        const gust=unit(Math.hypot(w.x,w.z)*2);
        const lateral=p.flutter*(1+.38*gust);
        p.vx+=(w.x*p.follow+lateral*sway-p.vx)*k;
        p.vz+=(w.z*p.follow+lateral*.84*bank-p.vz)*k;
        const descent=p.fall*(.86+.28*sway*sway);
        p.vy+=(-descent+.027*p.heat*p.intensity-p.vy)*k;
        const clearance=unit((p.y-p.floor)/(.003+p.size));
        const free=clearance*clearance*(3-2*clearance);
        p.yaw+=dt*free*(p.spin*(.65+.25*bank)+1.4*sway);
        p.pitch=free*(.84*sway+.24*Math.sin(phase*.43));
        p.roll=free*(.74*bank+.32*gust*Math.sin(phase*1.6));
        p.x+=p.vx*dt;
        p.z+=p.vz*dt;
        p.y+=p.vy*dt;
        if(p.y<=p.floor) this.land(p);
      }
      if(!p.landed)this.airborne++;
      else if(p.heat>0)this.cooling++;
    }
  }

  sync() {
    const o=this.temp, n=this.parts.length;
    for(let i=0;i<this.flakes.length;i++){
      const p=this.flakes[i];
      if(!p.dirty)continue;
      const mesh=this.parts[i%n], slot=Math.floor(i/n);
      o.position.set(p.x,p.y,p.z);
      o.rotation.set(p.pitch,p.yaw,p.roll,'YXZ');
      o.scale.set(p.size,p.size*p.fold*(p.landed ? .60 : 1),p.size*p.aspect);
      o.updateMatrix();
      mesh.setMatrixAt(slot,o.matrix);
      // Shade folded carbon by orientation; the residual glow fades
      // independently, including after touchdown.
      const light=.70+.30*Math.abs(Math.cos(p.pitch)*Math.cos(p.roll));
      const t=p.tint*light,h=p.heat;
      this.color.setRGB(t+(1.3-t)*h,t*.96*(1-h)+.22*h*h,t*.89*(1-h)+.018*h);
      mesh.setColorAt(slot,this.color);
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
      mesh.count=Math.max(mesh.count,slot+1);
      p.dirty=false;
    }
  }

  getStats() {
    return {airborne:this.airborne, settled:this.flakes.length-this.airborne,
      cooling:this.cooling, alive:this.airborne+this.cooling, capacity:this.capacity};
  }

  dispose() {
    for(const mesh of this.parts){
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.parts=[];
    this.flakes=[];
  }
}

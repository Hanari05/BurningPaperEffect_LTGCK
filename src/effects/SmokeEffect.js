import * as THREE from 'three';
import { DEFAULT_RUNTIME } from '../config/defaults.js';
import { ParticlePool } from '../particles/ParticlePool.js';
import { ParticleEmitter, validateParticleSeed } from '../particles/ParticleEmitter.js';

export const DEFAULT_SMOKE_PARAMETERS = Object.freeze({
  maxRatePerM2: 2500, lifetimeMin: 3.2, lifetimeMax: 4.8,
  riseSpeed: 0.025, windResponse: 2, initialSize: 0.01,
  growthRate: 0.006, opacity: 0.1, normalOffset: 0.001,
  stretchTime: 0.5, maxStretch: 3, turbulenceStrength: 0.004,
});

// Chuỗi GLSL giữ module import được bằng Node để kiểm thử không cần loader.
const vertexShader = `
  attribute vec3 particlePosition;
  attribute vec3 particleVelocity;
  attribute float particleSize;
  attribute float particleAlpha;
  uniform float stretchTime;
  uniform float maxStretch;
  attribute float particleSmolder;
  varying vec2 smokeUV;
  varying float opacity;
  varying float shapePhase;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(particlePosition, 1.0);
    vec2 velocity = (modelViewMatrix * vec4(particleVelocity, 0.0)).xy;
    float speed = length(velocity);
    vec2 direction = speed > 0.00001 ? velocity / speed : vec2(1.0, 0.0);
    vec2 perpendicular = vec2(-direction.y, direction.x);
    float extension = min(speed * stretchTime, particleSize * (maxStretch - 1.0));
    // Hạt thành vệt mềm theo hướng bay; không nối hình học giữa các hạt.
    viewPosition.xy += direction * (position.x * (particleSize + extension) - extension * 0.5)
      + perpendicular * position.y * particleSize;
    gl_Position = projectionMatrix * viewPosition;
    smokeUV = uv;
    // Rendering only: retain the original alpha envelope and lifetime.
    opacity = particleAlpha * (1.12 + 0.38 * particleSmolder);
    shapePhase = particlePosition.x * 31.0 + particlePosition.z * 27.0;
  }
`;
const fragmentShader = `
  varying vec2 smokeUV;
  varying float opacity;
  varying float shapePhase;
  void main() {
    vec2 point = (smokeUV - vec2(0.5)) * 2.0;
    float bend = 0.12 * sin(point.x * 2.8 + shapePhase) * (1.0 - point.x * point.x);
    float radius = length(vec2(point.x, point.y - bend));
    if (radius >= 1.0) discard;
    float wisps = 0.78 + 0.22 * sin(point.x * 8.0 + shapePhase) * sin((point.y - bend) * 5.0);
    float density = exp(-2.2 * radius * radius) * (1.0 - smoothstep(0.55, 1.0, radius));
    gl_FragColor = vec4(vec3(0.31,0.33,0.36), opacity * density * wisps);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function smoothstep(min, max, value) {
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return t * t * (3 - 2 * t);
}

/** TV3: khói thử theo nguồn dữ liệu; không có vòng lặp hoặc mô hình cháy riêng. */
export class SmokeEffect {
  constructor({ scene, capacity = 512, seed = DEFAULT_RUNTIME.seed, parameters = {} } = {}) {
    if (!scene?.isScene) throw new TypeError('SmokeEffect cần THREE.Scene');
    validateParticleSeed(seed);
    const settings = { ...DEFAULT_SMOKE_PARAMETERS, ...parameters };
    if (!Object.values(settings).every(value => Number.isFinite(value) && value >= 0)
      || settings.lifetimeMin <= 0 || settings.lifetimeMax < settings.lifetimeMin
      || settings.initialSize <= 0 || settings.opacity <= 0 || settings.opacity > 1
      || settings.maxStretch < 1) {
      throw new RangeError('Tham số khói không hợp lệ');
    }
    this.parameters = Object.freeze(settings);
    this.pool = new ParticlePool(capacity);
    this._riseScale = new Float32Array(capacity);
    this._opacityScale = new Float32Array(capacity);
    this._smoldering = new Uint8Array(capacity);
    this.emitter = new ParticleEmitter({ field: 'smokeIntensity', salt: 0x736d6f6b, seed });
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
    ], 3));
    this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, itemSize] of [['particlePosition', 3], ['particleVelocity', 3],
      ['particleSize', 1], ['particleAlpha', 1], ['particleSmolder', 1]]) {
      this.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(capacity * itemSize), itemSize)
        .setUsage(THREE.DynamicDrawUsage));
    }
    this.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader,
      uniforms: { stretchTime: { value: settings.stretchTime }, maxStretch: { value: settings.maxStretch } },
      transparent: true, depthTest: true, depthWrite: false });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'SmokeEffect';
    this.mesh.frustumCulled = false;
    this._disposed = false;
    this.reset({ seed });
    scene.add(this.mesh);
  }

  step(dt, { simTime, snapshot, sources, wind, surface }) {
    if (this._disposed) return;
    if (!Number.isFinite(dt) || dt < 0 || !Number.isFinite(simTime)
      || !Number.isFinite(snapshot?.simTime) || Math.abs(simTime - snapshot.simTime) > 1e-6) {
      throw new RangeError('dt phải >= 0 và simTime phải khớp snapshot');
    }
    if (dt === 0) return;
    const p = this.parameters;
    const a = this.pool.arrays;
    this.emitter.emit(dt, { snapshot, sources, surface, available: this.pool.capacity - this.pool.aliveCount,
      maxRatePerM2: p.maxRatePerM2, normalOffset: p.normalOffset }, (position, random, cell) => {
      const id = this.pool.acquire();
      a.x[id] = position.x; a.y[id] = position.y; a.z[id] = position.z;
      this._riseScale[id] = 0.9 + 0.2 * random();
      this._opacityScale[id] = 0.8 + 0.2 * random();
      this._smoldering[id] = cell.phase === 'smoldering' ? 1 : 0;
      a.vy[id] = p.riseSpeed * this._riseScale[id] * (this._smoldering[id] ? 0.8 : 1);
      a.lifetime[id] = p.lifetimeMin + random() * (p.lifetimeMax - p.lifetimeMin);
      a.size[id] = p.initialSize * (0.72 + 0.28 * random());
      a.alpha[id] = 0; // Fade-in bắt đầu trong step; alpha=0 lúc sinh không có nghĩa hạt đã hết đời.
    });
    const follow = 1 - Math.exp(-p.windResponse * dt);
    this.pool.forEachAlive(id => {
      a.age[id] += dt;
      if (a.age[id] >= a.lifetime[id]) { this.pool.release(id); return; }
      const velocity = wind.sample({ x: a.x[id], y: a.y[id], z: a.z[id] }, simTime);
      // Trường xoáy trơn dùng chung cho hạt lân cận, không random kick mỗi frame.
      // Mạnh dần khi rời gốc để nguồn giữ liền, nhưng không đổi rate phát hạt.
      const eddyStrength = p.turbulenceStrength * (this._smoldering[id] ? 0.5 : 1)
        * smoothstep(0, 1.8, a.age[id]);
      const phaseX = a.x[id] * (2 * Math.PI / 0.15) + simTime * 0.7 + this._flowPhase;
      const phaseZ = a.z[id] * (2 * Math.PI / 0.15) - simTime * 0.5 - this._flowPhase;
      const eddyX = eddyStrength * Math.sin(phaseX) * Math.cos(phaseZ);
      const eddyZ = -eddyStrength * Math.cos(phaseX) * Math.sin(phaseZ);
      a.vx[id] += (velocity.x + eddyX - a.vx[id]) * follow;
      a.vz[id] += (velocity.z + eddyZ - a.vz[id]) * follow;
      a.vy[id] = p.riseSpeed * this._riseScale[id] * (this._smoldering[id] ? 0.8 : 1)
        + velocity.y * follow;
      a.x[id] += a.vx[id] * dt;
      a.y[id] += a.vy[id] * dt;
      a.z[id] += a.vz[id] * dt;
      a.size[id] += p.growthRate * dt;
      const life = a.age[id] / a.lifetime[id];
      a.alpha[id] = p.opacity * this._opacityScale[id]
        * smoothstep(0, 0.01, life) * (1 - smoothstep(0.55, 1, life));
    });
  }

  sync(alpha = 0) {
    if (this._disposed) return;
    if (!Number.isFinite(alpha) || alpha < 0 || alpha >= 1) throw new RangeError('alpha phải thuộc [0, 1)');
    // Bản tối thiểu chưa nội suy; chỉ chuyển trạng thái cuối bước sang GPU.
    const attributes = this.geometry.attributes;
    const a = this.pool.arrays;
    let index = 0;
    this.pool.forEachAlive(id => {
      attributes.particlePosition.setXYZ(index, a.x[id], a.y[id], a.z[id]);
      attributes.particleVelocity.setXYZ(index, a.vx[id], a.vy[id], a.vz[id]);
      attributes.particleSize.setX(index, a.size[id]);
      attributes.particleAlpha.setX(index, a.alpha[id]);
      attributes.particleSmolder.setX(index, this._smoldering[id]);
      index += 1;
    });
    this.geometry.instanceCount = index;
    for (const attribute of Object.values(attributes)) {
      if (attribute.isInstancedBufferAttribute) attribute.needsUpdate = true;
    }
  }

  getStats() {
    return { alive: this.pool.aliveCount, capacity: this.pool.capacity,
      droppedBirths: this.emitter.droppedBirths, missedSamples: this.emitter.missedSamples };
  }

  reset({ seed = this._seed } = {}) {
    if (this._disposed) return;
    this.emitter.reset({ seed });
    this._seed = seed;
    this._flowPhase = (Math.imul(seed ^ 0x736d6f6b, 0x9e3779b1) >>> 0) / 0x100000000 * 2 * Math.PI;
    this._riseScale.fill(0);
    this._opacityScale.fill(0);
    this._smoldering.fill(0);
    this.pool.reset();
    this.geometry.instanceCount = 0;
  }

  dispose() {
    if (this._disposed) return;
    this.reset();
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this._disposed = true;
  }
}

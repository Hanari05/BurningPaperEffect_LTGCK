import * as THREE from 'three';
import { DEFAULT_RUNTIME } from '../config/defaults.js';
import { ParticlePool } from '../particles/ParticlePool.js';
import { ParticleEmitter, validateParticleSeed } from '../particles/ParticleEmitter.js';

export const DEFAULT_EMBER_PARAMETERS = Object.freeze({
  maxRatePerM2: 10000, lifetimeMin: 0.6, lifetimeMax: 1.2,
  launchSpeed: 0.07, lateralSpeed: 0.012, gravity: 0.08, windResponse: 1,
  initialSize: 0.002, opacity: 0.9, normalOffset: 0.001,
});

const vertexShader = `
  attribute float particleSize;
  attribute float particleAlpha;
  attribute float particleHeat;
  uniform float viewportHeight;
  varying float opacity;
  varying float heat;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = max(1.0, particleSize * viewportHeight * projectionMatrix[1][1]
      / (2.0 * max(0.0001, -viewPosition.z)));
    opacity = particleAlpha;
    heat = particleHeat;
  }
`;
const fragmentShader = `
  varying float opacity;
  varying float heat;
  void main() {
    vec2 point = (gl_PointCoord - vec2(0.5)) * 2.0;
    float radius = length(point);
    if (radius >= 1.0) discard;
    vec3 color = mix(vec3(0.65, 0.025, 0.002), vec3(1.0, 0.55, 0.12), heat);
    gl_FragColor = vec4(color, opacity * (1.0 - smoothstep(0.15, 1.0, radius)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** TV3: tàn nhỏ bật lên, bị gió kéo và nguội tắt; không tạo lửa hoặc khói. */
export class EmberEffect {
  constructor({ scene, capacity = 64, seed = DEFAULT_RUNTIME.seed, parameters = {} } = {}) {
    if (!scene?.isScene) throw new TypeError('EmberEffect cần THREE.Scene');
    validateParticleSeed(seed);
    const settings = { ...DEFAULT_EMBER_PARAMETERS, ...parameters };
    if (!Object.values(settings).every(value => Number.isFinite(value) && value >= 0)
      || settings.lifetimeMin <= 0 || settings.lifetimeMax < settings.lifetimeMin
      || settings.initialSize <= 0 || settings.opacity <= 0 || settings.opacity > 1) {
      throw new RangeError('Tham số tàn cháy không hợp lệ');
    }
    this.parameters = Object.freeze(settings);
    this.pool = new ParticlePool(capacity);
    this.emitter = new ParticleEmitter({ field: 'emberIntensity', salt: 0x656d6265, seed });
    this.geometry = new THREE.BufferGeometry();
    for (const [name, itemSize] of [['position', 3], ['particleSize', 1], ['particleAlpha', 1], ['particleHeat', 1]]) {
      this.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capacity * itemSize), itemSize)
        .setUsage(THREE.DynamicDrawUsage));
    }
    this.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader,
      uniforms: { viewportHeight: { value: 1 } }, transparent: true,
      depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'EmberEffect';
    this.points.frustumCulled = false;
    const viewport = new THREE.Vector4();
    this.points.onBeforeRender = renderer => {
      renderer.getCurrentViewport(viewport);
      this.material.uniforms.viewportHeight.value = viewport.w;
    };
    this._disposed = false;
    this.reset({ seed });
    scene.add(this.points);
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
      maxRatePerM2: p.maxRatePerM2, normalOffset: p.normalOffset }, (position, random) => {
      const id = this.pool.acquire();
      a.x[id] = position.x; a.y[id] = position.y; a.z[id] = position.z;
      a.vx[id] = (random() * 2 - 1) * p.lateralSpeed;
      a.vy[id] = p.launchSpeed * (0.8 + random() * 0.4);
      a.vz[id] = (random() * 2 - 1) * p.lateralSpeed;
      a.lifetime[id] = p.lifetimeMin + random() * (p.lifetimeMax - p.lifetimeMin);
      a.size[id] = p.initialSize * (0.75 + random() * 0.5);
      a.alpha[id] = p.opacity;
    });
    const follow = 1 - Math.exp(-p.windResponse * dt);
    this.pool.forEachAlive(id => {
      a.age[id] += dt;
      if (a.age[id] >= a.lifetime[id]) { this.pool.release(id); return; }
      const velocity = wind.sample({ x: a.x[id], y: a.y[id], z: a.z[id] }, simTime);
      a.vx[id] += (velocity.x - a.vx[id]) * follow;
      a.vz[id] += (velocity.z - a.vz[id]) * follow;
      a.x[id] += a.vx[id] * dt;
      a.y[id] += a.vy[id] * dt - 0.5 * p.gravity * dt * dt;
      a.z[id] += a.vz[id] * dt;
      a.vy[id] -= p.gravity * dt;
      // Chỉ thu hồi dưới nền; không mô phỏng nảy, tro đọng hoặc va chạm giấy.
      if (a.y[id] <= 0) { this.pool.release(id); return; }
      a.alpha[id] = p.opacity * (1 - a.age[id] / a.lifetime[id]) ** 1.5;
    });
  }

  sync(alpha = 0) {
    if (this._disposed) return;
    if (!Number.isFinite(alpha) || alpha < 0 || alpha >= 1) throw new RangeError('alpha phải thuộc [0, 1)');
    const attributes = this.geometry.attributes;
    const a = this.pool.arrays;
    let index = 0;
    this.pool.forEachAlive(id => {
      attributes.position.setXYZ(index, a.x[id], a.y[id], a.z[id]);
      attributes.particleSize.setX(index, a.size[id]);
      attributes.particleAlpha.setX(index, a.alpha[id]);
      attributes.particleHeat.setX(index, 1 - a.age[id] / a.lifetime[id]);
      index += 1;
    });
    this.geometry.setDrawRange(0, index);
    for (const attribute of Object.values(attributes)) attribute.needsUpdate = true;
  }

  getStats() {
    return { alive: this.pool.aliveCount, capacity: this.pool.capacity,
      droppedBirths: this.emitter.droppedBirths, missedSamples: this.emitter.missedSamples };
  }

  reset({ seed = this._seed } = {}) {
    if (this._disposed) return;
    this.emitter.reset({ seed });
    this._seed = seed;
    this.pool.reset();
    this.geometry.setDrawRange(0, 0);
  }

  dispose() {
    if (this._disposed) return;
    this.reset();
    this.points.removeFromParent();
    this.points.onBeforeRender = () => {};
    this.geometry.dispose();
    this.material.dispose();
    this._disposed = true;
  }
}

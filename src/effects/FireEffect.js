import * as THREE from 'three';

import { ParticlePool } from '../particles/ParticlePool.js';
import { isMaterialPresent } from '../shared/paperRules.js';
import { FireFront } from './FireFront.js';

import vertexShader from '../shaders/fire.vert.glsl?raw';
import fragmentShader from '../shaders/fire.frag.glsl?raw';

const DEFAULT_PARAMETERS = {
    maxRatePerM2: 100000,

    lifetimeMin: 0.25,
    lifetimeMax: 0.65,

    initialSize: 0.018,

    riseSpeed: 0.10,
    lateralSpeed: 0.015,

    windResponse: 2.5,
    normalOffset: 0.001,
};

export class FireEffect {
    constructor({
        scene,
        capacity = 512,
        seed = 2026,
        parameters = {},
    }) {
        if (!scene?.isScene) {
            throw new TypeError(
                'FireEffect can THREE.Scene'
            );
        }

        if (
            !Number.isInteger(seed) ||
            seed < 0 ||
            seed > 0xffffffff
        ) {
            throw new RangeError(
                'seed must be uint32'
            );
        }

        this.scene = scene;

        // Continuous fire layer attached to active burning cells.
        this.fireFront = new FireFront({
            scene,
            heightOffset: 0.002,
        });

        const settings = {
            ...DEFAULT_PARAMETERS,
            ...parameters,
        };

        if (
            !Object.values(settings).every(
                value => Number.isFinite(value) && value >= 0
            ) ||
            settings.lifetimeMin <= 0 ||
            settings.lifetimeMax < settings.lifetimeMin ||
            settings.initialSize <= 0
        ) {
            throw new RangeError(
                'Tham so lua khong hop le'
            );
        }

        this.parameters = Object.freeze(settings);

        this.pool = new ParticlePool(capacity);

        this.capacity = capacity;
        this.birthBudget = 0;
        this.droppedBirths = 0;
        this.simTime = 0;
        this.disposed = false;

        // Anchor positions are indexed by ParticlePool slot.
        // positions/drifts are compact GPU buffers indexed by draw instance.
        this.anchorPositions = new Float32Array(capacity * 3);
        this.positions = new Float32Array(capacity * 3);
        this.drifts = new Float32Array(capacity * 3);

        this.sizes = new Float32Array(capacity);
        this.alphas = new Float32Array(capacity);
        this.lives = new Float32Array(capacity);

        // Private visual data owned by FireEffect.
        this.flameSeeds = new Float32Array(capacity);
        this.visualSeeds = new Float32Array(capacity);

        // Store source information for each fire particle.
        this.particleCellIds = new Int32Array(capacity);
        this.anchorsUV = new Float64Array(capacity*2);
        this.birthIntensities = new Float32Array(capacity);

        // Three crossed planes for each fire particle.
        this.geometry = new THREE.InstancedBufferGeometry();

        const HALF = 0.5;
        const COS60 = 0.5;
        const SIN60 = 0.8660254;

        const vertices = new Float32Array([
            // Plane 1: angle 0 deg
            -HALF, 0, 0,
             HALF, 0, 0,
             HALF, 1, 0,

            -HALF, 0, 0,
             HALF, 1, 0,
            -HALF, 1, 0,

            // Plane 2: angle 60 deg
            -HALF * COS60, 0, -HALF * SIN60,
             HALF * COS60, 0,  HALF * SIN60,
             HALF * COS60, 1,  HALF * SIN60,

            -HALF * COS60, 0, -HALF * SIN60,
             HALF * COS60, 1,  HALF * SIN60,
            -HALF * COS60, 1, -HALF * SIN60,

            // Plane 3: angle 120 deg
             HALF * COS60, 0, -HALF * SIN60,
            -HALF * COS60, 0,  HALF * SIN60,
            -HALF * COS60, 1,  HALF * SIN60,

             HALF * COS60, 0, -HALF * SIN60,
            -HALF * COS60, 1,  HALF * SIN60,
             HALF * COS60, 1, -HALF * SIN60,

                         // Soft top cap for near-overhead views.
            -HALF, 0.24, -HALF,
             HALF, 0.24, -HALF,
             HALF, 0.24,  HALF,

            -HALF, 0.24, -HALF,
             HALF, 0.24,  HALF,
            -HALF, 0.24,  HALF,
        ]);

        const uvs = new Float32Array([
            // Plane 1
            0, 0,
            1, 0,
            1, 1,

            0, 0,
            1, 1,
            0, 1,

            // Plane 2
            0, 0,
            1, 0,
            1, 1,

            0, 0,
            1, 1,
            0, 1,

            // Plane 3
            0, 0,
            1, 0,
            1, 1,

            0, 0,
            1, 1,
            0, 1,

                        // Top cap
            0, 0,
            1, 0,
            1, 1,

            0, 0,
            1, 1,
            0, 1,
        ]);

        this.geometry.setAttribute(
            'position',
            new THREE.BufferAttribute(vertices, 3)
        );

        this.geometry.setAttribute(
            'uv',
            new THREE.BufferAttribute(uvs, 2)
        );

                const topCapFlags = new Float32Array(
            vertices.length / 3
        );

        topCapFlags.fill(1, topCapFlags.length - 6);

        this.geometry.setAttribute(
            'aTopCap',
            new THREE.BufferAttribute(topCapFlags, 1)
        );

        // Per-particle instance attributes.
        this.geometry.setAttribute(
            'aCenter',
            new THREE.InstancedBufferAttribute(this.positions, 3)
                .setUsage(THREE.DynamicDrawUsage)
        );

        // Per-particle flame bending; the base remains anchored.
        this.geometry.setAttribute(
            'aDrift',
            new THREE.InstancedBufferAttribute(this.drifts, 3)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aSize',
            new THREE.InstancedBufferAttribute(this.sizes, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aAlpha',
            new THREE.InstancedBufferAttribute(this.alphas, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aLife',
            new THREE.InstancedBufferAttribute(this.lives, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aSeed',
            new THREE.InstancedBufferAttribute(this.visualSeeds, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.instanceCount = 0;

        this.material = new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms: {
                uTime: { value: 0 },
            },
            transparent: true,
            depthTest: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.NormalBlending,
            forceSinglePass: true,
        });

        // Create crossed-plane flame mesh.
        this.points = new THREE.Mesh(
            this.geometry,
            this.material
        );

        this.points.frustumCulled = false;

    this.scene.add(this.points);

    this.reset({ seed });

    }
    // PRNG rieng cho he lua.
    _random() {
        this.randomState =
            (this.randomState + 0x6D2B79F5) >>> 0;

        let t = this.randomState;

        t = Math.imul(t ^ (t >>> 15), t | 1);

        t ^= t + Math.imul(
            t ^ (t >>> 7),
            t | 61
        );

        return ((t ^ (t >>> 14)) >>> 0)
            / 4294967296;
    }

    _randomRange(min, max) {
        return min + this._random() * (max - min);
    }

    // Loc nguon phat va tinh trong so.
    _getWeightedSources(context) {
        const result = [];
        let totalWeight = 0;

        for (const source of context.sources) {
            const cell =
                context.snapshot.cells[source.cellId];

            if (!cell || !isMaterialPresent(cell)) {
                continue;
            }

            if (
                cell.phase === 'gone' ||
                cell.fireIntensity <= 0 ||
                source.fireIntensity <= 0
            ) {
                continue;
            }

            const weight =
                source.areaM2 *
                source.coverage *
                source.fireIntensity;

            if (weight <= 0) {
                continue;
            }

            totalWeight += weight;

            result.push({
                source,
                cumulativeWeight: totalWeight,
            });
        }

        return {
            sources: result,
            totalWeight,
        };
    }

    // Chon nguon theo dien tich va cuong do.
    _selectSource(weightedSources, totalWeight) {
        const target =
            this._random() * totalWeight;

        for (const item of weightedSources) {
            if (target < item.cumulativeWeight) {
                return item.source;
            }
        }

        return weightedSources[
            weightedSources.length - 1
        ].source;
    }

    // Khoi tao mot hat lua.
    _spawnParticle(source, snapshot, surface) {
        const point=surface?.sampleEmission?.(source.cellId,()=>this._random());
        if(surface?.sampleEmission && !point)return false;
        const id = this.pool.acquire();

        if (id === -1) {
            return false;
        }

        const a = this.pool.arrays;
        const p = this.parameters;

        const intensity = THREE.MathUtils.clamp(
    source.fireIntensity,
    0,
    1
);

        this.particleCellIds[id] = source.cellId;
        this.birthIntensities[id] = intensity;

        if(point){
          this.anchorsUV[id*2]=point.u;this.anchorsUV[id*2+1]=point.v;
          a.x[id]=point.position.x+point.normal.x*p.normalOffset;
          a.y[id]=point.position.y+point.normal.y*p.normalOffset;
          a.z[id]=point.position.z+point.normal.z*p.normalOffset;
        }else{
        const cellWidth =
            snapshot.surface.length /
            snapshot.surface.cols;

        const cellDepth =
            snapshot.surface.width /
            snapshot.surface.rows;

        // Phan bo diem sinh ben trong o nguon.
        const offsetX = this._randomRange(
            -cellWidth * 0.5,
            cellWidth * 0.5
        );

        const offsetZ = this._randomRange(
            -cellDepth * 0.5,
            cellDepth * 0.5
        );

        a.x[id] =
            source.position.x +
            offsetX +
            source.normal.x * p.normalOffset;

        a.y[id] =
            source.position.y +
            source.normal.y * p.normalOffset;

        a.z[id] =
            source.position.z +
            offsetZ +
            source.normal.z * p.normalOffset;

        }
        // Store the fixed flame base by pool slot. GPU buffers are packed later in sync().
        const anchorOffset = id * 3;
        this.anchorPositions[anchorOffset] = a.x[id];
        this.anchorPositions[anchorOffset + 1] = a.y[id];
        this.anchorPositions[anchorOffset + 2] = a.z[id];

        a.vx[id] = this._randomRange(
            -p.lateralSpeed,
            p.lateralSpeed
        );

            const riseFactor = THREE.MathUtils.lerp(
            0.45,
            1.0,
            intensity
        );

        a.vy[id] =
            p.riseSpeed *
            riseFactor *
            this._randomRange(0.8, 1.2);

        a.vz[id] = this._randomRange(
            -p.lateralSpeed,
            p.lateralSpeed
        );

        a.age[id] = 0;

        a.lifetime[id] = this._randomRange(
            p.lifetimeMin,
            p.lifetimeMax
        );

        const sizeFactor = THREE.MathUtils.lerp(
            0.55,
            1.0,
            intensity
        );

        a.size[id] =
            p.initialSize *
            sizeFactor *
            this._randomRange(0.88, 1.12);

        a.alpha[id] = 1;
        // Deterministic visual variation without consuming PRNG.
        this.flameSeeds[id] = (
         Math.imul(this.randomState ^ id, 0x9e3779b1) >>> 0
    ) / 4294967296;

        return true;
    }

    // Sinh hat theo giay mo phong.
    _emit(dt, context) {
        const {
            sources,
            totalWeight,
        } = this._getWeightedSources(context);

        if (totalWeight <= 0) {
            return;
        }

        const rate =
            this.parameters.maxRatePerM2 *
            totalWeight;

        this.birthBudget += rate * dt;

        const births = Math.floor(
            this.birthBudget
        );

        this.birthBudget -= births;

        const available =
            this.capacity -
            this.pool.aliveCount;

        const accepted = Math.min(
            births,
            available
        );

        this.droppedBirths += births - accepted;

        for (let i = 0; i < accepted; i++) {
            const source = this._selectSource(
                sources,
                totalWeight
            );

            this._spawnParticle(
                source,
                context.snapshot, context.surface
            );
        }
    }

    // Cap nhat vong doi va chuyen dong.
    step(dt, context) {
        if (this.disposed) return;

        if (!Number.isFinite(dt) || dt < 0) {
            throw new RangeError(
                'dt must be finite and non-negative'
            );
        }

        if (
            !Number.isFinite(context.simTime) ||
            !Number.isFinite(context.snapshot.simTime) ||
            Math.abs(
                context.simTime -
                context.snapshot.simTime
            ) > 1e-6
        ) {
            throw new Error(
                'Simulation time mismatch'
            );
        }

        if (dt === 0) return;

        this.simTime = context.simTime;

        // Update continuous fire front from the current snapshot.
        this.fireFront.update(context);

// Preserve existing particle emission.
        this._emit(dt, context);

        const a = this.pool.arrays;
        const p = this.parameters;

        const response =
            1 - Math.exp(-p.windResponse * dt);

        this.pool.forEachAlive(id => {
            if(context.surface?.sampleAtUV){
              const pt=context.surface.sampleAtUV(this.anchorsUV[id*2],this.anchorsUV[id*2+1]);
              if(!pt.present){this.pool.release(id);return;}
              for(let j=0;j<3;j++){
                const axis='xyz'[j],k=id*3+j;
                const value=pt.position[axis]+pt.normal[axis]*p.normalOffset;
                a[axis][id]+=value-this.anchorPositions[k];
                this.anchorPositions[k]=value;
              }
            }
            a.age[id] += dt;

            // Thu hoi hat het tuoi.
            if (a.age[id] >= a.lifetime[id]) {
                this.pool.release(id);
                return;
            }

            const life = Math.min(
                1,
                a.age[id] / a.lifetime[id]
            );

            const wind = context.wind.sample(
                {
                    x: a.x[id],
                    y: a.y[id],
                    z: a.z[id],
                },
                context.simTime
            );

            // Bam theo van toc gio chung.
            a.vx[id] +=
                (wind.x - a.vx[id]) * response;

            a.vz[id] +=
                (wind.z - a.vz[id]) * response;

            // Gentle, lower-frequency turbulence based on simulation age.
            const phase = this.flameSeeds[id] * Math.PI * 2;
            const swayX = Math.sin(
                a.age[id] * 8.0 + phase
            ) * p.lateralSpeed * 0.25;
            const swayZ = Math.cos(
                a.age[id] * 6.5 + phase * 0.8
            ) * p.lateralSpeed * 0.25;

            // Keep the shared wind response.
            a.x[id] += (a.vx[id] + swayX) * dt;
            a.y[id] += a.vy[id] * dt;
            a.z[id] += (a.vz[id] + swayZ) * dt;

            // Smooth fade-out.
            a.alpha[id] = 1 - life * life;
        });
    }

    // Pack live pool slots into compact GPU instance buffers.
    // sync never advances simulation time or particle age.
    sync(alpha = 0) {
        if (this.disposed) return;

        if (
            !Number.isFinite(alpha) ||
            alpha < 0 ||
            alpha >= 1
        ) {
            throw new RangeError(
                'alpha must be in [0, 1)'
            );
        }

        const a = this.pool.arrays;
        let instanceIndex = 0;

        this.pool.forEachAlive(id => {
            const poolOffset = id * 3;
            const gpuOffset = instanceIndex * 3;

            const life = Math.min(
                1,
                a.age[id] / a.lifetime[id]
            );

            // Read the anchor by pool slot, then pack it by draw-instance index.
            const anchorX = this.anchorPositions[poolOffset];
            const anchorY = this.anchorPositions[poolOffset + 1];
            const anchorZ = this.anchorPositions[poolOffset + 2];

            this.positions[gpuOffset] = anchorX;
            this.positions[gpuOffset + 1] = anchorY;
            this.positions[gpuOffset + 2] = anchorZ;

            // Movement bends the upper flame; its base remains attached to paper.
            const lateralLimit = a.size[id] * 1.15;
            const verticalLimit = a.size[id] * 0.85;

            this.drifts[gpuOffset] = THREE.MathUtils.clamp(
                a.x[id] - anchorX,
                -lateralLimit,
                lateralLimit
            );

            this.drifts[gpuOffset + 1] = THREE.MathUtils.clamp(
                a.y[id] - anchorY,
                0,
                verticalLimit
            );

            this.drifts[gpuOffset + 2] = THREE.MathUtils.clamp(
                a.z[id] - anchorZ,
                -lateralLimit,
                lateralLimit
            );

            // Grow quickly, then shrink toward the end of life.
            const growth = Math.min(1, life / 0.15);
            const sizeFactor =
                (0.65 + 0.35 * growth) *
                (1 - life * 0.55);

            this.sizes[instanceIndex] = a.size[id] * sizeFactor;
            this.alphas[instanceIndex] = a.alpha[id];
            this.lives[instanceIndex] = life;
            this.visualSeeds[instanceIndex] = this.flameSeeds[id];

            instanceIndex++;
        });

        for (const name of [
            'aCenter',
            'aDrift',
            'aSize',
            'aAlpha',
            'aLife',
            'aSeed',
        ]) {
            this.geometry.attributes[name].needsUpdate = true;
        }

        this.geometry.instanceCount = instanceIndex;
        this.material.uniforms.uTime.value = this.simTime;
        this.fireFront.sync();
    }

    getStats() {
        return {
            alive: this.pool.aliveCount,
            capacity: this.capacity,
            droppedBirths: this.droppedBirths,
        };
    }

    reset({ seed = this.seed } = {}) {
        if (this.disposed) return;

        if (
            !Number.isInteger(seed) ||
            seed < 0 ||
            seed > 0xffffffff
        ) {
            throw new RangeError(
                'seed must be uint32'
            );
        }

        this.seed = seed;

        // Namespace rieng cho FireEffect.
        this.randomState =
            (seed ^ 0x46495245) >>> 0;

        this.pool.reset();

        this.birthBudget = 0;
        this.droppedBirths = 0;
        this.simTime = 0;

        this.anchorPositions.fill(0);
        this.positions.fill(0);
        this.sizes.fill(0);
        this.drifts.fill(0);
        this.alphas.fill(0);
        this.lives.fill(0);
        this.flameSeeds.fill(0);
        this.visualSeeds.fill(0);
        this.particleCellIds.fill(-1);
        this.birthIntensities.fill(0);

        this.fireFront.reset();
        this.sync(0);
    }

    dispose() {
        if (this.disposed) return;

        this.scene.remove(this.points);

        this.geometry.dispose();
        this.material.dispose();

// Release the continuous fire layer.
        this.fireFront.dispose();

// Preserve the existing particle pool lifecycle.
        this.pool.reset();

        this.disposed = true;
    }
}
import * as THREE from 'three';

import { ParticlePool } from '../particles/ParticlePool.js';
import { isMaterialPresent } from '../shared/paperRules.js';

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
        this.disposed = false;

        // Buffer dung de hien thi cac hat dang song.
        this.positions = new Float32Array(capacity * 3);
        this.sizes = new Float32Array(capacity);
        this.alphas = new Float32Array(capacity);
        this.lives = new Float32Array(capacity);

        // Private visual data owned by FireEffect.
        this.flameSeeds = new Float32Array(capacity);
        this.visualSeeds = new Float32Array(capacity);

        this.geometry = new THREE.BufferGeometry();

        this.geometry.setAttribute(
            'position',
            new THREE.BufferAttribute(this.positions, 3)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aSize',
            new THREE.BufferAttribute(this.sizes, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aAlpha',
            new THREE.BufferAttribute(this.alphas, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'aLife',
            new THREE.BufferAttribute(this.lives, 1)
                .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
    'aSeed',
    new THREE.BufferAttribute(this.visualSeeds, 1)
        .setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setDrawRange(0, 0);

        this.material = new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,

            uniforms: {
                uViewportHeight: { value: 720 },
            },

            transparent: true,
            depthTest: true,
            depthWrite: false,

            blending: THREE.AdditiveBlending,
        });

        this.points = new THREE.Points(
            this.geometry,
            this.material
        );

        this.points.frustumCulled = false;

        const viewportSize = new THREE.Vector2();

        this.points.onBeforeRender = (renderer) => {
            renderer.getDrawingBufferSize(viewportSize);

            this.material.uniforms
                .uViewportHeight.value = viewportSize.y;
        };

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
    _spawnParticle(source, snapshot) {
        const id = this.pool.acquire();

        if (id === -1) {
            return false;
        }

        const a = this.pool.arrays;
        const p = this.parameters;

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

        a.vx[id] = this._randomRange(
            -p.lateralSpeed,
            p.lateralSpeed
        );

        a.vy[id] =
            p.riseSpeed *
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

        a.size[id] =
            p.initialSize *
            this._randomRange(0.75, 1.25);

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
                context.snapshot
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

        // Sinh truoc, cap nhat sau.
        this._emit(dt, context);

        const a = this.pool.arrays;
        const p = this.parameters;

        const response =
            1 - Math.exp(-p.windResponse * dt);

        this.pool.forEachAlive(id => {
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

            // Gentle flame turbulence based on simulation age.
    const phase = this.flameSeeds[id] * Math.PI * 2;

    const swayX = Math.sin(
      a.age[id] * 19 + phase
    ) * p.lateralSpeed * 0.45;

    const swayZ = Math.cos(
    a.age[id] * 15 + phase
    ) * p.lateralSpeed * 0.45;

// Keep the shared wind response.
    a.x[id] += (a.vx[id] + swayX) * dt;
    a.y[id] += a.vy[id] * dt;
    a.z[id] += (a.vz[id] + swayZ) * dt;

// Smooth fade-out.
    a.alpha[id] = 1 - life * life;
        });
    }

    // Chi dong bo du lieu sang GPU.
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

        let index = 0;

        this.pool.forEachAlive(id => {
            const offset = index * 3;

            const life = Math.min(
                1,
                a.age[id] / a.lifetime[id]
            );

            this.positions[offset] = a.x[id];
            this.positions[offset + 1] = a.y[id];
            this.positions[offset + 2] = a.z[id];

            // Grow quickly, then shrink toward the end of life.
    const growth = Math.min(1, life / 0.15);

    const sizeFactor =
         (0.65 + 0.35 * growth) *
         (1 - life * 0.55);

    this.sizes[index] =
          a.size[id] * sizeFactor;

    this.alphas[index] = a.alpha[id];
    this.lives[index] = life;

    this.visualSeeds[index] =
    this.flameSeeds[id];

            index++;
        });

        this.geometry.attributes
            .position.needsUpdate = true;

        this.geometry.attributes
            .aSize.needsUpdate = true;

        this.geometry.attributes
            .aAlpha.needsUpdate = true;

        this.geometry.attributes
            .aLife.needsUpdate = true;

        this.geometry.attributes
            .aSeed.needsUpdate = true;    

        this.geometry.setDrawRange(0, index);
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

        this.positions.fill(0);
        this.sizes.fill(0);
        this.alphas.fill(0);
        this.lives.fill(0);

        this.sync(0);
    }

    dispose() {
        if (this.disposed) return;

        this.scene.remove(this.points);

        this.geometry.dispose();
        this.material.dispose();

        this.pool.reset();

        this.disposed = true;
    }
}
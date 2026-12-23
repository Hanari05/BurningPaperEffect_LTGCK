import * as THREE from 'three';

import { isMaterialPresent } from '../shared/paperRules.js';

import vertexShader from '../shaders/fire-front.vert.glsl?raw';
import fragmentShader from '../shaders/fire-front.frag.glsl?raw';

export class FireFront {
    constructor({
        scene,
        heightOffset = 0.002,
        maxHeight = 0.04,
    } = {}) {
        if (!scene?.isScene) {
            throw new TypeError(
                'FireFront requires THREE.Scene'
            );
        }

        if (
            !Number.isFinite(heightOffset) ||
            heightOffset < 0
        ) {
            throw new RangeError(
                'heightOffset must be non-negative'
            );
        }

        if (
            !Number.isFinite(maxHeight) ||
            maxHeight <= 0
        ) {
            throw new RangeError(
                'maxHeight must be positive'
            );
        }

        this.scene = scene;
        this.heightOffset = heightOffset;
        this.maxHeight = maxHeight;

        this.surface = null;

        this.geometry = null;
        this.material = null;
        this.mesh = null;

        this.positions = null;
        this.uvs = null;
        this.intensities = null;
        this.windDrifts = null;

        this.cellIntensities = null;
        this.cellCenters = null;

        this.vertexCount = 0;
        this.edgeCount = 0;
        this.simTime = 0;

        this.disposed = false;
    }

    _ensureGeometry(surface) {
        if (this.geometry) {
            const keys = [
                'id',
                'length',
                'width',
                'height',
                'cols',
                'rows',
            ];

            if (!keys.every(
                key => this.surface[key] === surface[key]
            )) {
                throw new Error(
                    'FireFront surface changed; recreate effect'
                );
            }

            return;
        }

        const {
            length,
            width,
            height,
            cols,
            rows,
        } = surface;

        if (
            !Number.isFinite(length) ||
            !Number.isFinite(width) ||
            !Number.isFinite(height) ||
            !Number.isInteger(cols) ||
            !Number.isInteger(rows) ||
            length <= 0 ||
            width <= 0 ||
            cols <= 0 ||
            rows <= 0
        ) {
            throw new TypeError(
                'Invalid FireFront surface'
            );
        }

        this.surface = { ...surface };

        const cellCount = cols * rows;

        // Each cell can expose at most four edges.
        const maxVertices = cellCount * 4 * 6;

        this.positions =
            new Float32Array(maxVertices * 3);

        this.uvs =
            new Float32Array(maxVertices * 2);

        this.intensities =
            new Float32Array(maxVertices);

        this.windDrifts =
            new Float32Array(maxVertices * 2);

        this.cellIntensities =
            new Float32Array(cellCount);

        this.cellCenters =
            new Float32Array(cellCount * 3);

        this.geometry = new THREE.BufferGeometry();

        this.geometry.setAttribute(
            'position',
            new THREE.BufferAttribute(
                this.positions,
                3
            ).setUsage(THREE.DynamicDrawUsage)
        );

        this.geometry.setAttribute(
            'uv',
            new THREE.BufferAttribute(
                this.uvs,
                2
            )
        );

        this.geometry.setAttribute(
            'aIntensity',
            new THREE.BufferAttribute(
                this.intensities,
                1
            ).setUsage(THREE.DynamicDrawUsage)
        );
        this.geometry.setAttribute(
    'aWindDrift',
    new THREE.BufferAttribute(
        this.windDrifts, 2
    ).setUsage(THREE.DynamicDrawUsage)
);

        this.geometry.setDrawRange(0, 0);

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
            blending: THREE.AdditiveBlending,

            forceSinglePass: true,
        });

        this.mesh = new THREE.Mesh(
            this.geometry,
            this.material
        );

        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 2;

        this.scene.add(this.mesh);
    }

    _writeVertex(
        x,
        y,
        z,
        u,
        v,
        intensity
    ) {
        const index = this.vertexCount;

        const positionOffset = index * 3;
        const uvOffset = index * 2;

        this.positions[positionOffset] = x;
        this.positions[positionOffset + 1] = y;
        this.positions[positionOffset + 2] = z;

        this.uvs[uvOffset] = u;
        this.uvs[uvOffset + 1] = v;

        this.intensities[index] = intensity;

        this.vertexCount++;
    }

    // Create one vertical flame ribbon along a burning boundary.
    _appendEdge(
        x1,
        z1,
        x2,
        z2,
        baseY,
        intensity
    ) {
        const sample=(x,z)=>this.mapping?.at?.(
          Math.min(1,Math.max(0,x/this.surface.length+.5)),
          Math.min(1,Math.max(0,z/this.surface.width+.5)))?.position.y ?? baseY;
        const bottomY=sample(x1,z1)+this.heightOffset;
        const bottom2=sample(x2,z2)+this.heightOffset;
        const top2=bottom2+this.maxHeight;
        // Keep a shared geometric height across edge segments.
// The shader determines the visible flame height.
        const topY = bottomY + this.maxHeight;

        // Triangle 1.
        this._writeVertex(
            x1, bottomY, z1, 0, 0, intensity
        );

        this._writeVertex(
            x2, bottom2, z2, 1, 0, intensity
        );

        this._writeVertex(
            x2, top2, z2, 1, 1, intensity
        );

        // Triangle 2.
        this._writeVertex(
            x1, bottomY, z1, 0, 0, intensity
        );

        this._writeVertex(
            x2, top2, z2, 1, 1, intensity
        );

        this._writeVertex(
            x1, topY, z1, 0, 1, intensity
        );

        this.edgeCount++;
    }

    _updateWindDrifts(context) {
    this.windDrifts.fill(
        0, 0, this.vertexCount * 2
    );

    if (!context.wind?.sample) return;

    const sampleBottom = index => {
        const offset = index * 3;

        const wind = context.wind.sample({
            x: this.positions[offset],
            y: this.positions[offset + 1],
            z: this.positions[offset + 2],
        }, context.simTime);

        let dx = wind.x * 0.14;
        let dz = wind.z * 0.14;

        const magnitude = Math.hypot(dx, dz);
        const limit = this.maxHeight * 0.90;

        if (magnitude > limit) {
            const scale = limit / magnitude;
            dx *= scale;
            dz *= scale;
        }

        return { dx, dz };
    };

    const writeDrift = (index, drift) => {
        this.windDrifts[index * 2] = drift.dx;
        this.windDrifts[index * 2 + 1] = drift.dz;
    };

    for (let first = 0;
         first < this.vertexCount;
         first += 6) {

        const drift1 = sampleBottom(first);
        const drift2 = sampleBottom(first + 1);

        writeDrift(first + 2, drift2);
        writeDrift(first + 4, drift2);
        writeDrift(first + 5, drift1);
    }
}

    update(context) {
        if (this.disposed) return;

        if (
            !context?.snapshot?.surface ||
            !Array.isArray(context.snapshot.cells) ||
            !Array.isArray(context.sources) ||
            !Number.isFinite(context.simTime)
        ) {
            throw new TypeError(
                'Invalid FireFront context'
            );
        }

        this.mapping=context.surface;
        const snapshot = context.snapshot;
        const surface = snapshot.surface;

        this._ensureGeometry(surface);

        const {
            length,
            width,
            cols,
            rows,
        } = surface;

        const cellCount = cols * rows;

        this.cellIntensities.fill(0);
        this.cellCenters.fill(0);

        // Collect valid active fire cells.
        for (const source of context.sources) {
            const id = source.cellId;

            if (
                !Number.isInteger(id) ||
                id < 0 ||
                id >= cellCount
            ) {
                continue;
            }

            const cell = snapshot.cells[id];

            if (
                !cell ||
                !isMaterialPresent(cell) ||
                cell.phase === 'gone' ||
                cell.fireIntensity <= 0 ||
                source.fireIntensity <= 0
            ) {
                continue;
            }

            if (
                !source.position ||
                ![
                    source.position.x,
                    source.position.y,
                    source.position.z,
                ].every(Number.isFinite)
            ) {
                continue;
            }

            const intensity = THREE.MathUtils.clamp(
                Math.min(
                    cell.fireIntensity,
                    source.fireIntensity
                ),
                0,
                1
            );

            if (intensity <= 0) continue;

            this.cellIntensities[id] = Math.max(
                this.cellIntensities[id],
                intensity
            );

            const offset = id * 3;

            this.cellCenters[offset] =
                source.position.x;

            this.cellCenters[offset + 1] =
                source.position.y;

            this.cellCenters[offset + 2] =
                source.position.z;
        }

        this.vertexCount = 0;
        this.edgeCount = 0;

        const halfWidth =
            length / cols * 0.5;

        const halfDepth =
            width / rows * 0.5;

        // Only exposed edges create flame ribbons.
        // Shared edges between two burning cells are skipped.
        for (let id = 0; id < cellCount; id++) {
            const intensity =
                this.cellIntensities[id];

            if (intensity <= 0) continue;

            const row = Math.floor(id / cols);
            const col = id % cols;

            const offset = id * 3;

            const cx = this.cellCenters[offset];
            const cy = this.cellCenters[offset + 1];
            const cz = this.cellCenters[offset + 2];

            const left = col > 0
                ? id - 1
                : -1;

            const right = col < cols - 1
                ? id + 1
                : -1;

            const back = row > 0
                ? id - cols
                : -1;

            const front = row < rows - 1
                ? id + cols
                : -1;

            // Left boundary.
            if (
                left < 0 ||
                this.cellIntensities[left] <= 0
            ) {
                this._appendEdge(
                    cx - halfWidth,
                    cz - halfDepth,
                    cx - halfWidth,
                    cz + halfDepth,
                    cy,
                    intensity
                );
            }

            // Right boundary.
            if (
                right < 0 ||
                this.cellIntensities[right] <= 0
            ) {
                this._appendEdge(
                    cx + halfWidth,
                    cz - halfDepth,
                    cx + halfWidth,
                    cz + halfDepth,
                    cy,
                    intensity
                );
            }

            // Back boundary.
            if (
                back < 0 ||
                this.cellIntensities[back] <= 0
            ) {
                this._appendEdge(
                    cx - halfWidth,
                    cz - halfDepth,
                    cx + halfWidth,
                    cz - halfDepth,
                    cy,
                    intensity
                );
            }

            // Front boundary.
            if (
                front < 0 ||
                this.cellIntensities[front] <= 0
            ) {
                this._appendEdge(
                    cx - halfWidth,
                    cz + halfDepth,
                    cx + halfWidth,
                    cz + halfDepth,
                    cy,
                    intensity
                );
            }
        }

        this._updateWindDrifts(context);
        this.simTime = context.simTime;
    }

    sync() {
        if (
            this.disposed ||
            !this.geometry
        ) {
            return;
        }


        this.geometry.attributes
            .position.needsUpdate = true;

        this.geometry.attributes
            .aWindDrift.needsUpdate = true;

        this.geometry.attributes
            .uv.needsUpdate = true;

        this.geometry.attributes
            .aIntensity.needsUpdate = true;

        this.geometry.setDrawRange(
            0,
            this.vertexCount
        );

        this.material.uniforms
            .uTime.value = this.simTime;
    }

    reset() {
        if (this.disposed) return;

        this.vertexCount = 0;
        this.edgeCount = 0;
        this.simTime = 0;

        this.cellIntensities?.fill(0);
        this.cellCenters?.fill(0);
        this.windDrifts?.fill(0);

        this.geometry?.setDrawRange(0, 0);

        if (this.material) {
            this.material.uniforms
                .uTime.value = 0;
        }
    }

    getStats() {
        return {
            activeEdges: this.edgeCount,
            vertices: this.vertexCount,
        };
    }

    dispose() {
        if (this.disposed) return;

        if (this.mesh) {
            this.scene.remove(this.mesh);
        }

        this.geometry?.dispose();
        this.material?.dispose();

        this.disposed = true;
    }
}

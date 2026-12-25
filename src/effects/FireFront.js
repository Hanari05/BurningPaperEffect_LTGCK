import { isFineMaskPresentAtUV } from '../shared/fineMask.js';
import * as THREE from 'three';

import { isMaterialPresent } from '../shared/paperRules.js';

import clusterShader from '../shaders/fire-cluster.glsl?raw';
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
            vertexShader: clusterShader + "\n" + vertexShader,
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
          Math.min(1,Math.max(0,z/this.surface.width+.5)))?.position ?? {x,y:baseY,z};
        // Follow the contracted surface in all axes, including at the free edge.
        const p=sample(x1,z1), q=sample(x2,z2);
        x1=p.x; z1=p.z;
        x2=q.x; z2=q.z;
        const bottomY=p.y+this.heightOffset;
        const bottom2=q.y+this.heightOffset;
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

    // Marching squares on the dual grid. Ghost cells close contours along the sheet.
    // Interpolate the signed field only for rendering; never edit combustion or spawn points.
    _traceContour(mask) {
        const { cols, rows, length, width, height } = this.surface;
        const field = this.cellIntensities;
        const sample = (x, y) => x < 0 || x >= cols || y < 0 || y >= rows
            ? 0 : field[y * cols + x];
        // Use a negative exterior and a bounded interior value. Weak fires shrink
        // towards their anchor, including the final sliver of a burning cell.
        const cross = (a, b) => {
            const inside = Math.sqrt(Math.max(a, b));
            const t = Math.max(.14, inside / (inside + 1));
            return a > 0 ? t : 1 - t;
        };
        const present = (u, v) => !mask || isFineMaskPresentAtUV(mask, u, v);
        const segment = (u, v, s, t, intensity) => {
            if (!present(u,v) || !present(s,t) || !present((u+s)/2,(v+t)/2)) return;
            const cell = Math.min(rows-1, Math.floor((v+t)*.5*rows)) * cols
                + Math.min(cols-1, Math.floor((u+s)*.5*cols));
            this._appendEdge((u-.5)*length, (v-.5)*width,
                (s-.5)*length, (t-.5)*width, field[cell] > 0 ? this.cellCenters[3*cell+1] : height, intensity);
        };
        for (let y=-1; y<rows; y++) {
            for (let x=-1; x<cols; x++) {
                const a=sample(x,y), b=sample(x+1,y);
                const c=sample(x+1,y+1), d=sample(x,y+1);
                const code=(a>0?1:0)|(b>0?2:0)|(c>0?4:0)|(d>0?8:0);
                if (code===0 || code===15) continue;
                const u=(x+.5)/cols, v=(y+.5)/rows;
                const top=(x+.5+cross(a,b))/cols, bottom=(x+.5+cross(d,c))/cols;
                const left=(y+.5+cross(a,d))/rows, right=(y+.5+cross(b,c))/rows;
                const u1=(x+1.5)/cols, v1=(y+1.5)/rows;
                const power=Math.max(a,b,c,d);
                // Diagonally adjacent burning cells remain disconnected.
                switch (code) {
                    case 1: case 14: segment(top,v,u,left,power); break;
                    case 2: case 13: segment(top,v,u1,right,power); break;
                    case 3: case 12: segment(u,left,u1,right,power); break;
                    case 4: case 11: segment(u1,right,bottom,v1,power); break;
                    case 6: case 9: segment(top,v,bottom,v1,power); break;
                    case 7: case 8: segment(u,left,bottom,v1,power); break;
                    case 5:
                        segment(top,v,u,left,a);
                        segment(u1,right,bottom,v1,c);
                        break;
                    case 10:
                        segment(top,v,u1,right,b);
                        segment(u,left,bottom,v1,d);
                        break;
                }
            }
        }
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

        const {cols, rows} = surface;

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

        this._traceContour(snapshot.fineMask);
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


        // Only upload the active prefix, not the worst-case contour capacity.
        for (const attribute of Object.values(this.geometry.attributes)) {
            attribute.clearUpdateRanges();
            if (!this.vertexCount) continue;
            attribute.addUpdateRange(0, this.vertexCount * attribute.itemSize);
            attribute.needsUpdate = true;
        }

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

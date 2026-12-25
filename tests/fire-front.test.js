import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import * as THREE from 'three';

register('./helpers/glsl-loader.mjs', import.meta.url);

const { FireFront } = await import('../src/effects/FireFront.js');

function createHarness({
    cols = 4,
    rows = 3,
    activeIds = [5],
    goneIds = [],
    glowOnlyIds = [],
} = {}) {
    const scene = new THREE.Scene();
    const surface = {
        id: 'paper-sheet',
        length: 0.5,
        width: 0.3,
        height: 0.035,
        cols,
        rows,
    };

    const active = new Set(activeIds);
    const gone = new Set(goneIds);
    const glowOnly = new Set(glowOnlyIds);

    const cells = Array.from({ length: cols * rows }, (_, id) => {
        const col = id % cols;
        const row = Math.floor(id / cols);
        const isGone = gone.has(id);
        const isActive = active.has(id);
        const isGlowOnly = glowOnly.has(id);

        return {
            id,
            coverage: isGone ? 0 : 1,
            phase: isGone ? 'gone' : isActive ? 'flaming' : isGlowOnly ? 'smoldering' : 'unburned',
            fireIntensity: isActive ? 0.8 : 0,
            frontIntensity: isActive ? 0.9 : 0,
            smokeIntensity: 0,
            glowIntensity: isGlowOnly ? 0.6 : 0,
            emberIntensity: 0,
            u: (col + 0.5) / cols,
            v: (row + 0.5) / rows,
        };
    });

    const sources = cells
        .filter(cell => active.has(cell.id) || glowOnly.has(cell.id))
        .map(cell => ({
            cellId: cell.id,
            position: {
                x: (cell.u - 0.5) * surface.length,
                y: surface.height,
                z: (cell.v - 0.5) * surface.width,
            },
            fireIntensity: cell.fireIntensity,
            frontIntensity: cell.frontIntensity,
        }));

    const fireFront = new FireFront({ scene });

    const context = {
        simTime: 1.25,
        snapshot: { surface, cells, simTime: 1.25 },
        sources,
    };

    return { scene, fireFront, context };
}

test('FireFront: mot o dang chay tao 4 canh va mesh duoc hien thi', () => {
    const { scene, fireFront, context } = createHarness();

    fireFront.update(context);
    fireFront.sync();

    assert.deepEqual(fireFront.getStats(), {
        activeEdges: 4,
        vertices: 24,
    });
    assert.equal(scene.children.length, 1);
    assert.equal(fireFront.mesh.visible, true);
    assert.equal(fireFront.geometry.drawRange.count, 24);
    assert.equal(fireFront.material.uniforms.uTime.value, 1.25);
    assert.match(
        fireFront.material.fragmentShader,
        /\bvoid\s+main\s*\(\s*\)/,
        'FireFront fragment shader must define a GLSL main entry point'
    );

    fireFront.dispose();
});

test('FireFront: hai o lien ke bo canh chung va tao 6 canh', () => {
    const { fireFront, context } = createHarness({ activeIds: [5, 6] });

    fireFront.update(context);
    fireFront.sync();

    assert.deepEqual(fireFront.getStats(), {
        activeEdges: 6,
        vertices: 36,
    });

    fireFront.dispose();
});

test('FireFront: hai o cheo nhau khong bi noi nham', () => {
    const { fireFront, context } = createHarness({ activeIds: [5, 10] });

    fireFront.update(context);
    fireFront.sync();

    assert.deepEqual(fireFront.getStats(), {
        activeEdges: 8,
        vertices: 48,
    });

    fireFront.dispose();
});

test('FireFront: bo qua o gone va o chi co glow', () => {
    const { fireFront, context } = createHarness({
        activeIds: [5],
        goneIds: [6],
        glowOnlyIds: [9],
    });

    fireFront.update(context);
    fireFront.sync();

    assert.deepEqual(fireFront.getStats(), {
        activeEdges: 4,
        vertices: 24,
    });

    fireFront.dispose();
});

test('FireFront: sources rong thu hoi toan bo ribbon', () => {
    const { fireFront, context } = createHarness();

    fireFront.update(context);
    fireFront.sync();
    assert.equal(fireFront.geometry.drawRange.count, 24);

    context.sources = [];
    fireFront.update(context);
    fireFront.sync();

    assert.deepEqual(fireFront.getStats(), {
        activeEdges: 0,
        vertices: 0,
    });
    assert.equal(fireFront.geometry.drawRange.count, 0);

    fireFront.dispose();
});

test('FireFront: reset xoa buffer hien thi va thoi gian', () => {
    const { fireFront, context } = createHarness();

    fireFront.update(context);
    fireFront.sync();
    fireFront.reset();
    fireFront.sync();

    assert.deepEqual(fireFront.getStats(), {
        activeEdges: 0,
        vertices: 0,
    });
    assert.equal(fireFront.geometry.drawRange.count, 0);
    assert.equal(fireFront.material.uniforms.uTime.value, 0);

    fireFront.dispose();
});

test('FireFront: dispose lap lai chi go va huy tai nguyen cua minh', () => {
    const { scene, fireFront, context } = createHarness();
    const other = new THREE.Object3D();
    scene.add(other);

    fireFront.update(context);
    fireFront.sync();

    let geometryDisposals = 0;
    let materialDisposals = 0;

    fireFront.geometry.addEventListener('dispose', () => geometryDisposals++);
    fireFront.material.addEventListener('dispose', () => materialDisposals++);

    fireFront.dispose();
    fireFront.dispose();

    assert.deepEqual(scene.children, [other]);
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
});

test('FireFront: tu choi context khong hop le', () => {
    const { fireFront } = createHarness();

    assert.throws(
        () => fireFront.update(null),
        /Invalid FireFront context/
    );

    fireFront.dispose();
});

test('FireFront: contour stays on the sheet and rejects masked-out segments', () => {
    const {fireFront, context} = createHarness({activeIds:[0,5]});
    const {cols,rows,length,width} = context.snapshot.surface;
    const data = new Uint8Array(cols*rows*64).fill(255);
    context.snapshot.fineMask = {cols:cols*8,rows:rows*8,subdivision:8,data};
    fireFront.update(context);
    assert.equal(fireFront.edgeCount, 8);
    for (let i=0;i<fireFront.vertexCount;i+=6) {
        const j=i*3, p=fireFront.positions;
        assert.ok(Math.abs(p[j]) <= length/2+1e-6 && Math.abs(p[j+2]) <= width/2+1e-6);
        assert.notEqual(p[j],p[j+3]);
        assert.notEqual(p[j+2],p[j+5]);
    }
    data.fill(0);
    fireFront.update(context);
    assert.equal(fireFront.edgeCount, 0);
    fireFront.dispose();
});

test('FireFront: wind bends tips, preserves base and resets', () => {
    const { fireFront, context } = createHarness();

    let windX = 0;
    let windZ = 0;
    let samples = 0;

    context.wind = {
        sample(position, simTime) {
            assert.ok(
                Object.values(position).every(Number.isFinite)
            );
            assert.equal(simTime, context.simTime);

            samples++;

            return { x: windX, y: 0, z: windZ };
        },
    };

    fireFront.update(context);
    fireFront.sync();

    const count = fireFront.vertexCount;

    const originalPositions = Array.from(
        fireFront.positions.slice(0, count * 3)
    );

    const drift =
        fireFront.geometry.attributes.aWindDrift.array;

    assert.equal(samples, 8);

    for (const [x, z] of [
        [0.24, 0],
        [-0.24, 0],
        [0, 0.24],
        [0, -0.24],
        [0, 0],
    ]) {
        windX = x;
        windZ = z;

        fireFront.update(context);
        fireFront.sync();

        for (let i = 0; i < count; i++) {
            const top = fireFront.uvs[i * 2 + 1] === 1;

            assert.ok(
                Math.abs(
                    drift[i * 2] - (top ? x * 0.14 : 0)
                ) < 1e-6
            );

            assert.ok(
                Math.abs(
                    drift[i * 2 + 1] - (top ? z * 0.14 : 0)
                ) < 1e-6
            );
        }
    }

    assert.deepEqual(
        Array.from(
            fireFront.positions.slice(0, count * 3)
        ),
        originalPositions
    );

    windX = 0.24;

    fireFront.update(context);
    fireFront.sync();

    const before = Array.from(drift);
    const sampleCount = samples;

    fireFront.sync();

    assert.equal(samples, sampleCount);
    assert.deepEqual(Array.from(drift), before);

    fireFront.reset();
    fireFront.sync();

    assert.ok(drift.every(value => value === 0));

    fireFront.dispose();
});
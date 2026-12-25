import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import * as THREE from 'three';

import { PaperSurface } from '../src/scene/PaperSurface.js';
import { WindField } from '../src/environment/WindField.js';

// Ho tro import GLSL ?raw trong Node.js.
register('./helpers/glsl-loader.mjs', import.meta.url);

const { FireEffect } = await import(
    '../src/effects/FireEffect.js'
);

// Tao moi truong kiem thu doc lap.
function setup({
    capacity = 256,
    seed = 42,
    cols = 4,
    rows = 2,
    parameters = {},
} = {}) {
    const scene = new THREE.Scene();

    const surface = {
        id: 'paper-sheet',
        length: 0.5,
        width: 0.25,
        height: 0.035,
        cols,
        rows,
    };

    const cells = Array.from(
        { length: cols * rows },
        (_, id) => ({
            id,

            u: (id % cols + 0.5) / cols,

            v: (
                Math.floor(id / cols) + 0.5
            ) / rows,

            coverage: 1,

            phase: id === 0
                ? 'flaming'
                : 'unburned',

            fireIntensity: id === 0 ? 1 : 0,
            frontIntensity: id === 0 ? 1 : 0,

            smokeIntensity: 0,
            glowIntensity: 0,
            emberIntensity: 0,
        })
    );

    const snapshot = {
        surface,
        cells,
        simTime: 0,
    };

    const mapping = new PaperSurface(surface);

    const effect = new FireEffect({
        scene,
        capacity,
        seed,

        parameters: {
            maxRatePerM2: 768,

            lifetimeMin: 10,
            lifetimeMax: 10,

            riseSpeed: 0,
            lateralSpeed: 0,

            ...parameters,
        },
    });

    const calm = new WindField({
        speed: 0,
        seed,
    });

    function step(
        dt,
        sources = mapping.createSources(snapshot),
        wind = calm
    ) {
        snapshot.simTime += dt;

        effect.step(dt, {
            snapshot,
            simTime: snapshot.simTime,
            sources,
            wind,
        });
    }

    return {
        scene,
        snapshot,
        mapping,
        effect,
        step,
    };
}

// CASE 1
test('fire: emission dung area x coverage x intensity', () => {
    const {
        effect,
        snapshot,
        step,
    } = setup();

    snapshot.cells[0].coverage = 0.5;
    snapshot.cells[0].fireIntensity = 0.5;

    // Front khong duoc nhan them vao rate.
    snapshot.cells[0].frontIntensity = 0.2;

    step(1);

    assert.equal(
        effect.getStats().alive,
        3
    );

    effect.dispose();
});

// CASE 2
test('fire: emission khong phu thuoc FPS', () => {
    for (const fps of [30, 60, 120]) {
        const {
            effect,
            snapshot,
            step,
        } = setup({
            parameters: {
                maxRatePerM2: 960,
            },
        });

        snapshot.cells.forEach(cell => {
            cell.phase = 'flaming';
            cell.fireIntensity = 1;
            cell.frontIntensity = 1;
        });

        for (let i = 0; i < fps; i++) {
            step(1 / fps);
        }

        assert.equal(
            effect.getStats().alive,
            120
        );

        effect.dispose();
    }
});

// CASE 3
test('fire: emission khong tang theo do min luoi', () => {
    for (const [cols, rows] of [
        [4, 2],
        [8, 4],
        [16, 8],
    ]) {
        const {
            effect,
            snapshot,
            step,
        } = setup({ cols, rows });

        snapshot.cells.forEach(cell => {
            cell.phase = 'flaming';
            cell.fireIntensity = 1;
            cell.frontIntensity = 1;
        });

        step(1);

        assert.equal(
            effect.getStats().alive,
            96
        );

        effect.dispose();
    }
});

// CASE 4
test('fire: nguon chi co khoi khong sinh lua', () => {
    const {
        effect,
        snapshot,
        step,
    } = setup();

    snapshot.cells[0].phase = 'smoldering';
    snapshot.cells[0].fireIntensity = 0;
    snapshot.cells[0].smokeIntensity = 1;

    step(1);

    assert.equal(
        effect.getStats().alive,
        0
    );

    effect.dispose();
});

// CASE 5
test('fire: gone khong phat lua ke ca source cu', () => {
    const {
        effect,
        snapshot,
        mapping,
        step,
    } = setup();

    const oldSources =
        mapping.createSources(snapshot);

    snapshot.cells[0].phase = 'gone';
    snapshot.cells[0].coverage = 0;
    snapshot.cells[0].fireIntensity = 0;
    snapshot.cells[0].frontIntensity = 0;

    step(1, oldSources);

    assert.equal(
        effect.getStats().alive,
        0
    );

    effect.dispose();
});

// CASE 6
test('fire: vi tri sinh nam trong o nguon', () => {
    const { effect, step } = setup({
        parameters: {
            maxRatePerM2: 6400,
        },
    });

    step(1);

    const a = effect.pool.arrays;

    effect.pool.forEachAlive(id => {
        assert.ok(
            a.x[id] >= -0.25 &&
            a.x[id] <= -0.125
        );

        assert.ok(
            a.z[id] >= -0.125 &&
            a.z[id] <= 0
        );

        assert.ok(
            Math.abs(a.y[id] - 0.036) < 1e-7
        );
    });

    assert.equal(
        effect.getStats().alive,
        100
    );

    effect.dispose();
});


// CASE 7
test('fire: hat bay len, mo dan va het tuoi', () => {
    const { effect, step } = setup({
        parameters: {
            riseSpeed: 0.1,
            lifetimeMin: 1,
            lifetimeMax: 1,
        },
    });

    step(0.25);

    const a = effect.pool.arrays;

    // Simulation particle position and alpha.
    const oldY = a.y[0];
    const oldAlpha = a.alpha[0];

    assert.ok(
        oldY > 0.036,
        'Particle phải bay lên khỏi mặt giấy'
    );

    // The anchor is stored by pool slot, separately from the packed GPU buffer.
    const anchorY = effect.anchorPositions[1];

    assert.ok(
        Math.abs(anchorY - 0.036) < 1e-6,
        'Chân lửa phải giữ vị trí sinh ban đầu'
    );

    assert.ok(
        anchorY < oldY,
        'Chân lửa phải nằm dưới particle đang bay lên'
    );

    // Simulation particle must continue rising.
    assert.ok(
        a.y[0] > anchorY,
        'Particle vẫn phải bay lên trong mô phỏng'
    );

    // Sync packs the fixed anchor and converts movement into GPU bending.
    effect.sync(0);

    assert.equal(
        effect.positions[1],
        anchorY,
        'GPU center phải nằm tại chân lửa gốc'
    );

    assert.ok(
        effect.drifts[1] > 0,
        'Phần ngọn phải nhận độ uốn theo chiều cao'
    );

    assert.equal(
        effect.geometry.attributes.aDrift.isInstancedBufferAttribute,
        true
    );

    // Particle continues rising and fading.
    step(0.25, []);

    assert.ok(
        a.y[0] > oldY,
        'Particle phải tiếp tục bay lên'
    );

    assert.ok(
        a.alpha[0] < oldAlpha,
        'Particle phải mờ dần theo tuổi'
    );

    // Particle is released when its lifetime expires.
    step(1, []);

    assert.equal(
        effect.getStats().alive,
        0
    );

    effect.dispose();
});


// CASE 7B
test('fire: sync pack anchor dung slot sau khi release va tai su dung', () => {
    const { effect, step } = setup({
        capacity: 3,
        parameters: {
            maxRatePerM2: 768,
            riseSpeed: 0.1,
            lifetimeMin: 10,
            lifetimeMax: 10,
        },
    });

    step(0.25);
    assert.equal(effect.getStats().alive, 3);

    const slotOneAnchor = effect.anchorPositions.slice(3, 6);
    const slotTwoAnchor = effect.anchorPositions.slice(6, 9);

    // Remove slot 0 so the live pool slots are sparse: 1 and 2.
    assert.equal(effect.pool.release(0), true);
    step(0.01, []);
    effect.sync(0);

    assert.deepEqual(
        Array.from(effect.positions.slice(0, 3)),
        Array.from(slotOneAnchor)
    );
    assert.deepEqual(
        Array.from(effect.positions.slice(3, 6)),
        Array.from(slotTwoAnchor)
    );

    // The next emission reuses slot 0. Packed GPU instances must still match pool slots.
    step(0.25);
    effect.sync(0);

    assert.equal(effect.getStats().alive, 3);

    for (let slot = 0; slot < 3; slot++) {
        const poolOffset = slot * 3;
        const gpuOffset = slot * 3;

        assert.deepEqual(
            Array.from(effect.positions.slice(gpuOffset, gpuOffset + 3)),
            Array.from(effect.anchorPositions.slice(poolOffset, poolOffset + 3))
        );
    }

    effect.dispose();
});


// CASE 8
test('fire: tat nguon van cap nhat hat cu', () => {
    const { effect, step } = setup();

    step(0.5);

    const oldAlive =
        effect.getStats().alive;

    const oldAge =
        effect.pool.arrays.age[0];

    step(0.5, []);

    assert.equal(
        effect.getStats().alive,
        oldAlive
    );

    assert.ok(
        effect.pool.arrays.age[0] > oldAge
    );

    effect.dispose();
});

// CASE 9
test('fire: hat chuyen dong theo bon huong gio', () => {
    for (const direction of [
        0, 90, 180, 270,
    ]) {
        const { effect, step } = setup();

        step(0.5);

        const a = effect.pool.arrays;

        const oldX = a.x[0];
        const oldZ = a.z[0];

        const wind = new WindField({
            speed: 0.5,
            angleDeg: direction,
        });

        step(0.5, [], wind);

        if (direction === 0) {
            assert.ok(a.x[0] > oldX);
        }

        if (direction === 90) {
            assert.ok(a.z[0] > oldZ);
        }

        if (direction === 180) {
            assert.ok(a.x[0] < oldX);
        }

        if (direction === 270) {
            assert.ok(a.z[0] < oldZ);
        }

        effect.dispose();
    }
});

// CASE 10
test('fire: capacity va dropped births dung', () => {
    const { effect, step } = setup({
        capacity: 1,
    });

    step(0.5);

    assert.deepEqual(
        effect.getStats(),
        {
            alive: 1,
            capacity: 1,
            droppedBirths: 5,
        }
    );

    effect.pool.release(0);

    step(0.01);

    // Khong xa lai cac births da bi bo.
    assert.deepEqual(
        effect.getStats(),
        {
            alive: 0,
            capacity: 1,
            droppedBirths: 5,
        }
    );

    effect.dispose();
});

// CASE 11
test('fire: sync khong thay doi thoi gian hoac buffer', () => {
    const { effect, step } = setup();

    step(0.5);

    const before =
        effect.getStats();

    const oldAge =
        effect.pool.arrays.age[0];

    const attributes = {
        ...effect.geometry.attributes,
    };

    effect.sync(0);
    effect.sync(0.7);

    assert.deepEqual(
        effect.getStats(),
        before
    );

    assert.equal(
        effect.pool.arrays.age[0],
        oldAge
    );

    assert.equal(
        effect.geometry.instanceCount,
        before.alive
    );

    assert.equal(
    effect.geometry.isInstancedBufferGeometry,
    true
);

    const { position, uv, aTopCap } = effect.geometry.attributes;
    assert.equal(position.count, 3 * 5 * 2 + 4);
    assert.equal(effect.geometry.index.count, (3 * 4 + 1) * 6);
    assert.equal(uv.count, position.count);
    assert.equal(aTopCap.count, position.count);
    assert.ok(effect.geometry.index.array.every(i => i < position.count));
    for (let i = 0; i < position.count; i++) {
        const isCap = i >= 30;
        assert.equal(aTopCap.getX(i), Number(isCap));
        if (!isCap) {
            assert.equal(position.getY(i), Math.floor((i % 10) / 2) / 4);
            assert.equal(uv.getY(i), position.getY(i));
        }
    }

assert.equal(
    effect.geometry.attributes.aCenter.isInstancedBufferAttribute,
    true
);

assert.equal(
    effect.material.uniforms.uTime.value,
    effect.simTime
);

assert.match(
    effect.material.fragmentShader,
    /\bvoid\s+main\s*\(\s*\)/
);

assert.equal(
    effect.material.side,
    THREE.DoubleSide
);

    for (const key of Object.keys(attributes)) {
        assert.equal(
            effect.geometry.attributes[key],
            attributes[key]
        );
    }

    assert.equal(
        effect.material.depthWrite,
        false
    );

    assert.equal(
    effect.material.blending,
    THREE.NormalBlending
);

    effect.dispose();
});

// CASE 12
test('fire: cung seed cho ket qua lap lai', () => {
    const first = setup({ seed: 42 });
    const second = setup({ seed: 42 });

    first.step(0.5);
    second.step(0.5);

    for (const key of Object.keys(
        first.effect.pool.arrays
    )) {
        assert.deepEqual(
            first.effect.pool.arrays[key],
            second.effect.pool.arrays[key]
        );
    }

    first.effect.reset({ seed: 43 });

    first.step(0.5);

    assert.notDeepEqual(
        first.effect.pool.arrays.x,
        second.effect.pool.arrays.x
    );

    first.effect.dispose();
    second.effect.dispose();
});

// CASE 13
test('fire: reset xoa hat, thong ke va ngan sach le', () => {
    const { effect, step } = setup({
        capacity: 1,
    });

    step(0.5);

    assert.ok(
        effect.getStats().droppedBirths > 0
    );

    effect.reset({ seed: 42 });

    assert.deepEqual(
        effect.getStats(),
        {
            alive: 0,
            capacity: 1,
            droppedBirths: 0,
        }
    );

    assert.equal(
        effect.geometry.instanceCount,
        0
    );

    assert.equal(effect.simTime, 0);
    assert.ok(effect.anchorPositions.every(value => value === 0));
    assert.ok(effect.positions.every(value => value === 0));
    assert.ok(effect.drifts.every(value => value === 0));

    step(0.04);

    effect.reset();

    step(0.04);

    assert.equal(
        effect.getStats().alive,
        0
    );

    effect.dispose();
});

// CASE 14
test('fire: dispose lap khong huy tai nguyen khac', () => {
    const {
        effect,
        scene,
        step,
    } = setup();

    const other = new THREE.Object3D();

    scene.add(other);

    let geometryDisposals = 0;
    let materialDisposals = 0;

    effect.geometry.addEventListener(
        'dispose',
        () => geometryDisposals++
    );

    effect.material.addEventListener(
        'dispose',
        () => materialDisposals++
    );

    step(0.5);

    effect.dispose();
    effect.dispose();

    effect.sync();

    step(0.5);

    assert.deepEqual(
        scene.children,
        [other]
    );

    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
});

// CASE 15
test('fire: tu choi tham so khong hop le', () => {
    const {
        effect,
        snapshot,
        step,
    } = setup();

    step(0.5);

    const before =
        effect.getStats();

    const context = {
        snapshot,
        simTime: snapshot.simTime,
        sources: [],
        wind: new WindField(),
    };

    for (const dt of [-1, NaN, Infinity]) {
        assert.throws(
            () => effect.step(dt, context),
            RangeError
        );
    }

    assert.throws(
        () => effect.step(0.1, {
            ...context,
            simTime: 100,
        }),
        /Simulation time mismatch/
    );

    assert.throws(
        () => effect.reset({ seed: -1 }),
        RangeError
    );

    assert.throws(
        () => effect.sync(1),
        RangeError
    );

    assert.deepEqual(
        effect.getStats(),
        before
    );

    for (const parameters of [
        { lifetimeMin: 0 },
        { initialSize: -1 },
        { riseSpeed: NaN },
        { maxRatePerM2: -1 },
    ]) {
        assert.throws(
            () => new FireEffect({
                scene: new THREE.Scene(),
                parameters,
            }),
            RangeError
        );
    }

    effect.dispose();
});

test('fire: thu hoi hat khi diem neo tren fine mask bien mat', async () => {
    const { CurvedPaper } = await import('../src/scene/CurvedPaper.js');
    const { effect, snapshot } = setup({ capacity: 2 });

    try {
        const sheet = new CurvedPaper(snapshot.surface);
        const wind = new WindField({ speed: 0, seed: 42 });
        const subdivision = 8;
        const cols = snapshot.surface.cols * subdivision;
        const rows = snapshot.surface.rows * subdivision;
        const data = new Uint8Array(cols * rows).fill(255);

        snapshot.fineMask = { subdivision, cols, rows, data };
        snapshot.revision = 0;

        for (const cell of snapshot.cells) {
            cell.fuel = 1;
            cell.char = 0;
            cell.heat = 0;
        }

        function advance(dt) {
            snapshot.simTime += dt;

            effect.step(dt, {
                snapshot,
                simTime: snapshot.simTime,
                sources: sheet.createSources(snapshot),
                surface: sheet,
                wind,
            });

            effect.sync(0);
        }

        advance(1 / 6);

        assert.equal(effect.getStats().alive, 2);
        assert.equal(effect.geometry.instanceCount, 2);

        const slots = [];
        effect.pool.forEachAlive(id => slots.push(id));

        const pixel = id =>
            Math.min(rows - 1, Math.floor(
                effect.anchorsUV[id * 2 + 1] * rows
            )) * cols +
            Math.min(cols - 1, Math.floor(
                effect.anchorsUV[id * 2] * cols
            ));

        const first = pixel(slots[0]);
        const second = pixel(slots[1]);

        assert.notEqual(first, second);

        // Tat nguon lua nhung o nhiet van con vat lieu.
        const cell = snapshot.cells[0];
        cell.phase = 'smoldering';
        cell.fireIntensity = 0;
        cell.frontIntensity = 0;

        // Xoa vat lieu tai diem neo cua hat thu nhat.
        data[first] = 0;
        cell.coverage = 63 / 64;
        snapshot.revision++;

        advance(1 / 60);

        const survivors = [];
        effect.pool.forEachAlive(id => survivors.push(id));

        assert.deepEqual(survivors, [slots[1]]);
        assert.equal(effect.geometry.instanceCount, 1);

        // Xoa vat lieu tai diem neo cua hat con lai.
        data[second] = 0;
        cell.coverage = 62 / 64;
        snapshot.revision++;

        advance(1 / 60);

        assert.equal(effect.getStats().alive, 0);
        assert.equal(effect.geometry.instanceCount, 0);
    } finally {
        effect.dispose();
    }
});
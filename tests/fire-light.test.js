import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { FireLight } from '../src/effects/FireLight.js';

function near(actual, expected, epsilon = 1e-6) {
    assert.ok(
        Math.abs(actual - expected) <= epsilon,
        `Expected ${expected}, received ${actual}`
    );
}

function makeCell(overrides = {}) {
    return {
        id: 0,
        coverage: 1,
        phase: 'flaming',
        fireIntensity: 1,
        glowIntensity: 0,
        ...overrides,
    };
}

function makeSource(cell, overrides = {}) {
    return {
        cellId: cell.id,
        position: { x: 0, y: 0.035, z: 0 },
        normal: { x: 0, y: 1, z: 0 },
        areaM2: 0.01,
        coverage: cell.coverage,
        fireIntensity: cell.fireIntensity,
        glowIntensity: cell.glowIntensity,
        ...overrides,
    };
}

function setup(t, parameters = {}) {
    const scene = new THREE.Scene();

    const effect = new FireLight({
        scene,
        parameters: {
            flickerStrength: 0,
            ...parameters,
        },
    });

    t.after(() => effect.dispose());

    return {
        scene,
        effect,
        light: effect.light,
    };
}

// Case 1
test('fire light: khoi tao dung va khong bat shadow', t => {
    const { scene, light } = setup(t);

    assert.equal(light.isPointLight, true);
    assert.equal(light.intensity, 0);
    assert.equal(light.castShadow, false);
    assert.equal(light.parent, scene);
});

// Case 2
test('fire light: giay lanh khong phat sang', t => {
    const { effect, light } = setup(t);

    const cell = makeCell({
        phase: 'unburned',
        fireIntensity: 0,
        glowIntensity: 0,
    });

    effect.sync(
        { simTime: 0, cells: [cell] },
        [makeSource(cell)]
    );

    assert.equal(light.intensity, 0);
});

// Case 3
test('fire light: dung area x coverage x intensity', t => {
    const { effect, light } = setup(t);

    const cell = makeCell({
        coverage: 0.5,
        fireIntensity: 0.8,
        glowIntensity: 0.4,
    });

    const source = makeSource(cell);

    effect.sync(
        { simTime: 1, cells: [cell] },
        [source]
    );

    const expected =
        0.01 * 0.5 *
        (0.8 + 0.4 * 0.35) * 120;

    near(light.intensity, expected);
});

// Case 4
test('fire light: vi tri dung theo trong so', t => {
    const { effect, light } = setup(t);

    const cells = [
        makeCell({
            id: 0,
            fireIntensity: 1,
        }),
        makeCell({
            id: 1,
            fireIntensity: 0.5,
        }),
    ];

    const sources = [
        makeSource(cells[0], {
            position: {
                x: -0.1, y: 0.035, z: 0,
            },
        }),
        makeSource(cells[1], {
            position: {
                x: 0.1, y: 0.035, z: 0,
            },
        }),
    ];

    effect.sync(
        { simTime: 1, cells },
        sources
    );

    near(light.position.x, -0.1 / 3);
    near(light.position.y, 0.08);
    near(light.position.z, 0);
});

// Case 5
test('fire light: gone khong phat sang', t => {
    const { effect, light } = setup(t);

    const oldCell = makeCell();
    const oldSource = makeSource(oldCell);

    const goneCell = makeCell({
        coverage: 0,
        phase: 'gone',
        fireIntensity: 0,
        glowIntensity: 0,
    });

    effect.sync(
        { simTime: 1, cells: [goneCell] },
        [oldSource]
    );

    assert.equal(light.intensity, 0);
});

// Case 6
test('fire light: than nong van phat sang', t => {
    const { effect, light } = setup(t);

    const cell = makeCell({
        phase: 'smoldering',
        fireIntensity: 0,
        glowIntensity: 0.6,
    });

    effect.sync(
        { simTime: 1, cells: [cell] },
        [makeSource(cell)]
    );

    near(
        light.intensity,
        0.01 * 0.6 * 0.35 * 120
    );

    assert.ok(light.intensity > 0);

    cell.glowIntensity = 0.2;

    effect.sync(
        { simTime: 2, cells: [cell] },
        [makeSource(cell)]
    );

    near(
        light.intensity,
        0.01 * 0.2 * 0.35 * 120
    );

    effect.sync(
        { simTime: 3, cells: [cell] },
        []
    );

    assert.equal(light.intensity, 0);
});

// Case 7
test('fire light: khong vuot gioi han do sang', t => {
    const { effect, light } = setup(t, {
        maxIntensity: 0.5,
        intensityScale: 10000,
    });

    const cell = makeCell();

    effect.sync(
        { simTime: 1, cells: [cell] },
        [makeSource(cell)]
    );

    assert.equal(light.intensity, 0.5);
});

// Case 8
test('fire light: cung simTime cho cung do sang', t => {
    const { effect, light } = setup(t, {
        flickerStrength: 0.08,
    });

    const cell = makeCell();

    const snapshot = {
        simTime: 2.5,
        cells: [cell],
    };

    const sources = [makeSource(cell)];

    effect.sync(snapshot, sources);

    const before = light.intensity;
    const position = light.position.toArray();

    for (let i = 0; i < 20; i++) {
        effect.sync(snapshot, sources);

        assert.equal(light.intensity, before);

        assert.deepEqual(
            light.position.toArray(),
            position
        );
    }
});

// Case 9
test('fire light: reset tat anh sang', t => {
    const { effect, light } = setup(t);

    const cell = makeCell();

    effect.sync(
        { simTime: 1, cells: [cell] },
        [makeSource(cell)]
    );

    assert.ok(light.intensity > 0);

    effect.reset();

    assert.equal(light.intensity, 0);

    assert.deepEqual(
        light.position.toArray(),
        [0, 0, 0]
    );
});

// Case 10
test('fire light: dispose an toan va lap lai', t => {
    const { effect, scene, light } = setup(t);

    const other = new THREE.Object3D();

    scene.add(other);

    effect.dispose();
    effect.dispose();

    assert.equal(light.parent, null);
    assert.equal(other.parent, scene);

    assert.doesNotThrow(() => {
        effect.reset();

        effect.sync(
            { simTime: 0, cells: [] },
            []
        );
    });
});

// Case 11
test('fire light: tu choi tham so sai', t => {
    const { effect, scene } = setup(t);

    for (const parameters of [
        { maxIntensity: -1 },
        { intensityScale: NaN },
        { distance: -1 },
        { heightOffset: Infinity },
        { flickerStrength: 1.5 },
    ]) {
        assert.throws(
            () => new FireLight({
                scene,
                parameters,
            }),
            RangeError
        );
    }

    assert.throws(
        () => effect.sync(
            { simTime: NaN, cells: [] },
            []
        ),
        RangeError
    );
});

// Case 12
test('fire light: khong tang theo do min luoi', t => {
    const { effect, light } = setup(t);

    const totalArea = 0.02;

    const results = [];

    for (const count of [4, 16, 64]) {
        const cells = Array.from(
            { length: count },
            (_, id) => makeCell({
                id,
                coverage: 0.8,
                fireIntensity: 0.5,
                glowIntensity: 0.4,
            })
        );

        const sources = cells.map(cell =>
            makeSource(cell, {
                areaM2: totalArea / count,
            })
        );

        effect.sync(
            { simTime: 1, cells },
            sources
        );

        results.push(light.intensity);
    }

    near(results[0], results[1]);
    near(results[1], results[2]);
});
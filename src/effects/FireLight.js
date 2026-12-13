import * as THREE from 'three';

import {
    isMaterialPresent
} from '../shared/paperRules.js';

const DEFAULT_PARAMETERS = Object.freeze({
    maxIntensity: 3.0,
    intensityScale: 120,
    distance: 0.45,
    decay: 2,
    heightOffset: 0.045,
    flickerStrength: 0.08,
});

export class FireLight {
    constructor({
        scene,
        parameters = {},
    }) {
        if (!scene?.isScene) {
            throw new TypeError(
                'FireLight can THREE.Scene'
            );
        }

        const settings = {
            ...DEFAULT_PARAMETERS,
            ...parameters,
        };

        if (
            !Object.values(settings).every(
                value =>
                    Number.isFinite(value) &&
                    value >= 0
            ) ||
            settings.flickerStrength > 1
        ) {
            throw new RangeError(
                'Tham so anh sang khong hop le'
            );
        }

        this.scene = scene;
        this.parameters = Object.freeze(settings);
        this.disposed = false;

        // A single shared light for all active burn regions.
        this.light = new THREE.PointLight(
            0xff7025,
            0,
            settings.distance,
            settings.decay
        );

        this.light.castShadow = false;

        this.scene.add(this.light);

        this.reset();
    }

    // Read the current simulation without modifying it.
    sync(snapshot, sources) {
        if (this.disposed) return;

        if (!Number.isFinite(snapshot.simTime)) {
            throw new RangeError(
                'simTime khong hop le'
            );
        }

        let totalWeight = 0;

        let weightedX = 0;
        let weightedY = 0;
        let weightedZ = 0;

        for (const source of sources) {
            const cell =
                snapshot.cells[source.cellId];

            if (
                !cell ||
                !isMaterialPresent(cell) ||
                cell.phase === 'gone'
            ) {
                continue;
            }

            // Flame is brighter than residual glowing char.
            const strength =
                cell.fireIntensity +
                cell.glowIntensity * 0.35;

            const weight =
                source.areaM2 *
                cell.coverage *
                strength;

            if (weight <= 0) {
                continue;
            }

            totalWeight += weight;

            weightedX +=
                source.position.x * weight;

            weightedY +=
                source.position.y * weight;

            weightedZ +=
                source.position.z * weight;
        }

        // No active flame or glow.
        if (totalWeight <= 0) {
            this.reset();
            return;
        }

        const p = this.parameters;

        this.light.position.set(
            weightedX / totalWeight,

            weightedY / totalWeight
                + p.heightOffset,

            weightedZ / totalWeight
        );

        // Deterministic flicker based on simulation time.
        const t = snapshot.simTime;

        const flicker =
            1 + p.flickerStrength * (
                Math.sin(t * 17) * 0.6 +
                Math.sin(t * 31) * 0.4
            );

        this.light.intensity = Math.min(
            p.maxIntensity,

            totalWeight *
            p.intensityScale *
            flicker
        );
    }

    reset() {
        if (this.disposed) return;

        this.light.intensity = 0;
        this.light.position.set(0, 0, 0);
    }

    dispose() {
        if (this.disposed) return;

        this.scene.remove(this.light);

        this.light.dispose();

        this.disposed = true;
    }
}
import { EmberEffect } from '../effects/EmberEffect.js';
import { FireEffect } from '../effects/FireEffect.js';
import { SmokeEffect } from '../effects/SmokeEffect.js';

// Chỉ ba hệ hạt cần tạo lại khi đổi giới hạn. Đèn thuộc vòng đời của cảnh.
export function createParticleEffects(scene, preset, seed) {
  return {
    fire: new FireEffect({ scene, seed, capacity: preset.fire,
      parameters: { maxRatePerM2: preset.fireRate } }),
    smoke: new SmokeEffect({ scene, seed, capacity: preset.smoke, parameters: {
      maxRatePerM2: preset.smokeRate, opacity: 0.08, initialSize: 0.03, growthRate: 0.02,
      lifetimeMin: 1.8, lifetimeMax: 2.8,
    } }),
    embers: new EmberEffect({ scene, seed, capacity: preset.embers,
      parameters: { maxRatePerM2: 20000 } }),
  };
}

import { EmberEffect } from '../effects/EmberEffect.js';
import { FireEffect } from '../effects/FireEffect.js';
import { SmokeEffect } from '../effects/SmokeEffect.js';

// Chỉ ba hệ hạt cần tạo lại khi đổi giới hạn. Đèn thuộc vòng đời của cảnh.
export function createParticleEffects(scene, preset, seed) {
  return {
    fire: new FireEffect({ scene, seed, capacity: preset.fire,
      parameters: { maxRatePerM2: preset.fireRate } }),
    smoke: new SmokeEffect({ scene, seed, capacity: preset.smoke, parameters: {
      maxRatePerM2: preset.smokeRate, opacity: 0.065, initialSize: 0.012, growthRate: 0.007,
      riseSpeed: 0.024, lifetimeMin: 4.5, lifetimeMax: 5.5,
    } }),
    embers: new EmberEffect({ scene, seed, capacity: preset.embers,
      parameters: { maxRatePerM2: 20000 } }),
  };
}

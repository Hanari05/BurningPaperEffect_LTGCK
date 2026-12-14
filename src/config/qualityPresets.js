export const DEFAULT_QUALITY = 'balanced';

// Capacity cố định khi tạo effect; đổi preset sẽ tạo lại pool trong cùng cảnh.
export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({ pixelRatio: 1, fire: 128, fireRate: 40000, smoke: 512, smokeRate: 18000, embers: 32 }),
  balanced: Object.freeze({ pixelRatio: 1.5, fire: 384, fireRate: 100000, smoke: 1024, smokeRate: 36000, embers: 64 }),
  high: Object.freeze({ pixelRatio: 2, fire: 512, fireRate: 100000, smoke: 1536, smokeRate: 50000, embers: 128 }),
});

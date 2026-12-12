export const DEFAULT_QUALITY = 'balanced';

// Capacity cố định khi tạo effect; đổi preset sẽ tạo lại pool trong cùng cảnh.
export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({ pixelRatio: 1, fire: 48, smoke: 256, embers: 32 }),
  balanced: Object.freeze({ pixelRatio: 1.5, fire: 96, smoke: 1024, embers: 64 }),
  high: Object.freeze({ pixelRatio: 2, fire: 160, smoke: 1536, embers: 128 }),
});

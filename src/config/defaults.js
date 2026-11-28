export const CONTRACT_VERSION = '1.0.0';

export const DEFAULT_SURFACE = Object.freeze({
  id: 'log-top', length: 2.4, width: 0.8, topY: 0.5, cols: 32, rows: 16,
});

export const DEFAULT_RUNTIME = Object.freeze({
  fixedDt: 1 / 60, maxWallDt: 0.1, maxSubsteps: 8,
  paused: false, timeScale: 1, seed: 2026,
});

export const DEFAULT_WIND = Object.freeze({
  speed: 0.6, angleDeg: 0, gustStrength: 0,
});

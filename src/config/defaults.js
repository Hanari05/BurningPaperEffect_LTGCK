export const CONTRACT_VERSION = '2.0.0';
export const DEFAULT_SURFACE = Object.freeze({
  id: 'paper-sheet', length: 0.297, width: 0.21, height: 0.035, cols: 64, rows: 48,
});
export const DEFAULT_RUNTIME = Object.freeze({
  fixedDt: 1 / 60, maxWallDt: 0.1, maxSubsteps: 8,
  paused: false, timeScale: 1, seed: 2026,
});
export const DEFAULT_WIND = Object.freeze({ speed: 0.05, angleDeg: 0, gustStrength: 0 });

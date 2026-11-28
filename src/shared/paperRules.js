// TV1 điều phối; CPU picking và shader phải cùng quy tắc mask.
export const COVERAGE_CUTOFF_BYTE = 2;
export const MATERIAL_EPSILON = 1e-6;
export const coverageByte = value => Math.round(value * 255);
export const isMaterialPresent = cell => coverageByte(cell.coverage) > COVERAGE_CUTOFF_BYTE;
export const canIgniteCell = cell => isMaterialPresent(cell)
  && cell.fuel + cell.char > MATERIAL_EPSILON;

export function cellIdAtUV(surface, u, v) {
  if (![u, v].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
    throw new RangeError('u và v phải thuộc [0, 1]');
  }
  return Math.min(surface.rows - 1, Math.floor(v * surface.rows)) * surface.cols
    + Math.min(surface.cols - 1, Math.floor(u * surface.cols));
}

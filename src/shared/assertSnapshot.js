import { CONTRACT_VERSION } from '../config/defaults.js';
import { BURN_PHASES, INTENSITY_FIELDS } from './contracts.js';

const close = (a, b) => Math.abs(a - b) <= 1e-6;
function check(condition, message) {
  if (!condition) throw new TypeError(`Snapshot không hợp lệ: ${message}`);
}
function nonnegative(value, name) {
  check(Number.isFinite(value) && value >= 0, `${name} phải hữu hạn và >= 0`);
}
function unit(value, name) {
  check(Number.isFinite(value) && value >= 0 && value <= 1, `${name} phải thuộc [0, 1]`);
}

/** Chỉ chạy khi phát triển/kiểm thử; không duyệt lại toàn bộ lưới mỗi khung hình sản phẩm. */
export function assertSnapshot(snapshot) {
  check(snapshot && typeof snapshot === 'object', 'thiếu đối tượng');
  check(snapshot.contractVersion === CONTRACT_VERSION, 'khác contractVersion');
  check(Number.isInteger(snapshot.seed) && snapshot.seed >= 0 && snapshot.seed <= 0xffffffff,
    'seed phải là số nguyên uint32');
  check(Number.isInteger(snapshot.revision) && snapshot.revision >= 0, 'revision');
  nonnegative(snapshot.simTime, 'simTime');
  const surface = snapshot.surface;
  check(surface && typeof surface === 'object', 'thiếu surface');
  check(surface.id === 'log-top', 'surface.id');
  for (const key of ['length', 'width', 'topY']) {
    check(Number.isFinite(surface[key]) && surface[key] > 0, `surface.${key} phải > 0`);
  }
  for (const key of ['cols', 'rows']) {
    check(Number.isInteger(surface[key]) && surface[key] > 0, `surface.${key} phải nguyên dương`);
  }
  check(Array.isArray(snapshot.cells), 'cells phải là mảng');
  check(snapshot.cells.length === surface.cols * surface.rows, 'số phần tử cells');
  snapshot.cells.forEach((cell, id) => {
    check(cell && typeof cell === 'object', `thiếu cell ${id}`);
    check(cell.id === id, `cell.id tại vị trí ${id}`);
    const col = id % surface.cols;
    const row = Math.floor(id / surface.cols);
    check(Number.isFinite(cell.u) && close(cell.u, (col + 0.5) / surface.cols), `cell ${id}: u`);
    check(Number.isFinite(cell.v) && close(cell.v, (row + 0.5) / surface.rows), `cell ${id}: v`);
    for (const key of ['heat', 'fuel', 'char', 'ash', ...INTENSITY_FIELDS]) unit(cell[key], `cell ${id}.${key}`);
    check(cell.fuel + cell.char + cell.ash <= 1 + 1e-6, `cell ${id}: tổng vật liệu vượt 1`);
    check(BURN_PHASES.includes(cell.phase), `cell ${id}: phase`);
  });
  return snapshot;
}

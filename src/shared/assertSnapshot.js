import { CONTRACT_VERSION } from '../config/defaults.js';
import { BURN_PHASES, INTENSITY_FIELDS } from './contracts.js';
import { isMaterialPresent } from './paperRules.js';

const close = (a, b) => Math.abs(a - b) <= 1e-6;
function check(condition, message) {
  if (!condition) throw new TypeError(`Snapshot không hợp lệ: ${message}`);
}
function unit(value, name) {
  check(Number.isFinite(value) && value >= 0 && value <= 1, `${name} phải thuộc [0, 1]`);
}

/**
 * Khôi phục fineMask.data về Uint8Array sau khi đọc snapshot từ JSON (mảng số hoặc object chỉ số).
 * @param {import('./contracts.js').SimulationSnapshot} snapshot
 */
export function hydrateSnapshotFineMask(snapshot) {
  const fm = snapshot?.fineMask;
  if (!fm || typeof fm !== 'object' || fm.data instanceof Uint8Array) return snapshot;
  const data = fm.data;
  check(data && typeof data === 'object', 'fineMask.data JSON phải là mảng hoặc object chỉ số');
  const length = Array.isArray(data) ? data.length : Object.keys(data).length;
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    check(Object.hasOwn(data, i), `fineMask.data JSON thiếu phần tử tại chỉ số ${i}`);
    const value = data[i];
    // Kiểm tra trước khi ghi vì Uint8Array có thể biến -1 thành 255 hoặc 256 thành 0.
    check(value === 0 || value === 255, `fineMask.data[${i}] chỉ được chứa 0 hoặc 255`);
    bytes[i] = value;
  }
  fm.data = bytes;
  return snapshot;
}

export function assertSnapshot(snapshot) {
  check(snapshot && typeof snapshot === 'object', 'thiếu đối tượng');
  check(snapshot.contractVersion === CONTRACT_VERSION, 'khác contractVersion');
  check(Number.isInteger(snapshot.seed) && snapshot.seed >= 0 && snapshot.seed <= 0xffffffff, 'seed uint32');
  check(Number.isInteger(snapshot.revision) && snapshot.revision >= 0, 'revision');
  check(Number.isFinite(snapshot.simTime) && snapshot.simTime >= 0, 'simTime');
  const s = snapshot.surface;
  check(s && s.id === 'paper-sheet', 'surface.id');
  for (const key of ['length', 'width', 'height']) check(Number.isFinite(s[key]) && s[key] > 0, `surface.${key}`);
  for (const key of ['cols', 'rows']) check(Number.isInteger(s[key]) && s[key] > 0, `surface.${key}`);
  check(Array.isArray(snapshot.cells) && snapshot.cells.length === s.cols * s.rows, 'số ô');
  snapshot.cells.forEach((cell, id) => {
    check(cell && cell.id === id, `cell.id ${id}`);
    check(Number.isFinite(cell.u) && close(cell.u, ((id % s.cols) + 0.5) / s.cols), `cell ${id}: u`);
    check(Number.isFinite(cell.v) && close(cell.v, (Math.floor(id / s.cols) + 0.5) / s.rows), `cell ${id}: v`);
    for (const key of ['heat', 'fuel', 'char', 'ash', 'coverage', 'frontIntensity', ...INTENSITY_FIELDS]) {
      unit(cell[key], `cell ${id}.${key}`);
    }
    check(cell.fuel + cell.char + cell.ash <= 1 + 1e-6, `cell ${id}: tổng vật liệu`);
    check(BURN_PHASES.includes(cell.phase), `cell ${id}: phase`);
    if (!isMaterialPresent(cell)) {
      check(cell.coverage === 0 && cell.phase === 'gone', `cell ${id}: chuẩn hóa lỗ thủng về gone/coverage=0`);
      for (const key of ['heat', 'fuel', 'char', 'ash', 'frontIntensity', ...INTENSITY_FIELDS]) {
        check(cell[key] === 0, `cell ${id}: lỗ thủng còn ${key}`);
      }
    } else {
      check(cell.phase !== 'gone', `cell ${id}: gone nhưng còn giấy`);
    }
    if (cell.phase === 'smoldering') check(cell.fireIntensity === 0, `cell ${id}: âm ỉ còn ngọn lửa`);
    if (cell.phase === 'spent') {
      check(cell.frontIntensity === 0 && INTENSITY_FIELDS.every(key => cell[key] === 0), `cell ${id}: spent còn phát hiệu ứng`);
    }
    if (cell.fireIntensity > 0) check(cell.frontIntensity > 0, `cell ${id}: lửa không thuộc vùng biên cháy`);
  });

  if (snapshot.fineMask !== undefined) {
    const fm = snapshot.fineMask;
    check(fm && typeof fm === 'object' && !Array.isArray(fm), 'fineMask phải là đối tượng');
    check(Number.isInteger(fm.subdivision) && fm.subdivision >= 1 && fm.subdivision <= 8, 'fineMask.subdivision phải thuộc [1, 8]');
    check(fm.cols === s.cols * fm.subdivision && fm.rows === s.rows * fm.subdivision, 'fineMask.cols/rows không khớp lưới nhiệt');
    check(fm.data instanceof Uint8Array && fm.data.length === fm.cols * fm.rows, 'fineMask.data phải là Uint8Array đúng kích thước');
    for (let i = 0; i < fm.data.length; i += 1) {
      const byte = fm.data[i];
      check(byte === 0 || byte === 255, `fineMask.data[${i}] chỉ được chứa 0 hoặc 255`);
    }
  }
  return snapshot;
}

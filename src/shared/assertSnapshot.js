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
  return snapshot;
}

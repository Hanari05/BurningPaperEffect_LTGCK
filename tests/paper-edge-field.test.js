import test from 'node:test';
import assert from 'node:assert/strict';
import { PaperEdgeField } from '../src/scene/PaperEdgeField.js';
import { PaperMask } from '../src/scene/PaperMask.js';

function setup(cols = 15, rows = 11) {
  const mask = { cols, rows, data: new Uint8Array(cols * rows).fill(255) };
  return { mask, field: new PaperEdgeField(cols, rows) };
}

test('The sheet border does not glow. A stationary mask needs no upload.', () => {
  const { mask, field } = setup();
  assert.equal(field.sync(mask), false);
  assert.ok(field.distance(0, 0) > 3.5);
  mask.data[0] = 0;
  assert.equal(field.sync(mask), true);
  assert.equal(field.sync(mask), false);
  assert.ok(field.distance(0, 0) < 0);
  assert.ok(field.distance(1, 0) > 3.5);
});

test('The filtered outline crosses a straight cut within a fraction of a texel', () => {
  const { mask, field } = setup(32, 16);
  for (let i = 0; i < mask.data.length; i++) if (i % 32 < 16) mask.data[i] = 0;
  field.sync(mask);
  for (let y = 0; y <= 16; y++) {
    assert.ok(field.distance(0.5 - 0.2 / 32, y / 16) < 0);
    assert.ok(field.distance(0.5 + 0.2 / 32, y / 16) > 0);
  }
});

test('Incremental updates match a fresh field after burn, depletion and reset', () => {
  const { mask, field } = setup();
  for (const value of [0, 255]) {
    for (let i = 0; i < mask.data.length; i += 13) {
      mask.data.fill(value, i, i + 13);
      field.sync(mask);
      const fresh = new PaperEdgeField(mask.cols, mask.rows);
      fresh.sync(mask);
      assert.deepEqual(field.data, fresh.data);
    }
    assert.ok(field.data.every(d => value ? d === 255 : d === 1));
  }
});

test('Picking rejects both the original holes and a visually removed fragment', () => {
  const { mask, field } = setup();
  const snapshot = { surface: { cols: 1, rows: 1 }, cells: [{ coverage: 1, phase: 'unburned', fuel: 1 }], fineMask: mask };
  const picking = new PaperMask(snapshot, field);
  mask.data.fill(0);
  const center = Math.floor(mask.data.length / 2);
  mask.data[center] = 255;
  field.sync(mask);
  assert.equal(picking.sample(0.5, 0.5).present, false);
  mask.data.fill(255);
  mask.data[center] = 0;
  field.sync(mask);
  assert.equal(picking.sample(0.5, 0.5).present, false);
  assert.equal(picking.sample(0.1, 0.1).present, true);
});

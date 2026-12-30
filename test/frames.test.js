import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crispSize, cutSheet, flatten, placeOnCanvas, previewHtml } from '../src/index.js';

test('a sheet is cut left to right and then top to bottom', () => {
  const cells = ['#000001', '#000002', '#000003', '#000004'];
  const sheet = { width: 2, height: 2, cells };
  assert.deepEqual(
    cutSheet(sheet, { width: 1 }).flatMap((frame) => frame.cells),
    cells,
  );
  assert.equal(cutSheet(sheet, { width: 1, count: 3 }).length, 3);
  assert.throws(() => cutSheet(sheet, { width: 3 }), /does not divide/);
});

test('the crisp size is the next one that divides 512', () => {
  assert.deepEqual(
    [16, 17, 48, 64, 65].map((width) => crispSize(width)),
    [16, 32, 64, 64, 128],
  );
  assert.throws(() => crispSize(513), /larger than/);
});

test('a frame is placed in the middle of the canvas', () => {
  const placed = placeOnCanvas({ width: 2, height: 1, cells: ['#000001', '#000002'] }, 4);
  assert.deepEqual([placed.cells[5], placed.cells[6]], ['#000001', '#000002']);
  assert.equal(placed.cells.filter((cell) => cell !== null).length, 2);
});

test('parts are merged from bottom to top', () => {
  const frame = { width: 1, height: 1, parts: [['#ff0000'], [null], ['#0000ff80']] };
  assert.deepEqual(flatten(frame).cells, ['#7f0080']);
});

test('a preview page does not let its name become HTML', () => {
  const page = previewHtml([{ width: 1, height: 1, cells: ['#000001'] }], { name: '</title><b>' });
  assert.ok(!page.includes('<b>'));
});

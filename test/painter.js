// Paints a .tgs file back into cells without any of the code in src/, so the tests do not trust the encoder.
import { gunzipSync } from 'node:zlib';

/** @typedef {[number, number, number, number] | null} Paint red, green, blue and alpha, each from 0 to 1 */

/**
 * @param {Paint} below
 * @param {[number, number, number, number]} above
 * @returns {Paint}
 */
function blend(below, above) {
  const alpha = above[3];
  if (below === null || alpha > 0.999) {
    return above;
  }
  const total = alpha + below[3] * (1 - alpha);
  const mix = (/** @type {number} */ channel) =>
    (above[channel] * alpha + below[channel] * below[3] * (1 - alpha)) / total;
  return [mix(0), mix(1), mix(2), total];
}

/**
 * The colour in the middle of every cell at one tick.
 * @param {Uint8Array} file
 * @param {number} tick
 * @param {number} size
 */
export function paintTick(file, tick, size) {
  const animation = JSON.parse(gunzipSync(file).toString());
  /** @type {Paint[]} */
  const canvas = new Array(size * size).fill(null);
  for (const layer of animation.layers.toReversed()) {
    if (tick < layer.ip || tick >= layer.op) {
      continue;
    }
    const asset = animation.assets.find((/** @type {any} */ { id }) => id === layer.refId);
    const groups = layer.ty === 0 ? asset.layers[0].shapes : layer.shapes;
    for (const group of groups.toReversed()) {
      paintGroup(canvas, group, layer.ks.p.k, size);
    }
  }
  return canvas;
}

/**
 * @param {Paint[]} canvas
 * @param {any} group
 * @param {number[]} position
 * @param {number} size
 */
function paintGroup(canvas, group, [left, top], size) {
  const cellSize = 512 / size;
  const fill = group.it.find((/** @type {any} */ { ty }) => ty === 'fl');
  const scale = group.it.find((/** @type {any} */ { ty }) => ty === 'tr').s.k[0] / 100;
  const rectangles = group.it.filter((/** @type {any} */ { ty }) => ty === 'rc');
  canvas.forEach((below, index) => {
    const x = ((index % size) + 0.5) * cellSize - left;
    const y = (Math.floor(index / size) + 0.5) * cellSize - top;
    const isInside = rectangles.some(
      (/** @type {any} */ { s, p }) =>
        Math.abs(x - p.k[0] * scale) < (s.k[0] * scale) / 2 &&
        Math.abs(y - p.k[1] * scale) < (s.k[1] * scale) / 2,
    );
    if (isInside) {
      const [red, green, blue] = fill.c.k;
      canvas[index] = blend(below, [red, green, blue, fill.o.k / 100]);
    }
  });
}

/**
 * What a frame should look like.
 * @param {import('../src/index.js').Frame | import('../src/index.js').LayeredFrame} frame
 */
export function paintFrame(frame) {
  /** @type {Paint[]} */
  const canvas = new Array(frame.width * frame.height).fill(null);
  for (const cells of 'parts' in frame ? frame.parts : [frame.cells]) {
    cells.forEach((cell, index) => {
      if (cell !== null) {
        const channel = (/** @type {number} */ start) =>
          parseInt(cell.slice(start, start + 2) || 'ff', 16) / 255;
        canvas[index] = blend(canvas[index], [channel(1), channel(3), channel(5), channel(7)]);
      }
    });
  }
  return canvas;
}

/**
 * How many cells differ by more than rounding explains.
 * @param {Paint[]} actual
 * @param {Paint[]} expected
 */
export function countDifferences(actual, expected) {
  return actual.filter((paint, index) => {
    const other = expected[index];
    if (paint === null || other === null) {
      return paint !== other;
    }
    return paint.some((value, channel) => Math.abs(value - other[channel]) > 0.005);
  }).length;
}

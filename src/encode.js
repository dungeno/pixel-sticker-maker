import { gzipSync } from 'node:zlib';
import { assertFrames, toHolds } from './frames.js';
import { constant, round, toShapeGroups } from './shapes.js';
import { buildTimeline } from './timeline.js';

/** Width and height of every animated Telegram sticker. */
export const CANVAS_SIZE = 512;
export const TICKS_PER_SECOND = 60;
/** Telegram accepts loops of up to 3 seconds. */
export const MAX_TICKS = 3 * TICKS_PER_SECOND;

/**
 * @typedef {object} EncodeOptions
 * @property {number | number[]} [hold] how long a frame stays, in ticks of 1/60 second: one value for all frames, or
 *   one for each
 * @property {string} [name] stored inside the file
 */

/**
 * Turns frames into the bytes of a .tgs file: a gzipped Lottie animation with a vector square for every pixel.
 *
 * It does not enforce Telegram's limits. Pass the result to check() for that.
 * @param {(import('./frames.js').Frame | import('./frames.js').LayeredFrame)[]} frames
 * @param {EncodeOptions} [options]
 * @returns {Buffer}
 */
export function encode(frames, { hold = 4, name = 'sticker' } = {}) {
  assertFrames(frames);
  const holds = toHolds(hold, frames.length);
  const cellSize = CANVAS_SIZE / frames[0].width;
  const startTicks = [0];
  for (const ticks of holds) {
    startTicks.push(startTicks[startTicks.length - 1] + ticks);
  }
  const totalTicks = startTicks[holds.length];
  const { drawings, runs } = buildTimeline(frames, holds);

  const assets = drawings
    .filter((drawing) => drawing.useCount > 1)
    .map((drawing) => ({
      id: drawing.id,
      layers: [
        {
          ...layerBase(1, 0, 0, 0, totalTicks),
          ty: 4,
          shapes: toShapeGroups(drawing, cellSize),
        },
      ],
    }));

  const layers = runs.map(({ drawing, x, y, firstFrame, endFrame }, index) => ({
    ...layerBase(
      index + 1,
      round(x * cellSize),
      round(y * cellSize),
      startTicks[firstFrame],
      startTicks[endFrame],
    ),
    ...(drawing.useCount > 1
      ? { ty: 0, refId: drawing.id, w: CANVAS_SIZE, h: CANVAS_SIZE }
      : { ty: 4, shapes: toShapeGroups(drawing, cellSize) }),
  }));

  const animation = {
    tgs: 1,
    v: '5.5.2',
    fr: TICKS_PER_SECOND,
    ip: 0,
    op: totalTicks,
    w: CANVAS_SIZE,
    h: CANVAS_SIZE,
    nm: name,
    ddd: 0,
    assets,
    layers,
  };
  return gzipSync(JSON.stringify(animation), { level: 9, memLevel: 9 });
}

/**
 * The fields that every Lottie layer has.
 * @param {number} index
 * @param {number} x
 * @param {number} y
 * @param {number} startTick
 * @param {number} endTick
 */
function layerBase(index, x, y, startTick, endTick) {
  return {
    ddd: 0,
    ind: index,
    sr: 1,
    ks: {
      o: constant(100),
      r: constant(0),
      p: constant([x, y, 0]),
      a: constant([0, 0, 0]),
      s: constant([100, 100, 100]),
    },
    ao: 0,
    ip: startTick,
    op: endTick,
    st: 0,
    bm: 0,
  };
}

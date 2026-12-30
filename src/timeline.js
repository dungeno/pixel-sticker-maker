import { isOpaque } from './colour.js';

/** @typedef {import('./frames.js').Cell} Cell */
/** @typedef {import('./frames.js').Frame} Frame */
/** @typedef {import('./frames.js').LayeredFrame} LayeredFrame */

/**
 * A picture that is stored once, however often it is shown.
 * @typedef {Frame & { id: string, useCount: number }} Drawing
 */

/**
 * A drawing that stays in one place from one frame to another.
 * @typedef {object} Run
 * @property {Drawing} drawing
 * @property {number} x
 * @property {number} y
 * @property {number} firstFrame
 * @property {number} endFrame the frame after the last one it is shown in
 * @property {Set<Run>} directlyAbove
 */

/**
 * Splits an animation into drawings and the times and places they are shown.
 * @param {(Frame | LayeredFrame)[]} frames
 * @param {number[]} holds
 * @returns {{ drawings: Drawing[], runs: Run[] }} the runs are ordered from top to bottom
 */
export function buildTimeline(frames, holds) {
  /** @type {Map<string, Drawing>} */
  const drawings = new Map();
  /** @type {Run[]} */
  const runs = [];
  /** @type {Run[]} */
  let previous = [];
  splitIntoParts(frames, holds).forEach((parts, frame) => {
    /** @type {Run[]} */
    const current = [];
    let searchFrom = 0;
    for (const part of parts) {
      const cropped = crop(part, frames[0].width);
      if (cropped === null) {
        continue;
      }
      const drawing = findOrAddDrawing(drawings, cropped.picture);
      const { x, y } = cropped;
      // Only a run that keeps its place among the others goes on, so the stacking of all frames fits in one order.
      const continued = previous.findIndex(
        (run, index) =>
          index >= searchFrom && run.drawing === drawing && run.x === x && run.y === y,
      );
      if (continued >= 0) {
        previous[continued].endFrame = frame + 1;
        current.push(previous[continued]);
        searchFrom = continued + 1;
      } else {
        const run = {
          drawing,
          x,
          y,
          firstFrame: frame,
          endFrame: frame + 1,
          directlyAbove: new Set(),
        };
        drawing.useCount++;
        runs.push(run);
        current.push(run);
      }
    }
    current.slice(1).forEach((run, index) => current[index].directlyAbove.add(run));
    previous = current;
  });
  return { drawings: [...drawings.values()], runs: sortTopToBottom(runs) };
}

/**
 * The parts of every frame, from bottom to top.
 * @param {(Frame | LayeredFrame)[]} frames
 * @param {number[]} holds
 * @returns {Cell[][][]}
 */
function splitIntoParts(frames, holds) {
  const flatFrames = frames.flatMap((frame) => ('parts' in frame ? [] : [frame]));
  if (flatFrames.length !== frames.length) {
    return frames.map((frame) => ('parts' in frame ? frame.parts : [frame.cells]));
  }
  const backdrop = findBackdrop(flatFrames, holds);
  return flatFrames.map((frame) => {
    const changes = frame.cells.map((cell, index) => (cell === backdrop[index] ? null : cell));
    return [backdrop, changes];
  });
}

/**
 * What can stand still behind the whole loop: cells that never change, and for cells that change but are always
 * opaque, the colour they have for the longest time.
 * @param {Frame[]} frames
 * @param {number[]} holds
 * @returns {Cell[]}
 */
function findBackdrop(frames, holds) {
  return frames[0].cells.map((firstCell, index) => {
    /** @type {Map<Cell, number>} */
    const ticksByCell = new Map();
    frames.forEach((frame, frameIndex) => {
      const cell = frame.cells[index];
      ticksByCell.set(cell, (ticksByCell.get(cell) ?? 0) + holds[frameIndex]);
    });
    if (ticksByCell.size === 1) {
      return firstCell;
    }
    if ([...ticksByCell.keys()].some((cell) => cell === null || !isOpaque(cell))) {
      return null;
    }
    return [...ticksByCell].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
  });
}

/**
 * Cuts away the empty space around a part. Returns null when nothing is left.
 * @param {Cell[]} cells
 * @param {number} size
 * @returns {{ x: number, y: number, picture: Frame } | null}
 */
function crop(cells, size) {
  let left = size;
  let top = size;
  let right = -1;
  let bottom = -1;
  cells.forEach((cell, index) => {
    if (cell !== null) {
      left = Math.min(left, index % size);
      right = Math.max(right, index % size);
      top = Math.min(top, Math.floor(index / size));
      bottom = Math.max(bottom, Math.floor(index / size));
    }
  });
  if (right < 0) {
    return null;
  }
  const width = right - left + 1;
  const height = bottom - top + 1;
  const rows = Array.from({ length: height }, (_, row) => {
    const start = (top + row) * size + left;
    return cells.slice(start, start + width);
  });
  return { x: left, y: top, picture: { width, height, cells: rows.flat() } };
}

/**
 * @param {Map<string, Drawing>} drawings
 * @param {Frame} picture
 */
function findOrAddDrawing(drawings, picture) {
  const key = `${picture.width}:${picture.cells.join()}`;
  const known = drawings.get(key);
  if (known !== undefined) {
    return known;
  }
  const drawing = { ...picture, id: `drawing${drawings.size}`, useCount: 0 };
  drawings.set(key, drawing);
  return drawing;
}

/**
 * Depth-first: a run is added after everything that lies above it.
 * @param {Run[]} runs
 */
function sortTopToBottom(runs) {
  /** @type {Set<Run>} */
  const visited = new Set();
  /** @type {Run[]} */
  const sorted = [];
  const visit = (/** @type {Run} */ run) => {
    if (visited.has(run)) {
      return;
    }
    visited.add(run);
    run.directlyAbove.forEach(visit);
    sorted.push(run);
  };
  runs.forEach(visit);
  return sorted;
}

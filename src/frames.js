import { fromChannels, isColour, toChannels } from './colour.js';

/**
 * One pixel: '#rrggbb', '#rrggbbaa', or null for an empty one.
 * @typedef {string | null} Cell
 */

/**
 * A picture, its cells listed row by row from the top left.
 * @typedef {{ width: number, height: number, cells: Cell[] }} Frame
 */

/**
 * A picture made of parts that lie on each other, listed from bottom to top. Every part covers the whole picture.
 * @typedef {{ width: number, height: number, parts: Cell[][] }} LayeredFrame
 */

const CRISP_SIZES = [16, 32, 64, 128, 256, 512];

/**
 * Reads frames typed as text.
 * @param {string[][]} drawings one list of rows per frame
 * @param {Record<string, string>} palette the colour of each character; other characters are empty
 * @returns {Frame[]}
 */
export function framesFromText(drawings, palette) {
  return drawings.map((rows) => {
    const width = Math.max(...rows.map((row) => row.length));
    const cells = rows.flatMap((row) =>
      Array.from(row.padEnd(width), (character) => palette[character] ?? null),
    );
    return { width, height: rows.length, cells };
  });
}

/**
 * Cuts a sprite sheet into frames, left to right and then top to bottom.
 * @param {Frame} picture
 * @param {{ width: number, height?: number, count?: number }} options size of one frame, and how many to take
 * @returns {Frame[]}
 */
export function cutSheet(picture, { width, height = width, count = Infinity }) {
  if (picture.width % width !== 0 || picture.height % height !== 0) {
    throw new Error(
      `A ${picture.width}x${picture.height} sheet does not divide into ${width}x${height} frames`,
    );
  }
  const frames = [];
  for (let top = 0; top < picture.height; top += height) {
    for (let left = 0; left < picture.width && frames.length < count; left += width) {
      const cells = [];
      for (let y = top; y < top + height; y++) {
        const start = y * picture.width + left;
        cells.push(...picture.cells.slice(start, start + width));
      }
      frames.push({ width, height, cells });
    }
  }
  return frames;
}

/**
 * The smallest grid that holds the picture and divides Telegram's 512 pixel canvas without a remainder.
 * On such a grid the edge of a cell never falls between two pixels of the canvas.
 * @param {number} width
 * @param {number} [height]
 */
export function crispSize(width, height = width) {
  const size = CRISP_SIZES.find((candidate) => candidate >= Math.max(width, height));
  if (size === undefined) {
    throw new Error(`${width}x${height} is larger than Telegram's 512x512 canvas`);
  }
  return size;
}

/**
 * Puts a frame in the middle of a larger, empty square.
 * @param {Frame} frame
 * @param {number} [size]
 * @returns {Frame}
 */
export function placeOnCanvas(frame, size = crispSize(frame.width, frame.height)) {
  if (size < Math.max(frame.width, frame.height)) {
    throw new Error(
      `A ${frame.width}x${frame.height} frame does not fit on a ${size}x${size} canvas`,
    );
  }
  const left = Math.floor((size - frame.width) / 2);
  const top = Math.floor((size - frame.height) / 2);
  /** @type {Cell[]} */
  const cells = new Array(size * size).fill(null);
  frame.cells.forEach((cell, index) => {
    const x = left + (index % frame.width);
    const y = top + Math.floor(index / frame.width);
    cells[y * size + x] = cell;
  });
  return { width: size, height: size, cells };
}

/**
 * Paints one colour over another.
 * @param {Cell} below
 * @param {string} above
 */
function blend(below, above) {
  const [red, green, blue, alpha] = toChannels(above);
  if (below === null || alpha === 255) {
    return above;
  }
  const under = toChannels(below);
  const kept = (under[3] / 255) * (1 - alpha / 255);
  const total = alpha / 255 + kept;
  const mixed = [red, green, blue].map((value, channel) =>
    Math.round((value * (alpha / 255) + under[channel] * kept) / total),
  );
  return fromChannels([...mixed, Math.round(total * 255)]);
}

/**
 * Merges the parts of a frame into one picture. A frame without parts comes back as it is.
 * @param {Frame | LayeredFrame} frame
 * @returns {Frame}
 */
export function flatten(frame) {
  if (!('parts' in frame)) {
    return frame;
  }
  /** @type {Cell[]} */
  const cells = new Array(frame.width * frame.height).fill(null);
  for (const part of frame.parts) {
    part.forEach((cell, index) => {
      if (cell !== null) {
        cells[index] = blend(cells[index], cell);
      }
    });
  }
  return { width: frame.width, height: frame.height, cells };
}

/**
 * Throws when the frames cannot become a sticker.
 * @param {(Frame | LayeredFrame)[]} frames
 */
export function assertFrames(frames) {
  if (frames.length === 0) {
    throw new Error('A sticker needs at least one frame');
  }
  const size = frames[0].width;
  if (!Number.isInteger(size) || size < 1 || size > 512) {
    throw new Error('A frame must be 1 to 512 cells wide');
  }
  frames.forEach((frame, index) => {
    if (frame.width !== size || frame.height !== size) {
      throw new Error(
        `Frame ${index} is ${frame.width}x${frame.height}, but all frames must be the same square`,
      );
    }
    for (const cells of 'parts' in frame ? frame.parts : [frame.cells]) {
      if (cells.length !== size * size) {
        throw new Error(`Frame ${index} has ${cells.length} cells instead of ${size * size}`);
      }
      const invalid = cells.find((cell) => cell !== null && !isColour(cell));
      if (invalid !== undefined) {
        throw new Error(`Frame ${index}: "${invalid}" is not a colour like #rrggbb or #rrggbbaa`);
      }
    }
  });
}

/**
 * The time each frame stays, in ticks of 1/60 second.
 * @param {number | number[]} hold
 * @param {number} frameCount
 */
export function toHolds(hold, frameCount) {
  const holds = Array.isArray(hold) ? hold : new Array(frameCount).fill(hold);
  if (holds.length !== frameCount) {
    throw new Error(`There are ${holds.length} hold values for ${frameCount} frames`);
  }
  if (!holds.every((ticks) => Number.isInteger(ticks) && ticks > 0)) {
    throw new Error('A hold must be a whole number of ticks, 1 or more (60 ticks are 1 second)');
  }
  return holds;
}

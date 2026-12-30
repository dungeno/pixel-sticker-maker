import { brightness, isOpaque, toChannels } from './colour.js';
import { coverWithRectangles } from './rectangles.js';

/** @typedef {import('./frames.js').Frame} Frame */

/**
 * A Lottie value that does not change over time.
 * @template Value
 * @param {Value} value
 */
export function constant(value) {
  return { a: 0, k: value };
}

/** @param {number} value */
export function round(value) {
  return Math.round(value * 1000) / 1000;
}

/**
 * Turns a drawing into Lottie shape groups, one for each colour.
 *
 * Two squares that only touch let the background shine through between them when the sticker is shown at a size that
 * splits pixels. Each colour therefore reaches one cell underneath the colours that are painted after it.
 * @param {Frame} drawing
 * @param {number} cellSize size of a cell on the canvas
 */
export function toShapeGroups(drawing, cellSize) {
  const cellsByColour = groupByColour(drawing.cells);
  const colours = [...cellsByColour.keys()].sort(comparePaintOrder);
  /** @type {Map<number, number>} */
  const paintOrder = new Map();
  colours.forEach((colour, order) => {
    if (isOpaque(colour)) {
      cellsByColour.get(colour)?.forEach((index) => paintOrder.set(index, order));
    }
  });

  const groups = colours.map((colour, order) => {
    const ownCells = new Set(cellsByColour.get(colour));
    const isHiddenLater = (/** @type {number} */ index) => (paintOrder.get(index) ?? -1) > order;
    const mayCover = (/** @type {number} */ index) =>
      ownCells.has(index) || (isOpaque(colour) && isHiddenLater(index));
    const covered = new Set([...ownCells].flatMap((index) => neighbours(index, drawing)));
    const rectangles = coverWithRectangles([...covered].filter(mayCover), mayCover, drawing);
    return toGroup(colour, rectangles, cellSize);
  });
  // Lottie lists the topmost group first.
  return groups.reverse();
}

/**
 * @param {import('./frames.js').Cell[]} cells
 * @returns {Map<string, number[]>}
 */
function groupByColour(cells) {
  /** @type {Map<string, number[]>} */
  const groups = new Map();
  cells.forEach((cell, index) => {
    if (cell !== null) {
      groups.set(cell, groups.get(cell) ?? []);
      groups.get(cell)?.push(index);
    }
  });
  return groups;
}

/**
 * See-through colours first, because nothing can hide underneath them, then dark to light: outlines are usually dark
 * and get simpler rectangles when they may run underneath the rest.
 * @param {string} first
 * @param {string} second
 */
function comparePaintOrder(first, second) {
  return (
    Number(isOpaque(first)) - Number(isOpaque(second)) || brightness(first) - brightness(second)
  );
}

/**
 * The cell itself and the cells around it, corners included.
 * @param {number} index
 * @param {{ width: number, height: number }} grid
 */
function neighbours(index, grid) {
  const x = index % grid.width;
  const y = Math.floor(index / grid.width);
  const found = [];
  for (let row = Math.max(0, y - 1); row <= Math.min(grid.height - 1, y + 1); row++) {
    for (let column = Math.max(0, x - 1); column <= Math.min(grid.width - 1, x + 1); column++) {
      found.push(row * grid.width + column);
    }
  }
  return found;
}

/**
 * @param {string} colour
 * @param {import('./rectangles.js').Rectangle[]} rectangles
 * @param {number} cellSize
 */
function toGroup(colour, rectangles, cellSize) {
  const [red, green, blue, alpha] = toChannels(colour);
  const scale = round(cellSize * 100);
  return {
    ty: 'gr',
    it: [
      ...rectangles.map(({ x, y, width, height }) => ({
        ty: 'rc',
        s: constant([width, height]),
        p: constant([x + width / 2, y + height / 2]),
        r: constant(0),
        d: 1,
      })),
      {
        ty: 'fl',
        c: constant([round(red / 255), round(green / 255), round(blue / 255), 1]),
        o: constant(round((alpha / 255) * 100)),
        r: 1,
      },
      {
        ty: 'tr',
        p: constant([0, 0]),
        a: constant([0, 0]),
        s: constant([scale, scale]),
        r: constant(0),
        o: constant(100),
      },
    ],
  };
}

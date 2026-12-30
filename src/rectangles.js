/** @typedef {{ x: number, y: number, width: number, height: number }} Rectangle */

/**
 * Covers cells of a grid with few rectangles.
 * @param {number[]} cells indexes of the cells that must be covered
 * @param {(index: number) => boolean} mayCover whether a rectangle may lie on this cell
 * @param {{ width: number, height: number }} grid
 * @returns {Rectangle[]}
 */
export function coverWithRectangles(cells, mayCover, grid) {
  const uncovered = new Set(cells);
  const rectangles = [];
  for (const index of cells.toSorted((first, second) => first - second)) {
    if (!uncovered.has(index)) {
      continue;
    }
    const x = index % grid.width;
    const y = Math.floor(index / grid.width);
    const wide = trim(growWideFirst(x, y, mayCover, grid), uncovered, grid);
    const tall = trim(growTallFirst(x, y, mayCover, grid), uncovered, grid);
    const wideCount = countCells(wide, uncovered, grid);
    const best = countCells(tall, uncovered, grid) > wideCount ? tall : wide;
    forEachCell(best, grid, (cell) => uncovered.delete(cell));
    rectangles.push(best);
  }
  return rectangles;
}

/**
 * @param {Rectangle} rectangle
 * @param {{ width: number }} grid
 * @param {(index: number) => void} visit
 */
function forEachCell(rectangle, grid, visit) {
  for (let y = rectangle.y; y < rectangle.y + rectangle.height; y++) {
    for (let x = rectangle.x; x < rectangle.x + rectangle.width; x++) {
      visit(y * grid.width + x);
    }
  }
}

/**
 * @param {Rectangle} rectangle
 * @param {Set<number>} wanted
 * @param {{ width: number }} grid
 */
function countCells(rectangle, wanted, grid) {
  let count = 0;
  forEachCell(rectangle, grid, (index) => {
    count += wanted.has(index) ? 1 : 0;
  });
  return count;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {(index: number) => boolean} mayCover
 * @param {{ width: number, height: number }} grid
 * @returns {Rectangle}
 */
function growWideFirst(x, y, mayCover, grid) {
  let width = 1;
  while (x + width < grid.width && mayCover(y * grid.width + x + width)) {
    width++;
  }
  let height = 1;
  while (y + height < grid.height && isRowFree(x, y + height, width, mayCover, grid)) {
    height++;
  }
  return { x, y, width, height };
}

/**
 * @param {number} x
 * @param {number} y
 * @param {(index: number) => boolean} mayCover
 * @param {{ width: number, height: number }} grid
 * @returns {Rectangle}
 */
function growTallFirst(x, y, mayCover, grid) {
  let height = 1;
  while (y + height < grid.height && mayCover((y + height) * grid.width + x)) {
    height++;
  }
  let width = 1;
  while (x + width < grid.width && isColumnFree(x + width, y, height, mayCover, grid)) {
    width++;
  }
  return { x, y, width, height };
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {(index: number) => boolean} mayCover
 * @param {{ width: number }} grid
 */
function isRowFree(x, y, width, mayCover, grid) {
  for (let offset = 0; offset < width; offset++) {
    if (!mayCover(y * grid.width + x + offset)) {
      return false;
    }
  }
  return true;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} height
 * @param {(index: number) => boolean} mayCover
 * @param {{ width: number }} grid
 */
function isColumnFree(x, y, height, mayCover, grid) {
  for (let offset = 0; offset < height; offset++) {
    if (!mayCover((y + offset) * grid.width + x)) {
      return false;
    }
  }
  return true;
}

/**
 * Drops the last columns and rows that hold nothing left to cover.
 * @param {Rectangle} rectangle
 * @param {Set<number>} uncovered
 * @param {{ width: number }} grid
 * @returns {Rectangle}
 */
function trim(rectangle, uncovered, grid) {
  const { x, y } = rectangle;
  let { width, height } = rectangle;
  while (
    width > 1 &&
    countCells({ x: x + width - 1, y, width: 1, height }, uncovered, grid) === 0
  ) {
    width--;
  }
  while (
    height > 1 &&
    countCells({ x, y: y + height - 1, width, height: 1 }, uncovered, grid) === 0
  ) {
    height--;
  }
  return { x, y, width, height };
}

// Draws a steaming cup of tea and saves it as the sprite sheet teacup.png, to try the command line with.
import { writeFileSync } from 'node:fs';
import { writePng } from '../src/index.js';

const SIZE = 32;
const FRAME_COUNT = 16;
const OUTLINE = '#27304a';
const PORCELAIN = { light: '#f7f3e8', shade: '#d5cdb8' };
const STRIPE = { light: '#e4572e', shade: '#b23f1e' };
const STEAM_THREADS = [
  { x: 10, offset: 0 },
  { x: 14, offset: 5 },
  { x: 18, offset: 10 },
];

const sheet = {
  width: SIZE * FRAME_COUNT,
  height: SIZE,
  cells: /** @type {(string | null)[]} */ (new Array(SIZE * SIZE * FRAME_COUNT).fill(null)),
};

/**
 * @param {number} frame
 * @param {number} left
 * @param {number} right
 * @param {number} y
 * @param {string} colour
 */
function drawRow(frame, left, right, y, colour) {
  const start = y * sheet.width + frame * SIZE;
  sheet.cells.fill(colour, start + left, start + right + 1);
}

/** @param {number} frame */
function drawSteam(frame) {
  for (const { x, offset } of STEAM_THREADS) {
    for (let y = 2; y < 12; y++) {
      const isGap = (y + offset + frame) % 8 >= 6;
      if (!isGap) {
        const sway = Math.round(Math.sin(((y + offset) / 8 + frame / FRAME_COUNT) * 2 * Math.PI));
        const alpha = y < 5 ? '66' : y < 8 ? 'aa' : '';
        drawRow(frame, x + sway, x + sway, y, `#9fb6c8${alpha}`);
      }
    }
  }
}

/** @param {number} frame */
function drawCup(frame) {
  drawRow(frame, 6, 22, 13, OUTLINE);
  for (let y = 14; y < 25; y++) {
    const inset = Math.max(0, y - 20);
    const material = y === 17 || y === 18 ? STRIPE : PORCELAIN;
    drawRow(frame, 6 + inset, 22 - inset, y, OUTLINE);
    drawRow(frame, 7 + inset, 21 - inset, y, material.light);
    drawRow(frame, 19 - inset, 21 - inset, y, material.shade);
  }
  drawRow(frame, 11, 17, 25, OUTLINE);

  const glint = frame < FRAME_COUNT / 2 ? 9 : 10;
  drawRow(frame, 7, 21, 14, '#a8622a');
  drawRow(frame, glint, glint + 3, 14, '#cf8a48');

  drawRow(frame, 23, 24, 15, OUTLINE);
  drawRow(frame, 23, 25, 16, OUTLINE);
  drawRow(frame, 23, 24, 16, PORCELAIN.shade);
  for (let y = 17; y < 20; y++) {
    drawRow(frame, 25, 25, y, PORCELAIN.shade);
    drawRow(frame, 26, 26, y, OUTLINE);
  }
  drawRow(frame, 23, 25, 20, OUTLINE);
  drawRow(frame, 23, 24, 20, PORCELAIN.shade);
  drawRow(frame, 23, 24, 21, OUTLINE);
}

/** @param {number} frame */
function drawSaucer(frame) {
  drawRow(frame, 3, 25, 26, OUTLINE);
  drawRow(frame, 3, 25, 27, OUTLINE);
  drawRow(frame, 4, 24, 27, PORCELAIN.light);
  drawRow(frame, 18, 24, 27, PORCELAIN.shade);
  drawRow(frame, 5, 23, 28, OUTLINE);
}

for (let frame = 0; frame < FRAME_COUNT; frame++) {
  drawSteam(frame);
  drawCup(frame);
  drawSaucer(frame);
}
writeFileSync(new URL('teacup.png', import.meta.url), writePng(sheet));

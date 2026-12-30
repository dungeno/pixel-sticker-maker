// Plays a sticker in rlottie and compares every pixel of every tick with the sprite sheet it was made from.
// Usage: node tools/compare.js <player> <sticker.tgs> <sheet.png> <cell size> <hold>. CONTRIBUTING.md has the steps.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { toChannels } from '../src/colour.js';
import { cutSheet, readPng } from '../src/index.js';

const CANVAS_SIZE = 512;
const ALLOWED_ROUNDING = 3;

const [player, stickerPath, sheetPath, cellText, holdText] = process.argv.slice(2);
if (holdText === undefined) {
  throw new Error('Usage: node tools/compare.js <player> <sticker> <sheet> <cell size> <hold>');
}
const cellSize = Number(cellText);
const hold = Number(holdText);
const frames = cutSheet(readPng(readFileSync(sheetPath)), { width: cellSize });
const { status, stdout, stderr } = spawnSync(player, [String(CANVAS_SIZE)], {
  input: gunzipSync(readFileSync(stickerPath)),
  maxBuffer: CANVAS_SIZE * CANVAS_SIZE * 4 * 181,
});
if (status !== 0) {
  throw new Error(`The player failed: ${stderr}`);
}

const bytesPerTick = CANVAS_SIZE * CANVAS_SIZE * 4;
const tickCount = stdout.length / bytesPerTick;
if (tickCount !== frames.length * hold) {
  throw new Error(`The player shows ${tickCount} ticks instead of ${frames.length * hold}`);
}
const zoom = CANVAS_SIZE / cellSize;
let differences = 0;
for (let tick = 0; tick < tickCount; tick++) {
  const expected = frames[Math.floor(tick / hold)].cells.map((cell) => {
    const [red, green, blue, alpha] = cell === null ? [0, 0, 0, 0] : toChannels(cell);
    return [...[blue, green, red].map((value) => (value * alpha) / 255), alpha];
  });
  for (let pixel = 0; pixel < CANVAS_SIZE * CANVAS_SIZE; pixel++) {
    const x = Math.floor((pixel % CANVAS_SIZE) / zoom);
    const y = Math.floor(Math.floor(pixel / CANVAS_SIZE) / zoom);
    const start = tick * bytesPerTick + pixel * 4;
    const isDifferent = expected[y * cellSize + x].some(
      (value, channel) => Math.abs(value - stdout[start + channel]) > ALLOWED_ROUNDING,
    );
    differences += isDifferent ? 1 : 0;
  }
}
console.log(`${tickCount} ticks, ${differences} of ${tickCount * CANVAS_SIZE ** 2} pixels differ`);
process.exitCode = differences === 0 ? 0 : 1;

// Draws a paper boat on the waves out of parts and saves it as boat.tgs. The boat itself is stored once and only moves.
import { writeFileSync } from 'node:fs';
import { check, encode } from '../src/index.js';

const SIZE = 64;
const FRAME_COUNT = 60;
const TICKS_PER_FRAME = 3;
const FULL_TURN = 2 * Math.PI;
const OUTLINE = '#33415c';
const SUN = { x: 45.5, y: 16.5, radius: 8, colour: '#ffc857' };
const WATER = { left: 4, right: 59, bottom: 56, cornerSize: 4 };

/** @typedef {(x: number, y: number) => string | null} Painter */

/**
 * Asks the painter for the colour of every cell.
 * @param {Painter} painter
 */
function paint(painter) {
  return Array.from({ length: SIZE * SIZE }, (_, index) =>
    painter(index % SIZE, Math.floor(index / SIZE)),
  );
}

/** @type {Painter} */
function paintSun(x, y) {
  return Math.hypot(x - SUN.x, y - SUN.y) < SUN.radius ? SUN.colour : null;
}

/**
 * @param {number} drop how far the boat has sunk
 * @returns {Painter}
 */
function boatPainter(drop) {
  return (x, y) => {
    const row = y - drop;
    const fromMiddle = Math.abs(x - 30);
    const isSail = row >= 14 && row <= 30;
    const isHull = row >= 31 && row <= 40;
    const halfWidth = isSail ? row - 14 : 50 - row;
    if (!(isSail || isHull) || fromMiddle > halfWidth) {
      return null;
    }
    if (fromMiddle === halfWidth || row === 31 || row === 40) {
      return OUTLINE;
    }
    return x > 30 ? '#cfd8e6' : '#ffffff';
  };
}

/**
 * The wave moves on by its own length in one loop, so the last frame leads back to the first.
 * @param {number} progress 0 to 1
 * @param {{ level: number, height: number, length: number, colour: string, crest: string }} wave
 * @returns {Painter}
 */
function wavePainter(progress, { level, height, length, colour, crest }) {
  return (x, y) => {
    const surface = Math.round(level + height * Math.sin(FULL_TURN * (x / length - progress)));
    const fromSide = Math.min(x - WATER.left, WATER.right - x);
    const bottom = WATER.bottom - Math.max(0, WATER.cornerSize - fromSide);
    if (fromSide < 0 || y < surface || y > bottom) {
      return null;
    }
    return y === surface ? crest : colour;
  };
}

const frames = Array.from({ length: FRAME_COUNT }, (_, frame) => {
  const progress = frame / FRAME_COUNT;
  const farWave = { level: 38, height: 1.5, length: 28, colour: '#3f88c5', crest: '#7fb7e6' };
  const nearWave = { level: 43, height: 2, length: 14, colour: '#2a6496', crest: '#5fa3d6' };
  const drop = Math.round(2 * Math.sin(FULL_TURN * 2 * progress));
  return {
    width: SIZE,
    height: SIZE,
    parts: [
      paint(paintSun),
      paint(wavePainter(progress, farWave)),
      paint(boatPainter(drop)),
      paint(wavePainter(progress, nearWave)),
    ],
  };
});

const file = encode(frames, { hold: TICKS_PER_FRAME, name: 'boat' });
const { problems, byteLength, seconds } = check(file);
if (problems.length > 0) {
  throw new Error(problems.join('\n'));
}
writeFileSync(new URL('boat.tgs', import.meta.url), file);
console.log(`boat.tgs: ${FRAME_COUNT} frames, ${seconds} s, ${(byteLength / 1024).toFixed(1)} KB`);

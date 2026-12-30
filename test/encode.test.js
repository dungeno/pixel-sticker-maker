import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, encode, framesFromText } from '../src/index.js';
import { countDifferences, paintFrame, paintTick } from './painter.js';

/** @typedef {import('../src/index.js').Cell} Cell */
/** @typedef {import('../src/index.js').Frame | import('../src/index.js').LayeredFrame} AnyFrame */

const COLOURS = [null, null, '#102030', '#a0b0c0', '#ff8800', '#ff880080', '#20e0a033'];

/**
 * Numbers from 0 to 1 that are the same in every test run.
 * @param {number} seed
 */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/**
 * Compares the first and the last tick of every frame.
 * @param {AnyFrame[]} frames
 * @param {number[]} holds
 */
function assertSamePixels(frames, holds) {
  const file = encode(frames, { hold: holds });
  let start = 0;
  frames.forEach((frame, index) => {
    for (const tick of [start, start + holds[index] - 1]) {
      const differences = countDifferences(paintTick(file, tick, frame.width), paintFrame(frame));
      assert.equal(differences, 0, `frame ${index} at tick ${tick}`);
    }
    start += holds[index];
  });
  return file;
}

/**
 * @param {number} size
 * @param {string} colour
 * @param {{ x: number, y: number, width: number, height: number }} block
 * @returns {Cell[]}
 */
function drawBlock(size, colour, block) {
  return Array.from({ length: size * size }, (_, index) => {
    const x = (index % size) - block.x;
    const y = Math.floor(index / size) - block.y;
    return x >= 0 && y >= 0 && x < block.width && y < block.height ? colour : null;
  });
}

test('a sticker shows exactly the pixels of its frames', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const random = createRandom(seed);
    const pick = () => COLOURS[Math.floor(random() * COLOURS.length)];
    const size = [8, 13, 16][seed % 3];
    const base = Array.from({ length: size * size }, pick);
    const frames = Array.from({ length: 6 }, () => ({
      width: size,
      height: size,
      cells: base.map((cell) => (random() < 0.2 ? pick() : cell)),
    }));
    assertSamePixels(frames, new Array(6).fill(4));
  }
});

test('opaque frames that change everywhere keep their pixels', () => {
  const random = createRandom(5);
  const opaque = ['#102030', '#a0b0c0', '#ff8800'];
  const frames = Array.from({ length: 8 }, () => ({
    width: 16,
    height: 16,
    cells: Array.from({ length: 256 }, () => opaque[Math.floor(random() * 3)]),
  }));
  assertSamePixels(frames, new Array(8).fill(2));
});

test('parts keep their stacking when they move, vanish, return and swap places', () => {
  for (let seed = 100; seed < 125; seed++) {
    const random = createRandom(seed);
    const blocks = COLOURS.slice(2, 6).map((colour) => ({
      colour: String(colour),
      width: 2 + Math.floor(random() * 6),
      height: 5,
      x: 0,
      y: 0,
    }));
    const frames = Array.from({ length: 10 }, () => {
      for (const block of blocks) {
        if (random() < 0.4) {
          block.x = Math.floor(random() * 9);
          block.y = Math.floor(random() * 9);
        }
      }
      if (random() < 0.3) {
        blocks.reverse();
      }
      const visible = blocks.filter(() => random() < 0.8);
      const parts = visible.map((block) => drawBlock(16, block.colour, block));
      return { width: 16, height: 16, parts };
    });
    assertSamePixels(frames, new Array(10).fill(3));
  }
});

test('frames can stay for different times', () => {
  const frames = framesFromText(
    [
      ['a.', '..'],
      ['.b', '..'],
      ['a.', '.b'],
    ],
    { a: '#aa0000', b: '#00bb00' },
  );
  assertSamePixels(frames, [1, 30, 7]);
});

test('a frame can be empty', () => {
  assertSamePixels(framesFromText([['#'], ['.']], { '#': '#112233' }), [4, 4]);
});

test('a part that only moves is stored once', () => {
  const random = createRandom(7);
  const face = Array.from({ length: 256 }, () => COLOURS[2 + Math.floor(random() * 3)]);
  const frames = Array.from({ length: 12 }, (_, drop) => {
    /** @type {Cell[]} */
    const cells = new Array(1024).fill(null);
    face.forEach((cell, index) => {
      cells[(Math.floor(index / 16) + drop) * 32 + 8 + (index % 16)] = cell;
    });
    return { width: 32, height: 32, parts: [cells] };
  });
  const oneFrame = encode(frames.slice(0, 1)).length;
  const allFrames = assertSamePixels(frames, new Array(12).fill(4)).length;
  assert.ok(allFrames < oneFrame * 1.5, `${allFrames} bytes for 12 frames, ${oneFrame} for one`);
});

test('a sticker of 3 seconds passes the check and a longer one does not', () => {
  const frames = framesFromText([['#']], { '#': '#112233' });
  assert.deepEqual(check(encode(frames, { hold: 180 })).problems, []);
  assert.match(check(encode(frames, { hold: 181 })).problems[0], /3\.02 seconds/);
});

test('frames that cannot become a sticker are refused with a reason', () => {
  const palette = { '#': '#112233' };
  const [dot] = framesFromText([['#']], palette);
  assert.throws(() => encode([]), /at least one frame/);
  assert.throws(() => encode(framesFromText([['##']], palette)), /same square/);
  assert.throws(() => encode(framesFromText([['#']], { '#': 'red' })), /not a colour/);
  assert.throws(() => encode([{ ...dot, cells: [] }]), /0 cells instead of 1/);
  assert.throws(() => encode([dot], { hold: 0.5 }), /whole number/);
  assert.throws(() => encode([dot, dot], { hold: [4] }), /1 hold values for 2 frames/);
});

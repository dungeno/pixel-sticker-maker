import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { readPng, writePng } from '../src/index.js';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * @param {string} type
 * @param {ArrayLike<number>} body
 */
function toChunk(type, body) {
  const content = Buffer.concat([Buffer.from(type), Buffer.from(Array.from(body))]);
  const chunk = Buffer.alloc(content.length + 8);
  chunk.writeUInt32BE(body.length);
  content.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(content), content.length + 4);
  return chunk;
}

/**
 * @param {{ width: number, height: number, depth: number, colourType: number, interlaced?: number }} header
 * @param {number[][]} rows
 * @param {Buffer[]} [extraChunks]
 */
function createPng({ width, height, depth, colourType, interlaced = 0 }, rows, extraChunks = []) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([depth, colourType, 0, 0, interlaced], 8);
  return Buffer.concat([
    SIGNATURE,
    toChunk('IHDR', header),
    ...extraChunks,
    toChunk('IDAT', deflateSync(Buffer.from(rows.flat()))),
    toChunk('IEND', []),
  ]);
}

test('a written picture reads back the same', () => {
  const picture = { width: 2, height: 2, cells: ['#12345678', null, '#abcdef', '#000000'] };
  assert.deepEqual(readPng(writePng(picture)), picture);
});

test('a palette with transparent entries is read', () => {
  const chunks = [
    toChunk('PLTE', [1, 2, 3, 4, 5, 6, 7, 8, 9, 255, 0, 0]),
    toChunk('tRNS', [0, 128]),
  ];
  const file = createPng(
    { width: 4, height: 1, depth: 2, colourType: 3 },
    [[0, 0b00011011]],
    chunks,
  );
  assert.deepEqual(readPng(file).cells, [null, '#04050680', '#070809', '#ff0000']);
});

test('grey pictures are read', () => {
  const black = createPng({ width: 2, height: 1, depth: 1, colourType: 0 }, [[0, 0b01000000]]);
  assert.deepEqual(readPng(black).cells, ['#000000', '#ffffff']);
  const withAlpha = createPng({ width: 2, height: 1, depth: 8, colourType: 4 }, [
    [0, 10, 255, 20, 0],
  ]);
  assert.deepEqual(readPng(withAlpha).cells, ['#0a0a0a', null]);
});

test('16 bit colours are reduced to 8 bits', () => {
  const row = [0, 255, 255, 0, 0, 128, 128];
  const file = createPng({ width: 1, height: 1, depth: 16, colourType: 2 }, [row]);
  assert.deepEqual(readPng(file).cells, ['#ff0080']);
});

test('all row filters are undone', () => {
  const rows = [
    [0, 10, 20, 30, 40, 50, 60],
    [1, 10, 20, 30, 30, 30, 30],
    [2, 0, 0, 0, 0, 0, 0],
    [3, 5, 10, 15, 15, 15, 15],
    [4, 0, 0, 0, 0, 0, 0],
  ];
  const file = createPng({ width: 2, height: 5, depth: 8, colourType: 2 }, rows);
  assert.deepEqual(readPng(file).cells, new Array(5).fill(['#0a141e', '#28323c']).flat());
});

test('files that cannot be read are refused with a reason', () => {
  const pixel = { width: 1, height: 1, depth: 8, colourType: 0 };
  const row = [0, 1];
  assert.throws(() => readPng(Buffer.from('GIF89a')), /not a PNG/);
  assert.throws(() => readPng(SIGNATURE), /no usable header/);
  assert.throws(() => readPng(createPng({ ...pixel, interlaced: 1 }, [row])), /Interlaced/);
  assert.throws(() => readPng(createPng({ ...pixel, height: 2 }, [row])), /cut short/);
  assert.throws(() => readPng(createPng(pixel, [[0, 1, 2]])), /cannot be unpacked/);
  assert.throws(() => readPng(createPng({ ...pixel, colourType: 3 }, [row])), /palette is missing/);
  assert.throws(() => readPng(createPng(pixel, [[9, 1]])), /unknown filter/);
  assert.throws(
    () => readPng(createPng({ ...pixel, width: 100_000, height: 100_000 }, [row])),
    /too large/,
  );
});

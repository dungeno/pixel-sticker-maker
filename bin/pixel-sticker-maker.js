#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import {
  check,
  crispSize,
  cutSheet,
  encode,
  placeOnCanvas,
  previewHtml,
  readPng,
} from '../src/index.js';

const HELP = `Turn pixel art frames into animated Telegram stickers.

Usage
  pixel-sticker-maker make <sheet.png> --cell 32 --out sticker.tgs
  pixel-sticker-maker make <first.png> <second.png> ... --out sticker.tgs
  pixel-sticker-maker check <sticker.tgs> ...

Options for make
  --cell <size>      size of one frame in the sheet: 32 or 32x48
  --count <number>   use only the first frames of the sheet
  --hold <ticks>     how long a frame stays, 60 ticks are 1 second (default 4);
                     one number for all frames, or one for each: 4,4,12
  --canvas <size>    cells across the sticker (default: the next of 16, 32, 64, 128, 256, 512)
  --preview <file>   also write a web page that plays the sticker
  -o, --out <file>   the .tgs file to write
`;

/**
 * @param {string} text
 * @param {string} option
 */
function toWholeNumber(text, option) {
  if (!/^[1-9]\d{0,5}$/.test(text)) {
    throw new Error(`${option} needs a whole number above 0, not "${text}"`);
  }
  return Number(text);
}

/**
 * @param {string} path
 * @param {import('../src/index.js').CheckResult} result
 */
function printResult(path, { ok, problems, byteLength, seconds }) {
  const length = seconds === null ? '' : `, ${Number(seconds.toFixed(2))} s`;
  console.log(`${ok ? 'OK ' : 'BAD'} ${path} (${(byteLength / 1024).toFixed(1)} KB${length})`);
  for (const problem of problems) {
    console.log(`    ${problem}`);
  }
}

/**
 * @param {string[]} paths
 * @param {{ cell?: string, count?: string }} options
 */
function readFrames(paths, { cell, count }) {
  if (paths.length === 0) {
    throw new Error('Name at least one PNG file. See --help');
  }
  const pictures = paths.map((path) => readPng(readFileSync(path)));
  if (cell === undefined) {
    if (pictures.length === 1) {
      throw new Error('Give the size of one frame in the sheet, for example --cell 32');
    }
    return pictures;
  }
  if (pictures.length > 1) {
    throw new Error('--cell cuts a single sheet, but there are several pictures');
  }
  const [width, height] = cell.split('x').map((text) => toWholeNumber(text, '--cell'));
  return cutSheet(pictures[0], {
    width,
    height,
    count: count === undefined ? undefined : toWholeNumber(count, '--count'),
  });
}

/**
 * @param {string[]} paths
 * @param {{ cell?: string, count?: string, hold?: string, canvas?: string, preview?: string, out?: string }} options
 */
function make(paths, options) {
  if (options.out === undefined) {
    throw new Error('Name the file to write, for example --out sticker.tgs');
  }
  const pictures = readFrames(paths, options);
  const largestSide = Math.max(...pictures.flatMap(({ width, height }) => [width, height]));
  const size =
    options.canvas === undefined
      ? crispSize(largestSide)
      : toWholeNumber(options.canvas, '--canvas');
  const frames = pictures.map((picture) => placeOnCanvas(picture, size));
  const holds = (options.hold ?? '4').split(',').map((text) => toWholeNumber(text, '--hold'));
  const settings = {
    hold: holds.length === 1 ? holds[0] : holds,
    name: basename(options.out, '.tgs'),
  };

  const file = encode(frames, settings);
  const result = check(file);
  printResult(options.out, result);
  if (512 % size !== 0) {
    console.log(`    512 does not divide by ${size}, so the edges of the pixels are slightly soft`);
  }
  if (options.preview !== undefined) {
    writeFileSync(options.preview, previewHtml(frames, settings));
  }
  if (result.ok) {
    writeFileSync(options.out, file);
  } else {
    console.log(
      '    The sticker was not written. Fewer frames, fewer changes or fewer cells make it smaller.',
    );
  }
  return result.ok;
}

/** @param {string[]} paths */
function checkFiles(paths) {
  if (paths.length === 0) {
    throw new Error('Name at least one .tgs file. See --help');
  }
  const results = paths.map((path) => {
    const result = check(readFileSync(path));
    printResult(path, result);
    return result.ok;
  });
  return results.every(Boolean);
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      cell: { type: 'string' },
      count: { type: 'string' },
      hold: { type: 'string' },
      canvas: { type: 'string' },
      preview: { type: 'string' },
      out: { type: 'string', short: 'o' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [command, ...paths] = positionals;
  if (values.help || command === undefined) {
    console.log(HELP);
    return true;
  }
  if (command === 'make') {
    return make(paths, values);
  }
  if (command === 'check') {
    return checkFiles(paths);
  }
  throw new Error(`There is no command "${command}". See --help`);
}

try {
  process.exitCode = main() ? 0 : 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 2;
}

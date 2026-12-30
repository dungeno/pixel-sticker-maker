import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cutSheet, placeOnCanvas, readPng, writePng } from '../src/index.js';
import { countDifferences, paintFrame, paintTick } from './painter.js';

const program = fileURLToPath(new URL('../bin/pixel-sticker-maker.js', import.meta.url));
const teacup = fileURLToPath(new URL('../examples/teacup.png', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'pixel-sticker-maker-'));
after(() => rmSync(directory, { recursive: true }));

/** @param {string[]} parameters */
function run(...parameters) {
  return spawnSync(process.execPath, [program, ...parameters], { encoding: 'utf8' });
}

test('a sprite sheet becomes a sticker with the same pixels', () => {
  const path = join(directory, 'teacup.tgs');
  const { status, stderr } = run('make', teacup, '--cell', '32', '--hold', '6', '--out', path);
  assert.equal(status, 0, stderr);
  const file = readFileSync(path);
  cutSheet(readPng(readFileSync(teacup)), { width: 32 }).forEach((frame, index) => {
    assert.equal(countDifferences(paintTick(file, index * 6, 32), paintFrame(frame)), 0);
  });
  assert.equal(run('check', path).status, 0);
});

test('separate pictures become frames on a larger canvas', () => {
  const pictures = ['#ff0000', '#0000ff80'].map((colour) => ({
    width: 20,
    height: 10,
    cells: new Array(200).fill(colour),
  }));
  const paths = pictures.map((picture, index) => {
    const path = join(directory, `${index}.png`);
    writeFileSync(path, writePng(picture));
    return path;
  });
  const out = join(directory, 'pictures.tgs');
  assert.equal(run('make', ...paths, '--out', out).status, 0);
  const second = paintTick(readFileSync(out), 4, 32);
  assert.equal(countDifferences(second, paintFrame(placeOnCanvas(pictures[1], 32))), 0);
});

test('a sticker that breaks a rule is not written', () => {
  const path = join(directory, 'long.tgs');
  const { status, stdout } = run('make', teacup, '--cell', '32', '--hold', '20', '--out', path);
  assert.equal(status, 1);
  assert.match(stdout, /the limit is 3/);
  assert.equal(existsSync(path), false);
});

test('a preview page is written when asked for', () => {
  const path = join(directory, 'preview.html');
  const out = join(directory, 'with-preview.tgs');
  run('make', teacup, '--cell', '32', '--out', out, '--preview', path);
  assert.match(readFileSync(path, 'utf8'), /<canvas/);
});

test('wrong use ends with a sentence and exit code 2', () => {
  /** @type {[string[], RegExp][]} */
  const mistakes = [
    [['make', teacup, '--out', 'x.tgs'], /--cell 32/],
    [['make', teacup, '--cell', '30', '--out', 'x.tgs'], /does not divide/],
    [['make', teacup, '--cell', '0', '--out', 'x.tgs'], /whole number/],
    [['make', teacup, '--cell', '32'], /--out/],
    [['make', join(directory, 'missing.png'), '--out', 'x.tgs'], /no such file/],
    [['dance'], /no command/],
  ];
  for (const [parameters, sentence] of mistakes) {
    const { status, stderr } = run(...parameters);
    assert.equal(status, 2);
    assert.match(stderr, sentence);
  }
});

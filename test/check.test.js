import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { check } from '../src/index.js';

/** @param {(animation: any) => void} [change] */
function problemsAfter(change = () => {}) {
  const animation = {
    fr: 60,
    ip: 0,
    op: 60,
    w: 512,
    h: 512,
    assets: [],
    layers: [{ ty: 4, sr: 1, ddd: 0, ks: {}, shapes: [{ ty: 'gr', it: [] }] }],
  };
  change(animation);
  return check(gzipSync(JSON.stringify(animation))).problems;
}

test('an animation that follows the rules has no problems', () => {
  assert.deepEqual(problemsAfter(), []);
});

/** @type {[string, (animation: any) => void][]} */
const BROKEN_RULES = [
  ['The canvas is 100x512', (animation) => (animation.w = 100)],
  ['It has 30 frames per second', (animation) => (animation.fr = 30)],
  ['It lasts 3.5 seconds', (animation) => (animation.op = 210)],
  ['The animation has no length', (animation) => (animation.op = 0)],
  ['It uses a solid', ({ layers }) => layers.push({ ty: 1 })],
  ['It uses an image', ({ assets }) => assets.push({ layers: [{ ty: 2 }] })],
  ['It uses text', ({ layers }) => layers.push({ ty: 5 })],
  ['It uses a 3D layer', ({ layers }) => (layers[0].ddd = 1)],
  ['It uses a mask', ({ layers }) => (layers[0].masksProperties = [{}])],
  ['It uses a layer effect', ({ layers }) => (layers[0].ef = [{}])],
  ['It uses time stretching', ({ layers }) => (layers[0].sr = 2)],
  ['It uses time remapping', ({ layers }) => (layers[0].tm = { a: 0, k: 1 })],
  ['It uses an auto-oriented layer', ({ layers }) => (layers[0].ao = 1)],
  ['It uses an expression', ({ layers }) => (layers[0].ks.r = { a: 0, k: 0, x: 'time' })],
  ['It uses merge paths', ({ layers }) => layers[0].shapes[0].it.push({ ty: 'mm' })],
  ['It uses a star shape', ({ layers }) => layers[0].shapes[0].it.push({ ty: 'sr' })],
  ['It uses a gradient stroke', ({ layers }) => layers[0].shapes[0].it.push({ ty: 'gs' })],
  ['It uses a repeater', ({ layers }) => layers[0].shapes[0].it.push({ ty: 'rp' })],
];
for (const [sentence, change] of BROKEN_RULES) {
  test(`the check reports: ${sentence}`, () => {
    const problems = problemsAfter(change);
    assert.equal(problems.length, 1);
    assert.ok(problems[0].startsWith(sentence), problems[0]);
  });
}

test('an easing curve is not mistaken for an expression', () => {
  const keyframe = { t: 0, s: [0], i: { x: [0.5], y: [1] }, o: { x: [0.5], y: [0] } };
  const problems = problemsAfter(({ layers }) => (layers[0].ks.r = { a: 1, k: [keyframe] }));
  assert.deepEqual(problems, []);
});

test('a file over 64 KB is reported', () => {
  const problems = problemsAfter((animation) => {
    animation.nm = randomBytes(80_000).toString('base64');
  });
  assert.match(problems[0], /the limit is 65536/);
});

test('a small file that unpacks to a very large one is not unpacked completely', () => {
  const problems = problemsAfter((animation) => (animation.nm = 'a'.repeat(3_000_000)));
  assert.match(problems[0], /more than 2 MB/);
});

test('a deeply nested file does not exhaust the call stack', () => {
  const depth = 500_000;
  const text = `{"layers":[${'['.repeat(depth)}${']'.repeat(depth)}]}`;
  assert.equal(check(gzipSync(text)).ok, false);
});

test('a file that is not a sticker is reported and does not throw', () => {
  assert.match(check(Buffer.from('hello')).problems[0], /not a \.tgs file/);
  for (const text of ['[1]', 'null', '{"layers":5}']) {
    assert.match(check(gzipSync(text)).problems[0], /no Lottie animation/);
  }
  assert.equal(check(gzipSync('{"layers":[null,5],"assets":[null]}')).ok, false);
});

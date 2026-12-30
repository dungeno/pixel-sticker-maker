import { gunzipSync } from 'node:zlib';

/** The largest .tgs file Telegram accepts. */
export const MAX_BYTES = 64 * 1024;

// Telegram Desktop does not open an animation that unpacks to more than this (kMaxFileSize in desktop-app/lib_lottie).
const MAX_UNPACKED_BYTES = 2 * 1024 * 1024;

/** @type {Record<string, string>} */
const FORBIDDEN_LAYERS = { 1: 'a solid', 2: 'an image', 5: 'text' };
/** @type {Record<string, string>} */
const FORBIDDEN_SHAPES = {
  mm: 'merge paths',
  sr: 'a star shape',
  gs: 'a gradient stroke',
  rp: 'a repeater',
};

/**
 * @typedef {object} CheckResult
 * @property {boolean} ok
 * @property {string[]} problems one sentence for each broken rule
 * @property {number} byteLength
 * @property {number | null} seconds length of the loop, null when the file cannot be read
 */

/**
 * Compares a .tgs file with the rules on https://core.telegram.org/stickers.
 *
 * It does not find objects that leave the canvas.
 * @param {Uint8Array} file
 * @returns {CheckResult}
 */
export function check(file) {
  /** @type {string[]} */
  const problems = [];
  if (file.length > MAX_BYTES) {
    problems.push(`The file has ${file.length} bytes, but the limit is ${MAX_BYTES}`);
  }
  const { animation, problem } = unpack(file);
  if (problem !== undefined) {
    problems.push(problem);
    return { ok: false, problems, byteLength: file.length, seconds: null };
  }

  if (animation.w !== 512 || animation.h !== 512) {
    problems.push(`The canvas is ${animation.w}x${animation.h}, but it must be 512x512`);
  }
  if (animation.fr !== 60) {
    problems.push(`It has ${animation.fr} frames per second, but it must have 60`);
  }
  const seconds = (animation.op - animation.ip) / animation.fr;
  if (!(seconds > 0)) {
    problems.push('The animation has no length');
  }
  if (seconds > 3) {
    problems.push(`It lasts ${Number(seconds.toFixed(2))} seconds, but the limit is 3`);
  }
  for (const feature of findForbiddenFeatures(animation)) {
    problems.push(`It uses ${feature}, which Telegram does not support`);
  }
  return {
    ok: problems.length === 0,
    problems,
    byteLength: file.length,
    seconds: Number.isFinite(seconds) ? seconds : null,
  };
}

/**
 * @param {Uint8Array} file
 * @returns {{ animation?: any, problem?: string }}
 */
function unpack(file) {
  let animation;
  try {
    const text = gunzipSync(file, { maxOutputLength: MAX_UNPACKED_BYTES }).toString();
    animation = JSON.parse(text);
  } catch (error) {
    const isTooLarge =
      error instanceof Error && 'code' in error && error.code === 'ERR_BUFFER_TOO_LARGE';
    return {
      problem: isTooLarge
        ? 'It unpacks to more than 2 MB, and Telegram Desktop does not open such files'
        : 'This is not a .tgs file (gzipped Lottie JSON)',
    };
  }
  return Array.isArray(animation?.layers)
    ? { animation }
    : { problem: 'It holds no Lottie animation' };
}

/**
 * @param {any} animation
 * @returns {Set<string>}
 */
function findForbiddenFeatures(animation) {
  /** @type {Set<string>} */
  const found = new Set();
  const assets = Array.isArray(animation.assets) ? animation.assets : [];
  for (const layers of [
    animation.layers,
    ...assets.map((/** @type {any} */ asset) => asset?.layers),
  ]) {
    if (Array.isArray(layers)) {
      layers.forEach((layer) => addLayerFeatures(layer ?? {}, found));
    }
  }

  // A list instead of recursion: a hostile file can be nested deeper than the call stack allows.
  const pending = [animation.layers, assets];
  while (pending.length > 0) {
    const value = pending.pop();
    if (value === null || typeof value !== 'object') {
      continue;
    }
    if (typeof value.ty === 'string' && Object.hasOwn(FORBIDDEN_SHAPES, value.ty)) {
      found.add(FORBIDDEN_SHAPES[value.ty]);
    }
    if ('k' in value && typeof value.x === 'string') {
      found.add('an expression');
    }
    for (const child of Object.values(value)) {
      pending.push(child);
    }
  }
  return found;
}

/**
 * @param {any} layer
 * @param {Set<string>} found
 */
function addLayerFeatures(layer, found) {
  if (Object.hasOwn(FORBIDDEN_LAYERS, layer.ty)) {
    found.add(FORBIDDEN_LAYERS[layer.ty]);
  }
  if (layer.ddd) {
    found.add('a 3D layer');
  }
  if (layer.masksProperties?.length > 0) {
    found.add('a mask');
  }
  if (layer.ef?.length > 0) {
    found.add('a layer effect');
  }
  if (layer.sr !== undefined && layer.sr !== 1) {
    found.add('time stretching');
  }
  if (layer.tm) {
    found.add('time remapping');
  }
  if (layer.ao) {
    found.add('an auto-oriented layer');
  }
}

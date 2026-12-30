export { CANVAS_SIZE, MAX_TICKS, TICKS_PER_SECOND, encode } from './encode.js';
export { MAX_BYTES, check } from './check.js';
export { crispSize, cutSheet, flatten, framesFromText, placeOnCanvas } from './frames.js';
export { readPng, writePng } from './png.js';
export { previewHtml } from './preview.js';

/** @typedef {import('./frames.js').Cell} Cell */
/** @typedef {import('./frames.js').Frame} Frame */
/** @typedef {import('./frames.js').LayeredFrame} LayeredFrame */
/** @typedef {import('./check.js').CheckResult} CheckResult */
/** @typedef {import('./encode.js').EncodeOptions} EncodeOptions */

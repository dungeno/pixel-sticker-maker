import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { fromChannels, toChannels } from './colour.js';

/** @typedef {import('./frames.js').Frame} Frame */
/** @typedef {{ width: number, height: number, depth: number, colourType: number }} Header */

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_PIXELS = 4096 * 4096;
const GREY = 0;
const PALETTE = 3;
const GREY_ALPHA = 4;
const COLOUR_ALPHA = 6;
/** @type {Record<number, number>} */
const SAMPLES_PER_PIXEL = { [GREY]: 1, 2: 3, [PALETTE]: 1, [GREY_ALPHA]: 2, [COLOUR_ALPHA]: 4 };

/**
 * Reads a PNG file of any colour type and bit depth. Interlaced files are refused.
 * @param {Buffer} file
 * @returns {Frame}
 */
export function readPng(file) {
  const chunks = readChunks(file);
  const header = readHeader(chunks.find(({ type }) => type === 'IHDR')?.body);
  const palette = chunks.find(({ type }) => type === 'PLTE')?.body;
  const transparency = chunks.find(({ type }) => type === 'tRNS')?.body;
  if (header.colourType === PALETTE && palette === undefined) {
    throw new Error('This PNG is damaged: its palette is missing');
  }

  const samplesPerPixel = SAMPLES_PER_PIXEL[header.colourType];
  const bytesPerRow = Math.ceil((header.width * samplesPerPixel * header.depth) / 8);
  const packed = Buffer.concat(
    chunks.filter(({ type }) => type === 'IDAT').map(({ body }) => body),
  );
  const expectedLength = (bytesPerRow + 1) * header.height;
  const filtered = unpack(packed, expectedLength);
  const bytesPerPixel = Math.max(1, (samplesPerPixel * header.depth) / 8);
  const rows = removeFilters(filtered, bytesPerRow, header.height, bytesPerPixel);

  const cells = [];
  for (let y = 0; y < header.height; y++) {
    for (let x = 0; x < header.width; x++) {
      const samples = Array.from({ length: samplesPerPixel }, (_, index) =>
        readSample(rows, y * bytesPerRow, x * samplesPerPixel + index, header.depth),
      );
      const channels = toRgba(samples, header, palette, transparency);
      cells.push(channels[3] === 0 ? null : fromChannels(channels));
    }
  }
  return { width: header.width, height: header.height, cells };
}

/**
 * @param {Buffer} packed
 * @param {number} expectedLength
 */
function unpack(packed, expectedLength) {
  let unpacked;
  try {
    unpacked = inflateSync(packed, { maxOutputLength: expectedLength });
  } catch (error) {
    throw new Error('This PNG is damaged: its picture cannot be unpacked', { cause: error });
  }
  if (unpacked.length !== expectedLength) {
    throw new Error('This PNG is damaged: its picture is cut short');
  }
  return unpacked;
}

/** @param {Buffer} file */
function readChunks(file) {
  if (!file.subarray(0, SIGNATURE.length).equals(SIGNATURE)) {
    throw new Error('This is not a PNG file');
  }
  const chunks = [];
  let position = SIGNATURE.length;
  while (position + 8 <= file.length) {
    const length = file.readUInt32BE(position);
    const type = file.toString('latin1', position + 4, position + 8);
    chunks.push({ type, body: file.subarray(position + 8, position + 8 + length) });
    position += length + 12;
  }
  return chunks;
}

/**
 * @param {Buffer | undefined} body
 * @returns {Header}
 */
function readHeader(body) {
  if (
    body?.length !== 13 ||
    SAMPLES_PER_PIXEL[body[9]] === undefined ||
    ![1, 2, 4, 8, 16].includes(body[8])
  ) {
    throw new Error('This PNG is damaged: it has no usable header');
  }
  if (body[12] !== 0) {
    throw new Error('Interlaced PNG files are not supported');
  }
  const header = {
    width: body.readUInt32BE(0),
    height: body.readUInt32BE(4),
    depth: body[8],
    colourType: body[9],
  };
  if (header.width * header.height > MAX_PIXELS) {
    throw new Error(
      `A ${header.width}x${header.height} picture is too large, the limit is 4096x4096`,
    );
  }
  return header;
}

/**
 * Undoes the row filters of the PNG format.
 * @param {Buffer} filtered every row with its filter type in front
 * @param {number} bytesPerRow
 * @param {number} height
 * @param {number} bytesPerPixel
 */
function removeFilters(filtered, bytesPerRow, height, bytesPerPixel) {
  const rows = Buffer.alloc(bytesPerRow * height);
  for (let y = 0; y < height; y++) {
    const source = y * (bytesPerRow + 1);
    const filter = filtered[source];
    for (let offset = 0; offset < bytesPerRow; offset++) {
      const target = y * bytesPerRow + offset;
      const hasLeft = offset >= bytesPerPixel;
      const left = hasLeft ? rows[target - bytesPerPixel] : 0;
      const above = y > 0 ? rows[target - bytesPerRow] : 0;
      const corner = hasLeft && y > 0 ? rows[target - bytesPerRow - bytesPerPixel] : 0;
      rows[target] = filtered[source + 1 + offset] + predict(filter, left, above, corner);
    }
  }
  return rows;
}

/**
 * @param {number} filter
 * @param {number} left
 * @param {number} above
 * @param {number} corner the byte above the left one
 */
function predict(filter, left, above, corner) {
  switch (filter) {
    case 0:
      return 0;
    case 1:
      return left;
    case 2:
      return above;
    case 3:
      return Math.floor((left + above) / 2);
    case 4: {
      const estimate = left + above - corner;
      const [leftError, aboveError, cornerError] = [left, above, corner].map((value) =>
        Math.abs(estimate - value),
      );
      if (leftError <= aboveError && leftError <= cornerError) {
        return left;
      }
      return aboveError <= cornerError ? above : corner;
    }
    default:
      throw new Error('This PNG is damaged: a row has an unknown filter');
  }
}

/**
 * @param {Buffer} rows
 * @param {number} rowStart
 * @param {number} index
 * @param {number} depth
 */
function readSample(rows, rowStart, index, depth) {
  if (depth === 16) {
    return rows.readUInt16BE(rowStart + index * 2);
  }
  const bit = index * depth;
  const byte = rows[rowStart + Math.floor(bit / 8)];
  return (byte >> (8 - depth - (bit % 8))) & (2 ** depth - 1);
}

/**
 * @param {number[]} samples
 * @param {Header} header
 * @param {Buffer | undefined} palette
 * @param {Buffer | undefined} transparency
 */
function toRgba(samples, { colourType, depth }, palette, transparency) {
  if (colourType === PALETTE) {
    const colour = samples[0];
    const channels = palette?.subarray(colour * 3, colour * 3 + 3) ?? [];
    if (channels.length !== 3) {
      throw new Error('This PNG is damaged: a pixel is outside its palette');
    }
    return [...channels, transparency?.[colour] ?? 255];
  }
  const scaled = samples.map((sample) => Math.round((sample * 255) / (2 ** depth - 1)));
  const isGrey = colourType === GREY || colourType === GREY_ALPHA;
  const channels = isGrey ? [scaled[0], scaled[0], scaled[0]] : scaled.slice(0, 3);
  if (colourType === GREY_ALPHA || colourType === COLOUR_ALPHA) {
    return [...channels, scaled[scaled.length - 1]];
  }
  const isTransparent =
    transparency?.length === samples.length * 2 &&
    samples.every((sample, index) => sample === transparency.readUInt16BE(index * 2));
  return [...channels, isTransparent ? 0 : 255];
}

/**
 * Writes a PNG file with 8 bits for each of red, green, blue and alpha.
 * @param {Frame} picture
 * @returns {Buffer}
 */
export function writePng({ width, height, cells }) {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  cells.forEach((cell, index) => {
    if (cell !== null) {
      const row = Math.floor(index / width);
      rows.set(toChannels(cell), row * (width * 4 + 1) + 1 + (index % width) * 4);
    }
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = COLOUR_ALPHA;
  return Buffer.concat([
    SIGNATURE,
    toChunk('IHDR', header),
    toChunk('IDAT', deflateSync(rows, { level: 9 })),
    toChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * @param {string} type
 * @param {Buffer} body
 */
function toChunk(type, body) {
  const content = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(content));
  return Buffer.concat([length, content, checksum]);
}

const COLOUR_PATTERN = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

/** @param {string} colour */
export function isColour(colour) {
  return COLOUR_PATTERN.test(colour);
}

/**
 * Red, green, blue and alpha, each from 0 to 255.
 * @param {string} colour '#rrggbb' or '#rrggbbaa'
 * @returns {[number, number, number, number]}
 */
export function toChannels(colour) {
  const channel = (/** @type {number} */ start) => parseInt(colour.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5), colour.length === 9 ? channel(7) : 255];
}

/** @param {number[]} channels red, green, blue and alpha, each from 0 to 255 */
export function fromChannels(channels) {
  const digits = channels.map((value) => value.toString(16).padStart(2, '0'));
  return `#${(digits[3] === 'ff' ? digits.slice(0, 3) : digits).join('')}`;
}

/** @param {string} colour */
export function isOpaque(colour) {
  return toChannels(colour)[3] === 255;
}

/** @param {string} colour */
export function brightness(colour) {
  const [red, green, blue] = toChannels(colour);
  return red * 0.3 + green * 0.59 + blue * 0.11;
}

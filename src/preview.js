import { assertFrames, flatten, toHolds } from './frames.js';
import { toChannels } from './colour.js';

/** @param {string} text */
function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

const PLAYER = `
const { size, holds, palette, frames } = JSON.parse(document.getElementById('data').textContent);
const totalTicks = holds.reduce((sum, ticks) => sum + ticks);
const canvases = [...document.querySelectorAll('canvas')];
const pictures = frames.map((cells) => {
  const picture = new ImageData(size, size);
  cells.forEach((colour, index) => {
    if (colour > 0) {
      picture.data.set(palette[colour - 1], index * 4);
    }
  });
  return picture;
});
for (const canvas of canvases) {
  canvas.width = size;
  canvas.height = size;
}
function draw(milliseconds) {
  let tick = Math.floor((milliseconds * 60) / 1000) % totalTicks;
  let frame = 0;
  while (tick >= holds[frame]) {
    tick -= holds[frame];
    frame++;
  }
  for (const canvas of canvases) {
    canvas.getContext('2d').putImageData(pictures[frame], 0, 0);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
`;

const STYLE = `
body { margin: 0; }
section { display: flex; flex-wrap: wrap; gap: 24px; align-items: center; justify-content: center; padding: 32px; }
.dark { background: #17212b; }
.light { background: #e6ebee; }
canvas { image-rendering: pixelated; }
.sticker { width: 256px; }
.emoji { width: 32px; }
`;

/**
 * A web page without outside files that plays the frames at sticker and emoji size on a dark and a light background.
 * @param {(import('./frames.js').Frame | import('./frames.js').LayeredFrame)[]} frames
 * @param {import('./encode.js').EncodeOptions} [options]
 */
export function previewHtml(frames, { hold = 4, name = 'sticker' } = {}) {
  assertFrames(frames);
  const pictures = frames.map(flatten);
  const colours = [...new Set(pictures.flatMap((picture) => picture.cells))].filter(
    (cell) => cell !== null,
  );
  const numbers = new Map(colours.map((colour, index) => [colour, index + 1]));
  const data = {
    size: frames[0].width,
    holds: toHolds(hold, frames.length),
    palette: colours.map(toChannels),
    frames: pictures.map(({ cells }) =>
      cells.map((cell) => (cell === null ? 0 : numbers.get(cell))),
    ),
  };
  const canvases = '<canvas class="sticker"></canvas><canvas class="emoji"></canvas>';
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(name)}</title>
<style>${STYLE}</style>
<section class="dark">${canvases}</section>
<section class="light">${canvases}</section>
<script id="data" type="application/json">${JSON.stringify(data)}</script>
<script>${PLAYER}</script>
</html>
`;
}

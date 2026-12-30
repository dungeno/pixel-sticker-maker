# Pixel sticker maker

Turns pixel art frames into animated Telegram stickers and custom emoji (`.tgs`), and checks any `.tgs` file against Telegram's rules.

| `examples/teacup.png`, 16 frames, 1.6 KB  | `examples/boat.js`, 60 frames, 11.6 KB  |
| :---------------------------------------: | :-------------------------------------: |
| ![A steaming cup of tea](docs/teacup.gif) | ![A paper boat on waves](docs/boat.gif) |

## Try it in a minute

You need Node.js 24 or later. There is nothing to install or build.

```sh
git clone https://github.com/dungeno/pixel-sticker-maker.git
cd pixel-sticker-maker
node bin/pixel-sticker-maker.js make examples/teacup.png --cell 32 --hold 6 --out teacup.tgs --preview teacup.html
```

Open `teacup.html` to see it play. To publish the sticker, send `teacup.tgs` to Telegram's own bot [@Stickers](https://t.me/stickers).

## What it does

**Makes stickers from a sprite sheet or from single pictures.** Every pixel becomes a vector square, so the sticker stays sharp at any size.

```sh
node bin/pixel-sticker-maker.js make sheet.png --cell 32 --out sticker.tgs
node bin/pixel-sticker-maker.js make 1.png 2.png 3.png --hold 4,4,12 --out sticker.tgs
```

`--hold` is the time a frame stays, in ticks. Telegram plays 60 ticks a second and allows 180. Frames are placed in the middle of the next larger grid of 16, 32, 64, 128, 256 or 512 cells, because only these divide Telegram's 512 pixel canvas evenly. `--help` lists all options.

**Keeps the file small.** Telegram's limit is 64 KB. A picture is stored once however often it shows, a frame only stores what differs from the usual picture, and cells of one colour are merged into rectangles.

**Checks files.** `check` reads any `.tgs`, made with this tool or another one, and names each rule it breaks: file size, length, frame rate, canvas size, and the Lottie features Telegram does not support. The exit code is 1 when a file has a problem.

```sh
node bin/pixel-sticker-maker.js check *.tgs
```

## Use it in your own code

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { check, cutSheet, encode, readPng } from 'pixel-sticker-maker';

const sheet = readPng(readFileSync('sheet.png'));
const file = encode(cutSheet(sheet, { width: 32 }), { hold: 4 });
const { ok, problems } = check(file);
if (ok) {
  writeFileSync('sticker.tgs', file);
} else {
  console.error(problems.join('\n'));
}
```

A frame is `{ width, height, cells }`. `cells` lists the pixels row by row, each `'#rrggbb'`, `'#rrggbbaa'` or `null`.

For long loops, give a frame `parts` in place of `cells`: a list of such pictures from bottom to top. A part that only moves is stored once. The boat above takes 11.6 KB with parts and 20 KB without. `examples/boat.js` shows how. Let parts overlap where they meet. If they only touch, a thin gap can show at some sizes.

In a test of your own sticker set:

```js
assert.deepEqual(check(readFileSync('sticker.tgs')).problems, []);
```

## What it does not do

- It does not upload stickers. Use @Stickers or the Bot API.
- It does not read GIF, WebP or interlaced PNG files. Pixel art editors such as Aseprite export PNG sprite sheets.
- It is not for photos or smooth drawings. Many colours that change in every frame soon pass 64 KB. Telegram's [video stickers](https://core.telegram.org/stickers) suit those better.
- `check` does not notice objects that leave the canvas. `encode` cannot create them.

## How it was checked

- The tests paint each finished file back into pixels, with code that is separate from the encoder, and compare every frame with the original. They include random drawings with moving, see-through and overlapping parts.
- The teacup was also played in [the version of rlottie that Telegram Desktop uses](https://github.com/desktop-app/rlottie), at 512 pixels. All 96 ticks match the sprite sheet, with 3 of 255 colour steps allowed for rounding. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to repeat this.
- The teacup was sent to @Stickers from Telegram 13.4.6 on Android 16. The bot accepted it, and it played there without gaps or a jump at the loop. The boat has not been sent.
- The rules come from [Telegram's sticker page](https://core.telegram.org/stickers), read on 30 December 2026. One limit is not on that page: Telegram Desktop does not open files that unpack to more than 2 MB.
- Standard rlottie, which other programs use, shows the last picture of a layer one tick longer than Telegram Desktop does. A converter built on it can show two frames on top of each other for 1/60 second.

It has not been tested on iPhones or in Telegram's web apps.

## Licence

[MIT](LICENSE).

This project is not affiliated with Telegram.

Made by the makers of DungeNO, a one-tap dungeon game: [dungeno.com](https://dungeno.com)

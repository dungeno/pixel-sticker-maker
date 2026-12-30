# Contributing

Bug reports are most useful with the PNG or `.tgs` file that shows the problem. For a larger change, please open an issue first.

```sh
npm ci
npm run check
```

`npm run check` runs the type check, the linter, the format check and the tests. All of them must pass. A change in behaviour needs a test. The tool has no runtime dependencies, and it should stay that way.

`npm run examples` draws the example files again.

## Compare with Telegram Desktop's player

This needs CMake and a C++ compiler. It builds the player library, plays a sticker with it and compares every pixel with the sprite sheet.

```sh
git clone https://github.com/desktop-app/rlottie.git build/rlottie
cmake -S build/rlottie -B build/library -DBUILD_SHARED_LIBS=OFF -DLOTTIE_MODULE=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build build/library --target rlottie
c++ -std=c++17 -O2 tools/player.cpp -I build/rlottie/inc build/library/librlottie.a -lpthread -ldl -o build/player

node bin/pixel-sticker-maker.js make examples/teacup.png --cell 32 --hold 6 --out build/teacup.tgs
node tools/compare.js build/player build/teacup.tgs examples/teacup.png 32 6
```

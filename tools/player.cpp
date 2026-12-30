// Plays a Lottie JSON file from standard input with rlottie and writes every tick as raw pixels to standard output:
// size x size pixels, 4 bytes each (blue, green, red, alpha, already multiplied by alpha).

#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <iterator>
#include <string>
#include <vector>

#include <rlottie.h>

int main(int argc, char **argv) {
  const size_t size = argc > 1 ? std::strtoul(argv[1], nullptr, 10) : 512;
  const std::string json{std::istreambuf_iterator<char>(std::cin), std::istreambuf_iterator<char>()};
  const auto animation = rlottie::Animation::loadFromData(json, std::string());
  if (!animation || size == 0 || size > 4096) {
    std::cerr << "Cannot play this file" << std::endl;
    return 1;
  }
  for (size_t tick = 0; tick != animation->totalFrame(); ++tick) {
    std::vector<uint32_t> pixels(size * size);
    animation->renderSync(tick, rlottie::Surface(pixels.data(), size, size, size * sizeof(uint32_t)));
    std::cout.write(reinterpret_cast<const char *>(pixels.data()), pixels.size() * sizeof(uint32_t));
  }
  return 0;
}

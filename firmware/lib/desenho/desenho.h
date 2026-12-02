#pragma once

#include <stddef.h>
#include <stdint.h>

namespace panel {

class PixelSink {
 public:
  virtual ~PixelSink() = default;
  virtual void setPixel(int x, int y, uint8_t red, uint8_t green, uint8_t blue) = 0;
  virtual void clear(int width, int height);
};

struct Command {
  enum class Kind : uint8_t { Rectangle, Text };
  struct Rectangle { int16_t width; int16_t height; };
  struct Text { const char* value; uint8_t size; };

  static Command rectangle(int16_t x, int16_t y, int16_t width, int16_t height, uint32_t color);
  static Command text(int16_t x, int16_t y, const char* value, uint32_t color, uint8_t size);

  int16_t x;
  int16_t y;
  uint32_t color;
  Kind kind;
  union { Rectangle box; Text label; };
};

struct Scroll {
  int areaY;
  int areaHeight;
  int contentHeight;
  double pixelsPerSecond;
  uint32_t pauseMs;
};

struct ScreenView {
  const Command* commands;
  size_t count;
  const Command* fixed;
  size_t fixedCount;
  bool scrolling;
  Scroll scroll;
};

int scrollOffset(const Scroll& scroll, uint32_t elapsed);
void render(const ScreenView& screen, int width, int height, uint32_t elapsed, PixelSink& sink);

}

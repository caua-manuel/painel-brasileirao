#include "desenho.h"
#include "fonte.h"

#include <algorithm>

namespace panel {

Command Command::rectangle(int16_t x, int16_t y, int16_t width, int16_t height, uint32_t color) {
  return {x, y, color, Kind::Rectangle, {{width, height}}};
}

Command Command::text(int16_t x, int16_t y, const char* value, uint32_t color, uint8_t size) {
  Command command = rectangle(x, y, 0, 0, color);
  command.kind = Kind::Text;
  command.label = {value, size};
  return command;
}

int scrollOffset(const Scroll& scroll, uint32_t elapsed) {
  const int end = std::max(0, scroll.contentHeight - scroll.areaHeight);
  if (elapsed <= scroll.pauseMs || scroll.pixelsPerSecond <= 0) return 0;
  const double movement = (elapsed - scroll.pauseMs) * scroll.pixelsPerSecond / 1000;
  return movement >= end ? end : static_cast<int>(movement);
}

void PixelSink::clear(int width, int height) {
  for (int y = 0; y < height; ++y) {
    for (int x = 0; x < width; ++x) setPixel(x, y, 0, 0, 0);
  }
}

namespace {

struct Clip { int right; int top; int bottom; };

void fill(PixelSink& sink, const Clip& clip, int x, int y, int width, int height, uint32_t color) {
  const int right = std::min(clip.right, x + width);
  const int bottom = std::min(clip.bottom, y + height);
  const uint8_t red = color >> 16;
  const uint8_t green = color >> 8;
  const uint8_t blue = color;
  for (int row = std::max(clip.top, y); row < bottom; ++row) {
    for (int col = std::max(0, x); col < right; ++col) sink.setPixel(col, row, red, green, blue);
  }
}

const uint8_t* glyph(unsigned character) {
  if (character >= 'a' && character <= 'z') character -= 'a' - 'A';
  return font[character >= firstGlyph && character <= lastGlyph ? character - firstGlyph : 0];
}

void drawText(PixelSink& sink, const Clip& clip, const Command& command, int y) {
  const int size = command.label.size;
  if (size < 1 || size > 3 || !command.label.value || y >= clip.bottom || y + 7 * size <= clip.top) return;
  int x = command.x;
  for (const char* character = command.label.value; *character && x < clip.right; ++character, x += 6 * size) {
    if (x + 5 * size <= 0) continue;
    const uint8_t* rows = glyph(static_cast<unsigned char>(*character));
    for (int row = 0; row < 7; ++row) {
      for (int col = 0; col < 5; ++col) {
        if (rows[row] & (16 >> col)) fill(sink, clip, x + col * size, y + row * size, size, size, command.color);
      }
    }
  }
}

void draw(PixelSink& sink, const Clip& clip, const Command* commands, size_t count, int offset) {
  for (size_t i = 0; i < count; ++i) {
    const Command& command = commands[i];
    const int y = command.y - offset;
    if (command.kind == Command::Kind::Rectangle) {
      fill(sink, clip, command.x, y, command.box.width, command.box.height, command.color);
    } else {
      drawText(sink, clip, command, y);
    }
  }
}

}

void render(const ScreenView& screen, int width, int height, uint32_t elapsed, PixelSink& sink) {
  const Clip panel = {width, 0, height};
  sink.clear(width, height);

  if (screen.scrolling) {
    const Scroll& scroll = screen.scroll;
    const Clip area = {width, std::max(0, scroll.areaY), std::min(height, scroll.areaY + scroll.areaHeight)};
    draw(sink, area, screen.commands, screen.count, scrollOffset(scroll, elapsed));
  } else {
    draw(sink, panel, screen.commands, screen.count, 0);
  }
  draw(sink, panel, screen.fixed, screen.fixedCount, 0);
}

}

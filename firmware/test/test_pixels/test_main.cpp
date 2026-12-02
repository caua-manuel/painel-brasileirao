#include <cstdio>
#include <vector>
#include <unity.h>
#include <desenho.h>

using panel::Command;

struct Frame {
  const char* label;
  int width;
  int height;
  uint32_t elapsed;
  panel::ScreenView screen;
  const uint32_t* expected;
};

#include "frames.h"

class TestFramebuffer final : public panel::PixelSink {
 public:
  TestFramebuffer(int width, int height) : width_(width), height_(height), pixels_(width * height, 0xFFFFFF) {}

  void setPixel(int x, int y, uint8_t red, uint8_t green, uint8_t blue) override {
    TEST_ASSERT_TRUE(x >= 0 && x < width_ && y >= 0 && y < height_);
    pixels_[y * width_ + x] = uint32_t(red) << 16 | uint32_t(green) << 8 | blue;
  }

  uint32_t pixel(int i) const { return pixels_[i]; }

 private:
  int width_;
  int height_;
  std::vector<uint32_t> pixels_;
};

void setUp() {}
void tearDown() {}

void pixelsMatchSimulator() {
  for (const auto& frame : frames) {
    TestFramebuffer actual(frame.width, frame.height);
    panel::render(frame.screen, frame.width, frame.height, frame.elapsed, actual);
    for (int i = 0; i < frame.width * frame.height; ++i) {
      if (actual.pixel(i) != frame.expected[i]) {
        char message[100];
        std::snprintf(message, sizeof(message), "%s pixel (%d,%d)", frame.label, i % frame.width, i / frame.width);
        TEST_ASSERT_EQUAL_HEX32_MESSAGE(frame.expected[i], actual.pixel(i), message);
      }
    }
  }
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(pixelsMatchSimulator);
  return UNITY_END();
}

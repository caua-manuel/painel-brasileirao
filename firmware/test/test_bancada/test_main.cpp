#include <cstring>
#include <utility>
#include <vector>
#include <unity.h>
#include <bancada.h>

class Framebuffer final : public panel::PixelSink {
 public:
  Framebuffer(int width, int height) : width_(width), height_(height), pixels_(width * height, 0x010203) {}

  void setPixel(int x, int y, uint8_t red, uint8_t green, uint8_t blue) override {
    TEST_ASSERT_TRUE(x >= 0 && x < width_ && y >= 0 && y < height_);
    pixels_[y * width_ + x] = uint32_t(red) << 16 | uint32_t(green) << 8 | blue;
  }

  uint32_t at(int x, int y) const { return pixels_[y * width_ + x]; }

  int lit(int left, int top, int right, int bottom) const {
    int count = 0;
    for (int y = top; y < bottom; ++y) {
      for (int x = left; x < right; ++x) count += at(x, y) != 0;
    }
    return count;
  }

  bool covered() const {
    for (uint32_t pixel : pixels_) {
      if (pixel == 0x010203) return false;
    }
    return true;
  }

 private:
  int width_;
  int height_;
  std::vector<uint32_t> pixels_;
};

void setUp() {}
void tearDown() {}

void everyTestScreenCoversThePanelInBothResolutions() {
  for (const auto size : {std::make_pair(128, 64), std::make_pair(64, 32)}) {
    for (size_t index = 0; index < panel::testScreenCount; ++index) {
      Framebuffer frame(size.first, size.second);
      panel::drawTestScreen(index, size.first, size.second, 64, 32, frame);
      TEST_ASSERT_TRUE_MESSAGE(frame.covered(), panel::testScreenName(index));
    }
  }
  TEST_ASSERT_EQUAL_STRING("numeracao", panel::testScreenName(6));
  TEST_ASSERT_EQUAL_UINT32(3000, panel::testScreenMs);
}

void solidColorsBarsAndGrid() {
  Framebuffer red(128, 64);
  panel::drawTestScreen(0, 128, 64, 64, 32, red);
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, red.at(0, 0));
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, red.at(127, 63));

  Framebuffer white(128, 64);
  panel::drawTestScreen(3, 128, 64, 64, 32, white);
  TEST_ASSERT_EQUAL_HEX32(0x808080, white.at(70, 40));

  Framebuffer bars(128, 64);
  panel::drawTestScreen(4, 128, 64, 64, 32, bars);
  TEST_ASSERT_EQUAL_HEX32(0xFFFFFF, bars.at(0, 10));
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, bars.at(5 * 16 + 3, 10));
  TEST_ASSERT_EQUAL_HEX32(0x000000, bars.at(127, 10));

  Framebuffer grid(64, 32);
  panel::drawTestScreen(5, 64, 32, 64, 32, grid);
  TEST_ASSERT_EQUAL_HEX32(0xFFFFFF, grid.at(8, 5));
  TEST_ASSERT_EQUAL_HEX32(0xFFFFFF, grid.at(5, 16));
  TEST_ASSERT_EQUAL_HEX32(0x000000, grid.at(5, 5));
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, grid.at(63, 5));
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, grid.at(5, 31));
}

void numbersEachModuleInReadingOrder() {
  Framebuffer frame(128, 64);
  panel::drawTestScreen(6, 128, 64, 64, 32, frame);
  // Moldura de cada módulo com a sua cor: 1 vermelho, 2 verde, 3 azul, 4 amarelo.
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, frame.at(0, 0));
  TEST_ASSERT_EQUAL_HEX32(0x00FF00, frame.at(64, 0));
  TEST_ASSERT_EQUAL_HEX32(0x0000FF, frame.at(0, 32));
  TEST_ASSERT_EQUAL_HEX32(0xFFD000, frame.at(127, 63));
  // O dígito em escala 3 (15x21) fica no centro de cada módulo.
  for (int module = 0; module < 4; ++module) {
    const int x = (module % 2) * 64 + 24;
    const int y = (module / 2) * 32 + 5;
    TEST_ASSERT_TRUE(frame.lit(x, y, x + 16, y + 22) > 20);
    TEST_ASSERT_EQUAL_INT(0, frame.lit(x - 20, y, x - 2, y + 22));
  }
  // "1" e "2" têm desenhos diferentes: a primeira linha do "2" é mais larga.
  TEST_ASSERT_TRUE(frame.lit(64 + 24, 5, 64 + 40, 8) > frame.lit(24, 5, 40, 8));

  Framebuffer single(64, 32);
  panel::drawTestScreen(6, 64, 32, 64, 32, single);
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, single.at(63, 31));
}

void gradientRisesLeftToRight() {
  Framebuffer frame(128, 64);
  panel::drawTestScreen(7, 128, 64, 64, 32, frame);
  TEST_ASSERT_EQUAL_HEX32(0x000000, frame.at(0, 0));
  TEST_ASSERT_EQUAL_HEX32(0xFFFFFF, frame.at(127, 0));
  TEST_ASSERT_EQUAL_HEX32(0xFF0000, frame.at(127, 20));
  TEST_ASSERT_EQUAL_HEX32(0x00FF00, frame.at(127, 40));
  TEST_ASSERT_EQUAL_HEX32(0x0000FF, frame.at(127, 63));
  for (int x = 1; x < 128; ++x) TEST_ASSERT_TRUE((frame.at(x - 1, 0) & 0xFF) < (frame.at(x, 0) & 0xFF));
}

void cornerTextTouchesEveryCorner() {
  for (const auto size : {std::make_pair(128, 64), std::make_pair(64, 32)}) {
    const int w = size.first;
    const int h = size.second;
    Framebuffer frame(w, h);
    panel::drawTestScreen(8, w, h, 64, 32, frame);
    // Cada canto tem texto verde dentro de uma caixa 11x7 encostada na borda.
    const int corners[4][2] = {{0, 0}, {w - 11, 0}, {0, h - 7}, {w - 11, h - 7}};
    for (int c = 0; c < 4; ++c) {
      int green = 0;
      for (int y = corners[c][1]; y < corners[c][1] + 7; ++y) {
        for (int x = corners[c][0]; x < corners[c][0] + 11; ++x) green += frame.at(x, y) == 0x00FF00;
      }
      TEST_ASSERT_TRUE(green > 10);
    }
  }
}

void statusScreensFitTheBorders() {
  const panel::Status all[] = {panel::Status::Starting, panel::Status::Setup, panel::Status::Connecting,
    panel::Status::NoWifi, panel::Status::WaitingServer, panel::Status::ServerError, panel::Status::TestHint};
  for (const auto size : {std::make_pair(128, 64), std::make_pair(64, 32)}) {
    for (const auto status : all) {
      Framebuffer frame(size.first, size.second);
      panel::drawStatus(status, size.first, size.second, 503, frame);
      TEST_ASSERT_TRUE(frame.covered());
      TEST_ASSERT_TRUE(frame.lit(0, 0, size.first, size.second) > 20);
      // Texto centralizado: nada encosta nas bordas.
      TEST_ASSERT_EQUAL_INT(0, frame.lit(0, 0, 1, size.second));
      TEST_ASSERT_EQUAL_INT(0, frame.lit(size.first - 1, 0, size.first, size.second));
      TEST_ASSERT_EQUAL_INT(0, frame.lit(0, 0, size.first, 1));
      TEST_ASSERT_EQUAL_INT(0, frame.lit(0, size.second - 1, size.first, size.second));
    }
  }
}

void colorOrderAndBrightnessLimit() {
  uint8_t r = 10, g = 20, b = 30;
  panel::orderColor(0, r, g, b);
  TEST_ASSERT_EQUAL_UINT8(10, r);
  TEST_ASSERT_EQUAL_UINT8(30, b);
  panel::orderColor(5, r, g, b);  // BGR
  TEST_ASSERT_EQUAL_UINT8(30, r);
  TEST_ASSERT_EQUAL_UINT8(20, g);
  TEST_ASSERT_EQUAL_UINT8(10, b);
  r = 10, g = 20, b = 30;
  panel::orderColor(2, r, g, b);  // GRB: a linha R acende verde
  TEST_ASSERT_EQUAL_UINT8(20, r);
  TEST_ASSERT_EQUAL_UINT8(10, g);
  TEST_ASSERT_EQUAL_UINT8(30, b);

  TEST_ASSERT_EQUAL_UINT8(80, panel::limitBrightness(100, 80));
  TEST_ASSERT_EQUAL_UINT8(55, panel::limitBrightness(55, 80));
  TEST_ASSERT_EQUAL_UINT8(5, panel::limitBrightness(0, 80));
  TEST_ASSERT_EQUAL_UINT8(77, panel::brightnessLevel(30));
  TEST_ASSERT_EQUAL_UINT8(204, panel::brightnessLevel(80));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(everyTestScreenCoversThePanelInBothResolutions);
  RUN_TEST(solidColorsBarsAndGrid);
  RUN_TEST(numbersEachModuleInReadingOrder);
  RUN_TEST(gradientRisesLeftToRight);
  RUN_TEST(cornerTextTouchesEveryCorner);
  RUN_TEST(statusScreensFitTheBorders);
  RUN_TEST(colorOrderAndBrightnessLimit);
  return UNITY_END();
}

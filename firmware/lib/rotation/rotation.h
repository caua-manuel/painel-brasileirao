#pragma once

#include <payload.h>

namespace panel {

constexpr size_t noScreen = static_cast<size_t>(-1);

struct FrameState {
  size_t index;
  uint32_t elapsed;
  uint8_t brightness;
  bool stale;
  bool goal;
};

class Rotation {
 public:
  void accept(const DrawList& list, uint32_t now, uint32_t receivedAt);
  FrameState frame(uint32_t now);

 private:
  void advance(uint32_t now);
  size_t normalIndex(size_t position) const;

  const DrawList* list_ = nullptr;
  uint32_t receivedAt_ = 0;
  uint32_t normalAt_ = 0;
  uint32_t goalAt_ = 0;
  size_t normalPosition_ = 0;
  size_t normalCount_ = 0;
  size_t goalIndex_ = noScreen;
  uint64_t cycleMs_ = 0;
  bool standby_ = false;
  bool alertPresent_ = false;
};

}

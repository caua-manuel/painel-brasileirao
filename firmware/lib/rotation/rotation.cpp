#include "rotation.h"

#include <algorithm>

namespace panel {
namespace {

constexpr uint32_t blinkStepMs = 250;
constexpr uint32_t staleAfterMs = 120000;

uint8_t brightnessFor(uint8_t percent, bool blink, uint32_t elapsed) {
  const unsigned limited = std::max(5u, std::min(100u, unsigned(percent)));
  const unsigned full = (limited * 255 + 50) / 100;
  return blink && (elapsed / blinkStepMs) % 2 ? (full + 2) / 4 : full;
}

}

size_t Rotation::normalIndex(size_t position) const {
  for (size_t index = 0; index < list_->length; ++index) {
    if (!list_->screens[index].goal && position-- == 0) return index;
  }
  return noScreen;
}

void Rotation::advance(uint32_t now) {
  if (goalIndex_ != noScreen) {
    const uint32_t duration = list_->screens[goalIndex_].durationMs;
    if (now - goalAt_ < duration) return;
    normalAt_ = goalAt_ + duration;
    normalPosition_ = 0;
    goalIndex_ = noScreen;
  }
  if (!cycleMs_) return;
  uint32_t elapsed = (now - normalAt_) % cycleMs_;
  for (size_t i = 0; i < normalCount_; ++i) {
    const uint32_t duration = list_->screens[normalIndex(normalPosition_)].durationMs;
    if (elapsed < duration) break;
    elapsed -= duration;
    normalPosition_ = (normalPosition_ + 1) % normalCount_;
  }
  normalAt_ = now - elapsed;
}

void Rotation::accept(const DrawList& list, uint32_t now, uint32_t receivedAt) {
  if (list_ && !standby_) advance(now);
  else { normalAt_ = now; normalPosition_ = 0; }

  list_ = &list;
  receivedAt_ = receivedAt;
  standby_ = list.standby || list.length == 0;
  cycleMs_ = 0;
  normalCount_ = 0;
  size_t alert = noScreen;
  for (size_t index = 0; index < list.length; ++index) {
    const auto& screen = list.screens[index];
    if (screen.goal) {
      if (alert == noScreen) alert = index;
      continue;
    }
    ++normalCount_;
    cycleMs_ += screen.durationMs;
  }
  if (normalPosition_ >= normalCount_) { normalPosition_ = 0; normalAt_ = now; }

  if (standby_ || alert == noScreen) goalIndex_ = noScreen;
  else if (!alertPresent_) { goalAt_ = now; goalIndex_ = alert; }
  else if (goalIndex_ != noScreen) goalIndex_ = alert;
  alertPresent_ = alert != noScreen;
}

FrameState Rotation::frame(uint32_t now) {
  if (!list_ || standby_) return {noScreen, 0, 0, false, false};
  advance(now);
  const bool stale = now - receivedAt_ > staleAfterMs;
  const bool goal = goalIndex_ != noScreen;
  const size_t index = goal ? goalIndex_ : normalIndex(normalPosition_);
  const uint32_t elapsed = now - (goal ? goalAt_ : normalAt_);
  const bool blinking = index != noScreen && list_->screens[index].blink;
  return {index, elapsed, brightnessFor(list_->brightness, blinking, elapsed), stale, goal};
}

}

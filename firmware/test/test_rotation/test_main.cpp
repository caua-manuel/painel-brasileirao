#include <rotation.h>
#include <unity.h>

static panel::DrawList list;
static panel::DrawList alert;

void setUp() {
  list.length = 2;
  list.brightness = 80;
  list.standby = false;
  list.screens[0] = {};
  list.screens[0].durationMs = 5000;
  list.screens[1] = {};
  list.screens[1].durationMs = 7000;
  alert.length = 3;
  alert.brightness = 80;
  alert.standby = false;
  alert.screens[0] = list.screens[0];
  alert.screens[1] = {};
  alert.screens[1].goal = true;
  alert.screens[1].blink = true;
  alert.screens[1].durationMs = 3000;
  alert.screens[2] = list.screens[1];
}
void tearDown() {}

void rotatesByDurationAndKeepsPositionAcrossUpdates() {
  panel::Rotation rotation;
  rotation.accept(list, 100, 100);
  TEST_ASSERT_EQUAL_UINT(0, rotation.frame(5099).index);
  TEST_ASSERT_EQUAL_UINT(1, rotation.frame(5100).index);
  rotation.accept(list, 7100, 7100);
  TEST_ASSERT_EQUAL_UINT32(2000, rotation.frame(7100).elapsed);
  TEST_ASSERT_EQUAL_UINT(1, rotation.frame(12099).index);
  TEST_ASSERT_EQUAL_UINT(0, rotation.frame(12100).index);
  TEST_ASSERT_EQUAL_UINT(1, rotation.frame(29100).index);
}

void goalInterruptsBlinksAndDoesNotReplayTheSameAlert() {
  panel::Rotation rotation;
  rotation.accept(list, 0, 0);
  TEST_ASSERT_EQUAL_UINT(1, rotation.frame(6100).index);
  rotation.accept(alert, 6100, 6100);
  TEST_ASSERT_TRUE(rotation.frame(6100).goal);
  TEST_ASSERT_EQUAL_UINT(1, rotation.frame(6100).index);
  TEST_ASSERT_EQUAL_UINT8(204, rotation.frame(6349).brightness);
  TEST_ASSERT_EQUAL_UINT8(51, rotation.frame(6350).brightness);
  TEST_ASSERT_EQUAL_UINT8(204, rotation.frame(6600).brightness);
  TEST_ASSERT_TRUE(rotation.frame(9099).goal);
  TEST_ASSERT_FALSE(rotation.frame(9100).goal);
  TEST_ASSERT_EQUAL_UINT(0, rotation.frame(9100).index);
  rotation.accept(alert, 9200, 9200);
  TEST_ASSERT_FALSE(rotation.frame(9200).goal);
  rotation.accept(list, 16000, 16000);
  rotation.accept(alert, 17000, 17000);
  TEST_ASSERT_TRUE(rotation.frame(17000).goal);
}

void offlineKeepsTheListAndStandbyBlanksImmediately() {
  panel::Rotation rotation;
  rotation.accept(list, 0, 0);
  TEST_ASSERT_FALSE(rotation.frame(120000).stale);
  TEST_ASSERT_TRUE(rotation.frame(120001).stale);
  TEST_ASSERT_TRUE(rotation.frame(120001).index != panel::noScreen);
  rotation.accept(list, 120100, 120100);
  TEST_ASSERT_FALSE(rotation.frame(120100).stale);

  rotation.accept(alert, 120200, 120200);
  TEST_ASSERT_TRUE(rotation.frame(120200).goal);
  list.standby = true;
  rotation.accept(list, 120250, 120250);
  const auto blank = rotation.frame(200000);
  TEST_ASSERT_EQUAL_UINT(panel::noScreen, blank.index);
  TEST_ASSERT_EQUAL_UINT8(0, blank.brightness);
  TEST_ASSERT_FALSE(blank.stale);

  list.standby = false;
  list.brightness = 5;
  rotation.accept(list, 200001, 200001);
  TEST_ASSERT_EQUAL_UINT(0, rotation.frame(200001).index);
  TEST_ASSERT_EQUAL_UINT8(13, rotation.frame(200001).brightness);
}

void timerWrapDoesNotChangeTheRotation() {
  panel::Rotation rotation;
  rotation.accept(list, UINT32_MAX - 4999, UINT32_MAX - 4999);
  TEST_ASSERT_EQUAL_UINT(0, rotation.frame(UINT32_MAX).index);
  TEST_ASSERT_EQUAL_UINT(1, rotation.frame(0).index);
  TEST_ASSERT_EQUAL_UINT32(1000, rotation.frame(1000).elapsed);
}

void emptyListStaysDarkAfterTimeout() {
  panel::Rotation rotation;
  rotation.accept(alert, 0, 0);
  const panel::DrawList empty{};
  rotation.accept(empty, 100, 100);
  const auto frame = rotation.frame(100000);
  TEST_ASSERT_EQUAL_UINT(panel::noScreen, frame.index);
  TEST_ASSERT_EQUAL_UINT8(0, frame.brightness);
  TEST_ASSERT_FALSE(frame.stale);
  TEST_ASSERT_FALSE(frame.goal);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(rotatesByDurationAndKeepsPositionAcrossUpdates);
  RUN_TEST(goalInterruptsBlinksAndDoesNotReplayTheSameAlert);
  RUN_TEST(offlineKeepsTheListAndStandbyBlanksImmediately);
  RUN_TEST(timerWrapDoesNotChangeTheRotation);
  RUN_TEST(emptyListStaysDarkAfterTimeout);
  return UNITY_END();
}

#include <cstring>
#include <string>
#include <unity.h>
#include <payload.h>
#include <relatorio.h>

class Input final : public panel::ByteInput {
 public:
  explicit Input(const std::string& bytes) : bytes_(bytes) {}
  int read() override { return offset_ == bytes_.size() ? -1 : static_cast<uint8_t>(bytes_[offset_++]); }

 private:
  const std::string& bytes_;
  size_t offset_ = 0;
};

static panel::DrawList output;

static bool parse(const std::string& source) {
  Input input(source);
  return panel::readList(input, output);
}

void setUp() {}
void tearDown() {}

void configBrightnessAndStandby() {
  TEST_ASSERT_TRUE(parse(R"({"schema":1,"telas":[],"config":{"brilho":72,"standby":true}})"));
  TEST_ASSERT_EQUAL_UINT8(72, output.brightness);
  TEST_ASSERT_TRUE(output.standby);

  // Sem config, ou com brilho fora de 5..100, fica o padrão baixo de 30%.
  TEST_ASSERT_TRUE(parse(R"({"schema":1,"telas":[]})"));
  TEST_ASSERT_EQUAL_UINT8(30, output.brightness);
  TEST_ASSERT_FALSE(output.standby);
  TEST_ASSERT_TRUE(parse(R"({"schema":1,"telas":[],"config":{"brilho":250}})"));
  TEST_ASSERT_EQUAL_UINT8(30, output.brightness);
  TEST_ASSERT_TRUE(parse(R"({"schema":1,"telas":[],"config":{"brilho":4}})"));
  TEST_ASSERT_EQUAL_UINT8(30, output.brightness);
  TEST_ASSERT_TRUE(parse(R"({"schema":1,"telas":[],"config":{"brilho":"alto"}})"));
  TEST_ASSERT_EQUAL_UINT8(30, output.brightness);
  TEST_ASSERT_TRUE(parse(R"({"config":{"brilho":99.6,"modo":"auto","telas":["x"]},"schema":1,"telas":[]})"));
  TEST_ASSERT_EQUAL_UINT8(100, output.brightness);

  // Um config que não é objeto invalida a lista inteira.
  TEST_ASSERT_FALSE(parse(R"({"schema":1,"telas":[],"config":[55]})"));
}

void serverUrlValidation() {
  TEST_ASSERT_TRUE(panel::validServerUrl("https://painel-brasileirao.painel-brasileirao.workers.dev", false));
  TEST_ASSERT_TRUE(panel::validServerUrl("https://exemplo.dev/base", false));
  TEST_ASSERT_FALSE(panel::validServerUrl("http://exemplo.dev", false));
  TEST_ASSERT_TRUE(panel::validServerUrl("http://192.168.0.10:8787", true));
  TEST_ASSERT_FALSE(panel::validServerUrl("https://", false));
  TEST_ASSERT_FALSE(panel::validServerUrl("https:///x", false));
  TEST_ASSERT_FALSE(panel::validServerUrl("https://a b.dev", false));
  TEST_ASSERT_FALSE(panel::validServerUrl("https://a.dev/\"><script>", false));
  TEST_ASSERT_FALSE(panel::validServerUrl("https://a.dev/painel?w=1", false));
  TEST_ASSERT_FALSE(panel::validServerUrl("ftp://a.dev", false));
  TEST_ASSERT_FALSE(panel::validServerUrl(nullptr, false));
  TEST_ASSERT_FALSE(panel::validServerUrl(("https://" + std::string(120, 'a')).c_str(), false));
}

void reportIsCompactAndFlagsLowHeap() {
  panel::Report report{};
  report.version = "1.1.0";
  report.build = "abc1234";
  report.preset = "padrao";
  report.driver = "SHIFTREG";
  report.width = 128;
  report.height = 64;
  report.clockMhz = 8;
  report.mode = "normal";
  report.uptimeS = 3600;
  report.freeHeap = 41000;
  report.minFreeHeap = 28000;
  report.lowHeap = true;
  report.resetReason = "energia";
  report.wifi = "conectado";
  report.rssi = -61;
  report.reconnects = 2;
  report.url = "https://exemplo.dev";
  report.lastHttp = 200;
  report.lastUpdateAgeS = 12;
  report.listsAccepted = 180;
  report.screensInList = 6;
  report.loopsPerSecondX10 = 249;
  report.drawsPerSecondX10 = 31;
  report.slowestDrawMs = 18;
  report.brightnessPercent = 55;
  report.brightnessMax = 80;
  report.variant = "leve";
  report.colorBits = 5;
  report.singleList = true;
  report.heapAfterDma = 98000;
  char text[900];
  const size_t length = panel::formatReport(report, text, sizeof(text));
  TEST_ASSERT_EQUAL_UINT(std::strlen(text), length);
  TEST_ASSERT_TRUE(length < 700);
  TEST_ASSERT_NOT_NULL(std::strstr(text, "=== RELATORIO PAINEL ==="));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "versao: 1.1.0 (abc1234)"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "preset: padrao 128x64 driver=SHIFTREG clock=8MHz"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "heap: livre=41000 min=28000 ALERTA"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "wifi: conectado rssi=-61 reconexoes=2"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "http: ultimo=200 atualizado=ha 12 s"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "laco=24.9/s quadros=3.1/s mais_lento=18 ms"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "brilho: 55% (teto 80%)"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "memoria: variante=leve cor=5bits listas=1 apos_dma=98000"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "=== FIM ===\n"));

  report.lowHeap = false;
  report.lastUpdateAgeS = -1;
  panel::formatReport(report, text, sizeof(text));
  TEST_ASSERT_NULL(std::strstr(text, "ALERTA"));
  TEST_ASSERT_NOT_NULL(std::strstr(text, "atualizado=nunca"));

  char tiny[16];
  TEST_ASSERT_EQUAL_UINT(15, panel::formatReport(report, tiny, sizeof(tiny)));
  TEST_ASSERT_EQUAL_CHAR('\0', tiny[15]);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(configBrightnessAndStandby);
  RUN_TEST(serverUrlValidation);
  RUN_TEST(reportIsCompactAndFlagsLowHeap);
  return UNITY_END();
}

#include <cstring>
#include <string>
#include <unity.h>
#include <payload.h>

class Input final : public panel::ByteInput {
 public:
  explicit Input(const std::string& bytes) : bytes_(bytes) {}

  int read() override {
    return offset_ == bytes_.size() ? -1 : static_cast<uint8_t>(bytes_[offset_++]);
  }

 private:
  const std::string& bytes_;
  size_t offset_ = 0;
};

static panel::DrawList output;

bool parse(const std::string& source) {
  Input input(source);
  return panel::readList(input, output);
}

void setUp() {}
void tearDown() {}

void readsCommandsAndKeepsOwnedText() {
  TEST_ASSERT_TRUE(parse(R"({"telas":[{"fixos":[["text",2,1,"TABELA", "#00E050",1]],"id":"tabela","dur_ms":5000,"cmds":[["rect",-1,10,20,10,"#123456"],["text",2,12,"CAP", "#FFFFFF",2]],"rolagem":{"area_y":10,"area_h":54,"altura":180,"px_s":14.5,"pausa_ms":2000}}],"config":{"brilho":62,"standby":false,"modo":"auto"},"schema":1,"proxima_consulta_s":23,"desconhecido":{"telas":["ignorar"]}})"));
  TEST_ASSERT_EQUAL_UINT32(23000, output.pollMs);
  TEST_ASSERT_EQUAL_UINT32(5000, output.screens[0].durationMs);
  TEST_ASSERT_EQUAL_UINT8(62, output.brightness);
  const auto view = output.view(0);
  TEST_ASSERT_EQUAL_UINT(2, view.count);
  TEST_ASSERT_EQUAL_UINT(1, view.fixedCount);
  TEST_ASSERT_TRUE(view.scrolling);
  TEST_ASSERT_EQUAL_INT(54, view.scroll.areaHeight);
  TEST_ASSERT_EQUAL_DOUBLE(14.5, view.scroll.pixelsPerSecond);
  TEST_ASSERT_EQUAL_HEX32(0x123456, view.commands[0].color);
  TEST_ASSERT_EQUAL_STRING("CAP", view.commands[1].label.value);
  TEST_ASSERT_EQUAL_STRING("TABELA", view.fixed[0].label.value);
}

void acceptsManyCommandsWithinWireBudget() {
  std::string body = R"({"schema":1,"telas":[{"id":"tabela","dur_ms":5000,"cmds":[)";
  for (int index = 0; index < 120; ++index) {
    if (index) body += ',';
    body += R"(["text",2,1,"CAP","#001234",1])";
  }
  body += "]}]}";
  TEST_ASSERT_TRUE(parse(body));
  TEST_ASSERT_EQUAL_UINT(120, output.view(0).count);
}

void rejectsLargeTruncatedAndInvalidPayloads() {
  const std::string minimal = R"({"schema":1,"telas":[]})";
  TEST_ASSERT_TRUE(parse(minimal + std::string(8192 - minimal.size(), ' ')));
  TEST_ASSERT_FALSE(parse(minimal + std::string(8193 - minimal.size(), ' ')));
  TEST_ASSERT_FALSE(parse(minimal + "false"));
  TEST_ASSERT_FALSE(parse(R"({"schema":1,"telas":[{"id":"gol","dur_ms":3000,"cmds":[)"));
  TEST_ASSERT_FALSE(parse(R"({"schema":2,"telas":[]})"));
  TEST_ASSERT_FALSE(parse(R"({"schema":1,"telas":[{"id":"hoje","dur_ms":1,"cmds":[["text",0,0,"A","#00000G",1]]}]})"));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(readsCommandsAndKeepsOwnedText);
  RUN_TEST(acceptsManyCommandsWithinWireBudget);
  RUN_TEST(rejectsLargeTruncatedAndInvalidPayloads);
  return UNITY_END();
}

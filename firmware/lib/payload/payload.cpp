#include "payload.h"

#include <ArduinoJson.h>
#include <algorithm>
#include <cstring>

namespace panel {
namespace {

class Wire {
 public:
  explicit Wire(ByteInput& input) : input_(input) {}
  int peek() {
    if (next_ == empty) {
      next_ = input_.read();
      if (next_ < -1 || (next_ >= 0 && ++length_ > maxPayloadBytes)) {
        failed_ = true;
        next_ = -1;
      }
    }
    return next_;
  }
  int read() {
    const int value = peek();
    if (value >= 0) next_ = empty;
    return value;
  }
  void skipSpace() { while (space(peek())) read(); }
  bool consume(char expected) {
    skipSpace();
    if (peek() != expected) return false;
    read();
    return true;
  }
  bool end() { skipSpace(); return peek() < 0 && !failed_; }
  static bool space(int ch) { return ch == ' ' || ch == '\n' || ch == '\r' || ch == '\t'; }

 private:
  static constexpr int empty = -3;
  ByteInput& input_;
  int next_ = empty;
  size_t length_ = 0;
  bool failed_ = false;
};

// Limita o leitor do ArduinoJson a um valor e preserva a vírgula ou o fechamento do pai.
class ValueReader {
 public:
  explicit ValueReader(Wire& wire) : wire_(wire) { wire_.skipSpace(); }
  int read() {
    if (done_) return -1;
    const int ch = wire_.peek();
    if (ch < 0 || (!quoted_ && depth_ == 0 && delimiter(ch))) return -1;
    wire_.read();
    if (quoted_) {
      if (escaped_) escaped_ = false;
      else if (ch == '\\') escaped_ = true;
      else if (ch == '"') { quoted_ = false; done_ = depth_ == 0; }
    } else if (ch == '"') quoted_ = true;
    else if (ch == '[' || ch == '{') ++depth_;
    else if (ch == ']' || ch == '}') done_ = --depth_ == 0;
    return ch;
  }
  size_t readBytes(char* buffer, size_t size) {
    size_t count = 0;
    while (count < size) {
      const int ch = read();
      if (ch < 0) break;
      buffer[count++] = static_cast<char>(ch);
    }
    return count;
  }

 private:
  static bool delimiter(int ch) { return Wire::space(ch) || ch == ',' || ch == ']' || ch == '}'; }
  Wire& wire_;
  unsigned depth_ = 0;
  bool quoted_ = false;
  bool escaped_ = false;
  bool done_ = false;
};

// O mesmo documento estático é reutilizado para um comando, campo ou objeto de metadados por vez.
StaticJsonDocument<10240> document;
StaticJsonDocument<768> filter;

bool decode(Wire& wire) {
  ValueReader value(wire);
  return !deserializeJson(document, value);
}

bool decodeFiltered(Wire& wire) {
  ValueReader value(wire);
  return !deserializeJson(document, value, DeserializationOption::Filter(filter));
}

bool equals(const char* value, const char* key) { return value && std::strcmp(value, key) == 0; }

bool readKey(Wire& wire) {
  wire.skipSpace();
  return wire.peek() == '"' && decode(wire) && document.is<const char*>() && wire.consume(':');
}

template <typename Function>
bool readCollection(Wire& wire, char open, char close, Function item) {
  if (!wire.consume(open)) return false;
  if (wire.consume(close)) return true;
  do {
    if (!item()) return false;
    if (wire.consume(close)) return true;
  } while (wire.consume(','));
  return false;
}

bool skipValue(Wire& wire) {
  filter.set(false);
  return decodeFiltered(wire);
}

bool readColor(const char* text, uint32_t& color) {
  if (!text || text[0] != '#' || std::strlen(text) != 7) return false;
  color = 0;
  for (size_t i = 1; i < 7; ++i) {
    const char c = text[i];
    const int digit = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c - 'A' + 10;
    if (!((c >= 'A' && c <= 'F') || (c >= 'a' && c <= 'f') || (c >= '0' && c <= '9'))) return false;
    color = color * 16 + digit;
  }
  return true;
}

bool readCommand(Wire& wire, DrawList& output) {
  if (output.commandCount >= sizeof(output.commands) / sizeof(output.commands[0]) || !decode(wire)) return false;
  const auto value = document.as<JsonArrayConst>();
  if (value.size() != 6 || !value[1].is<int16_t>() || !value[2].is<int16_t>()) return false;
  uint32_t color;
  const auto type = value[0].as<const char*>();
  const auto x = value[1].as<int16_t>();
  const auto y = value[2].as<int16_t>();
  Command& command = output.commands[output.commandCount];
  if (equals(type, "rect")) {
    if (!value[3].is<int16_t>() || !value[4].is<int16_t>() || !readColor(value[5].as<const char*>(), color)) return false;
    command = Command::rectangle(x, y, value[3].as<int16_t>(), value[4].as<int16_t>(), color);
  } else if (equals(type, "text")) {
    const auto text = value[3].as<const char*>();
    const auto size = value[5].as<uint8_t>();
    if (!text || size < 1 || size > 3 || !value[5].is<uint8_t>() || !readColor(value[4].as<const char*>(), color)) return false;
    const size_t bytes = std::strlen(text) + 1;
    if (output.stringCount + bytes > sizeof(output.strings)) return false;
    char* destination = output.strings + output.stringCount;
    std::memcpy(destination, text, bytes);
    output.stringCount += bytes;
    command = Command::text(x, y, destination, color, size);
  } else return false;
  ++output.commandCount;
  return true;
}

bool readScroll(Wire& wire, Screen& screen) {
  filter.clear();
  for (const char* key : {"area_y", "area_h", "altura", "px_s", "pausa_ms"}) filter[key] = true;
  if (!decodeFiltered(wire)) return false;
  if (!document["area_y"].is<int16_t>() || !document["area_h"].is<int16_t>() ||
      !document["altura"].is<int16_t>() || !document["px_s"].is<double>() || !document["pausa_ms"].is<uint32_t>()) return false;
  auto& scroll = screen.scroll;
  scroll = {document["area_y"].as<int16_t>(), document["area_h"].as<int16_t>(), document["altura"].as<int16_t>(),
            document["px_s"].as<double>(), document["pausa_ms"].as<uint32_t>()};
  screen.scrolling = scroll.areaHeight > 0 && scroll.contentHeight >= 0 && scroll.pixelsPerSecond > 0;
  return screen.scrolling;
}

bool readScreen(Wire& wire, DrawList& output) {
  if (output.length >= sizeof(output.screens) / sizeof(output.screens[0])) return false;
  bool hasId = false;
  bool hasCommands = false;
  bool hasFixed = false;
  Screen& screen = output.screens[output.length];
  screen = {};
  const bool valid = readCollection(wire, '{', '}', [&] {
    if (!readKey(wire)) return false;
    const auto key = document.as<const char*>();
    if (equals(key, "cmds") || equals(key, "fixos")) {
      const bool fixed = equals(key, "fixos");
      bool& present = fixed ? hasFixed : hasCommands;
      if (present) return false;
      present = true;
      uint8_t& count = fixed ? screen.fixed : screen.commands;
      (fixed ? screen.firstFixed : screen.firstCommand) = output.commandCount;
      return readCollection(wire, '[', ']', [&] {
        if (screen.fixed + screen.commands >= 120 || !readCommand(wire, output)) return false;
        ++count;
        return true;
      });
    }
    if (equals(key, "rolagem")) return readScroll(wire, screen);
    if (equals(key, "id")) {
      hasId = decode(wire) && document.is<const char*>();
      screen.goal = equals(document.as<const char*>(), "gol");
      return hasId;
    }
    if (equals(key, "dur_ms")) {
      if (!decode(wire) || !document.is<uint32_t>()) return false;
      screen.durationMs = document.as<uint32_t>();
      return screen.durationMs > 0;
    }
    if (equals(key, "piscar")) {
      if (!decode(wire) || !document.is<bool>()) return false;
      screen.blink = document.as<bool>();
      return true;
    }
    return skipValue(wire);
  });
  if (!valid || !hasId || !hasCommands || !screen.durationMs) return false;
  ++output.length;
  return true;
}

bool readConfig(Wire& wire, DrawList& output) {
  filter.clear();
  filter["brilho"] = true;
  filter["standby"] = true;
  if (!decodeFiltered(wire) || !document.is<JsonObject>()) return false;
  if (document["brilho"].is<double>()) {
    const double value = document["brilho"].as<double>();
    if (value >= 5 && value <= 100) output.brightness = static_cast<uint8_t>(value + 0.5);
  }
  output.standby = document["standby"] == true;
  return true;
}

}

ScreenView DrawList::view(size_t index) const {
  const Screen& screen = screens[index];
  return {commands + screen.firstCommand, screen.commands, commands + screen.firstFixed, screen.fixed, screen.scrolling, screen.scroll};
}

bool readList(ByteInput& input, DrawList& output) {
  Wire wire(input);
  output.length = output.commandCount = output.stringCount = 0;
  output.pollMs = 20000;
  output.brightness = defaultBrightness;
  output.standby = false;
  bool schema = false;
  bool screens = false;
  const bool valid = readCollection(wire, '{', '}', [&] {
    if (!readKey(wire)) return false;
    const auto key = document.as<const char*>();
    if (equals(key, "schema")) {
      schema = decode(wire) && document.is<int>() && document.as<int>() == 1;
      return schema;
    }
    if (equals(key, "telas")) {
      if (screens) return false;
      screens = true;
      return readCollection(wire, '[', ']', [&] { return readScreen(wire, output); });
    }
    if (equals(key, "config")) return readConfig(wire, output);
    if (equals(key, "proxima_consulta_s")) {
      if (!decode(wire) || !document.is<uint32_t>()) return false;
      const uint32_t seconds = document.as<uint32_t>();
      if (seconds == 0 || seconds > UINT32_MAX / 1000) return false;
      output.pollMs = seconds * 1000;
      return true;
    }
    return skipValue(wire);
  });
  return valid && schema && screens && wire.end();
}

}

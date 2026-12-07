#pragma once

#include <desenho.h>

namespace panel {

constexpr size_t maxPayloadBytes = 8192;
// Brilho (%) usado quando a resposta não traz config.brilho válido. Baixo para poupar a fonte.
constexpr uint8_t defaultBrightness = 30;

class ByteInput {
 public:
  virtual ~ByteInput() = default;
  // -1 encerra o fluxo; -2 sinaliza interrupção do transporte.
  virtual int read() = 0;
};

struct Screen {
  uint32_t durationMs;
  uint16_t firstCommand;
  uint16_t firstFixed;
  uint8_t commands;
  uint8_t fixed;
  bool goal;
  bool blink;
  bool scrolling;
  Scroll scroll;
};

struct DrawList {
  // Os menores comandos e telas válidos custam mais de 25 e 32 bytes no JSON.
  Command commands[maxPayloadBytes / 25];
  Screen screens[maxPayloadBytes / 32];
  char strings[maxPayloadBytes];
  size_t length;
  size_t commandCount;
  size_t stringCount;
  uint32_t pollMs;
  uint8_t brightness;
  bool standby;

  ScreenView view(size_t index) const;
};

// Decodifica para um buffer de trabalho. Só publique o buffer se retornar true.
bool readList(ByteInput& input, DrawList& output);

}

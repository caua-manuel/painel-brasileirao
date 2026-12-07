#include "bancada.h"

#include <algorithm>
#include <cstdio>
#include <cstring>

namespace panel {
namespace {

constexpr size_t maxCommands = 48;

class Commands {
 public:
  void rect(int x, int y, int width, int height, uint32_t color) {
    if (count_ < maxCommands) items_[count_++] = Command::rectangle(x, y, width, height, color);
  }
  void text(int x, int y, const char* value, uint32_t color, uint8_t size = 1) {
    if (count_ < maxCommands) items_[count_++] = Command::text(x, y, value, color, size);
  }
  void render(int width, int height, PixelSink& sink) const {
    const ScreenView view{items_, count_, nullptr, 0, false, {}};
    panel::render(view, width, height, 0, sink);
  }

 private:
  Command items_[maxCommands];
  size_t count_ = 0;
};

int textWidth(const char* text, int size) {
  const int length = static_cast<int>(std::strlen(text));
  return length ? (length * 6 - 1) * size : 0;
}

constexpr const char* testNames[testScreenCount] = {
  "vermelho", "verde", "azul", "branco", "barras", "grade", "numeracao", "gradiente", "cantos",
};

constexpr const char* moduleDigits[] = {"1", "2", "3", "4", "5", "6", "7", "8", "9"};
constexpr uint32_t moduleColors[] = {0xFF0000, 0x00FF00, 0x0000FF, 0xFFD000};

void drawGradient(int width, int height, PixelSink& sink) {
  // Quatro faixas (branco, vermelho, verde, azul) de 0 a 255 da esquerda para a direita.
  for (int y = 0; y < height; ++y) {
    const int band = std::min(3, y * 4 / height);
    for (int x = 0; x < width; ++x) {
      const uint8_t value = width > 1 ? static_cast<uint8_t>(x * 255 / (width - 1)) : 255;
      sink.setPixel(x, y, band == 0 || band == 1 ? value : 0, band == 0 || band == 2 ? value : 0,
                    band == 0 || band == 3 ? value : 0);
    }
  }
}

}

const char* testScreenName(size_t index) { return index < testScreenCount ? testNames[index] : "?"; }

void drawTestScreen(size_t index, int width, int height, int moduleWidth, int moduleHeight, PixelSink& sink) {
  if (index == 7) {
    drawGradient(width, height, sink);
    return;
  }
  Commands commands;
  switch (index) {
    case 0: commands.rect(0, 0, width, height, 0xFF0000); break;
    case 1: commands.rect(0, 0, width, height, 0x00FF00); break;
    case 2: commands.rect(0, 0, width, height, 0x0000FF); break;
    // Branco a meia intensidade: confere todos os LEDs sem exigir a corrente máxima da fonte.
    case 3: commands.rect(0, 0, width, height, 0x808080); break;
    case 4: {
      static constexpr uint32_t bars[] = {0xFFFFFF, 0xFFFF00, 0x00FFFF, 0x00FF00, 0xFF00FF, 0xFF0000, 0x0000FF, 0x000000};
      for (int bar = 0; bar < 8; ++bar) {
        const int left = bar * width / 8;
        commands.rect(left, 0, (bar + 1) * width / 8 - left, height, bars[bar]);
      }
      break;
    }
    case 5:
      for (int x = 0; x < width; x += 8) commands.rect(x, 0, 1, height, 0xFFFFFF);
      for (int y = 0; y < height; y += 8) commands.rect(0, y, width, 1, 0xFFFFFF);
      commands.rect(width - 1, 0, 1, height, 0xFF0000);
      commands.rect(0, height - 1, width, 1, 0xFF0000);
      break;
    case 6: {
      // Um dígito grande por módulo, na ordem de leitura (1 no canto superior esquerdo).
      const int columns = std::max(1, width / moduleWidth);
      const int rows = std::max(1, height / moduleHeight);
      for (int row = 0; row < rows; ++row) {
        for (int column = 0; column < columns; ++column) {
          const int module = row * columns + column;
          if (module >= 9) continue;
          const int x = column * moduleWidth;
          const int y = row * moduleHeight;
          const uint32_t color = moduleColors[module % 4];
          commands.rect(x, y, moduleWidth, 1, color);
          commands.rect(x, y + moduleHeight - 1, moduleWidth, 1, color);
          commands.rect(x, y, 1, moduleHeight, color);
          commands.rect(x + moduleWidth - 1, y, 1, moduleHeight, color);
          commands.text(x + (moduleWidth - 15) / 2, y + (moduleHeight - 21) / 2, moduleDigits[module], 0xFFFFFF, 3);
        }
      }
      break;
    }
    case 8: {
      // Texto 5x7 encostado em cada canto e moldura de 1 px para conferir o alinhamento.
      commands.rect(0, 0, width, 1, 0x404040);
      commands.rect(0, height - 1, width, 1, 0x404040);
      commands.rect(0, 0, 1, height, 0x404040);
      commands.rect(width - 1, 0, 1, height, 0x404040);
      commands.text(0, 0, "SE", 0x00FF00);
      commands.text(width - 11, 0, "SD", 0x00FF00);
      commands.text(0, height - 7, "IE", 0x00FF00);
      commands.text(width - 11, height - 7, "ID", 0x00FF00);
      static char size[12];
      std::snprintf(size, sizeof(size), "%dX%d", width, height);
      commands.text((width - textWidth(size, 1)) / 2, (height - 7) / 2, size, 0xFFD000);
      break;
    }
    default: break;
  }
  commands.render(width, height, sink);
}

void drawStatus(Status status, int width, int height, int detail, PixelSink& sink) {
  const bool wide = width >= 128;
  static char code[16];
  const char* lines[4] = {};
  switch (status) {
    case Status::Starting:
      lines[0] = "PAINEL";
      lines[1] = wide ? "BRASILEIRAO" : "LIGANDO";
      break;
    case Status::TestHint:
      lines[0] = "PAINEL";
      lines[1] = wide ? "APERTE BOOT AGORA" : "BOOT AGORA";
      lines[2] = wide ? "P/ MODO DE TESTE" : ": TESTE";
      break;
    case Status::Setup:
      if (wide) {
        lines[0] = "CONFIGURAR WI-FI";
        lines[1] = "CONECTE NO WI-FI";
        lines[2] = "PAINEL-SETUP";
        lines[3] = "E ABRA 192.168.4.1";
      } else {
        lines[0] = "WI-FI:";
        lines[1] = "PAINEL-";
        lines[2] = "SETUP";
      }
      break;
    case Status::Connecting:
      lines[0] = wide ? "CONECTANDO..." : "CONECTANDO";
      lines[1] = wide ? "AO WI-FI" : "WI-FI...";
      break;
    case Status::NoWifi:
      lines[0] = "SEM WI-FI";
      lines[1] = wide ? "TENTANDO DE NOVO" : "BOOT 5 S:";
      lines[2] = wide ? "SEGURE BOOT 5 S" : "CONFIGURAR";
      lines[3] = wide ? "P/ TROCAR A REDE" : nullptr;
      break;
    case Status::WaitingServer:
      lines[0] = "WI-FI OK";
      lines[1] = wide ? "BUSCANDO DADOS..." : "BUSCANDO";
      break;
    case Status::ServerError:
      if (detail > 0) std::snprintf(code, sizeof(code), "HTTP %d", detail);
      else std::snprintf(code, sizeof(code), "SEM RESPOSTA");
      lines[0] = wide ? "WI-FI OK" : "SERVIDOR";
      lines[1] = wide ? "SERVIDOR FALHOU" : "FALHOU";
      lines[2] = code;
      break;
  }
  int count = 0;
  while (count < 4 && lines[count]) ++count;
  const int lineHeight = 9;
  const int top = (height - (count * lineHeight - 2)) / 2;
  Commands commands;
  for (int i = 0; i < count; ++i) {
    commands.text((width - textWidth(lines[i], 1)) / 2, top + i * lineHeight, lines[i], i == 0 ? 0xFFD000 : 0xC8C8C8);
  }
  commands.render(width, height, sink);
}

void orderColor(uint8_t order, uint8_t& red, uint8_t& green, uint8_t& blue) {
  // Cada ordem diz qual cor o módulo acende em suas linhas R, G e B.
  static constexpr uint8_t channels[6][3] = {{0, 1, 2}, {0, 2, 1}, {1, 0, 2}, {1, 2, 0}, {2, 0, 1}, {2, 1, 0}};
  if (order == 0 || order > 5) return;
  const uint8_t source[3] = {red, green, blue};
  red = source[channels[order][0]];
  green = source[channels[order][1]];
  blue = source[channels[order][2]];
}

uint8_t limitBrightness(uint8_t percent, uint8_t maximum) {
  const uint8_t ceiling = std::max<uint8_t>(5, std::min<uint8_t>(100, maximum));
  return std::max<uint8_t>(5, std::min(percent, ceiling));
}

uint8_t brightnessLevel(uint8_t percent) {
  return static_cast<uint8_t>((std::min<unsigned>(100, percent) * 255 + 50) / 100);
}

}

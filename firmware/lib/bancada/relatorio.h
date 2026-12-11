#pragma once

#include <stddef.h>
#include <stdint.h>

namespace panel {

// Dados do comando serial "relatorio". Preenchidos pelo firmware, formatados aqui.
struct Report {
  const char* version;
  const char* build;
  const char* preset;
  const char* driver;
  int width;
  int height;
  int clockMhz;
  const char* mode;          // normal, teste ou portal
  uint32_t uptimeS;
  uint32_t freeHeap;
  uint32_t minFreeHeap;
  bool lowHeap;              // heap livre ficou abaixo de 30 KB em algum momento
  const char* resetReason;
  const char* wifi;          // conectado, conectando, sem rede, portal, desligado
  int rssi;
  uint32_t reconnects;
  const char* url;
  int lastHttp;              // 0 = nenhuma resposta
  long lastUpdateAgeS;       // -1 = nenhuma lista aceita
  uint32_t listsAccepted;
  uint32_t screensInList;
  uint32_t failures;
  uint32_t loopsPerSecondX10;
  uint32_t drawsPerSecondX10;
  uint32_t slowestDrawMs;
  uint8_t brightnessPercent;
  uint8_t brightnessMax;
  const char* variant;       // normal ou leve (variantes de memória, docs/PROGRESSO.md)
  int colorBits;             // profundidade de cor do DMA por canal
  bool singleList;           // true = uma lista de desenho só (variante leve)
  uint32_t heapAfterDma;     // heap livre logo depois de alocar o DMA do painel
};

// Escreve um bloco curto para colar numa conversa. Retorna o tamanho escrito (sem o '\0').
size_t formatReport(const Report& report, char* output, size_t size);

// Aceita só https://host[/caminho], até 120 caracteres, sem espaços nem aspas.
// allowHttp libera http:// para desenvolvimento local (DEV_INSECURE).
bool validServerUrl(const char* url, bool allowHttp);

}

#include "relatorio.h"

#include <cstdio>
#include <cstring>

namespace panel {

size_t formatReport(const Report& r, char* output, size_t size) {
  if (!output || !size) return 0;
  char age[24];
  if (r.lastUpdateAgeS < 0) std::snprintf(age, sizeof(age), "nunca");
  else std::snprintf(age, sizeof(age), "ha %ld s", r.lastUpdateAgeS);
  const int written = std::snprintf(output, size,
    "=== RELATORIO PAINEL ===\n"
    "versao: %s (%s)\n"
    "preset: %s %dx%d driver=%s clock=%dMHz\n"
    "modo: %s ligado_ha=%lu s reset=%s\n"
    "heap: livre=%lu min=%lu%s\n"
    "wifi: %s rssi=%d reconexoes=%lu\n"
    "url: %s\n"
    "http: ultimo=%d atualizado=%s falhas=%lu\n"
    "listas: recebidas=%lu telas=%lu\n"
    "desenho: laco=%lu.%lu/s quadros=%lu.%lu/s mais_lento=%lu ms\n"
    "brilho: %u%% (teto %u%%)\n"
    "memoria: variante=%s cor=%dbits listas=%d apos_dma=%lu\n"
    "=== FIM ===\n",
    r.version, r.build,
    r.preset, r.width, r.height, r.driver, r.clockMhz,
    r.mode, static_cast<unsigned long>(r.uptimeS), r.resetReason,
    static_cast<unsigned long>(r.freeHeap), static_cast<unsigned long>(r.minFreeHeap),
    r.lowHeap ? " ALERTA: heap abaixo de 30 KB" : "",
    r.wifi, r.rssi, static_cast<unsigned long>(r.reconnects),
    r.url,
    r.lastHttp, age, static_cast<unsigned long>(r.failures),
    static_cast<unsigned long>(r.listsAccepted), static_cast<unsigned long>(r.screensInList),
    static_cast<unsigned long>(r.loopsPerSecondX10 / 10), static_cast<unsigned long>(r.loopsPerSecondX10 % 10),
    static_cast<unsigned long>(r.drawsPerSecondX10 / 10), static_cast<unsigned long>(r.drawsPerSecondX10 % 10),
    static_cast<unsigned long>(r.slowestDrawMs),
    unsigned(r.brightnessPercent), unsigned(r.brightnessMax),
    r.variant ? r.variant : "normal", r.colorBits, r.singleList ? 1 : 2,
    static_cast<unsigned long>(r.heapAfterDma));
  if (written < 0) {
    output[0] = '\0';
    return 0;
  }
  return static_cast<size_t>(written) < size ? static_cast<size_t>(written) : size - 1;
}

bool validServerUrl(const char* url, bool allowHttp) {
  if (!url) return false;
  const size_t length = std::strlen(url);
  size_t start;
  if (std::strncmp(url, "https://", 8) == 0) start = 8;
  else if (allowHttp && std::strncmp(url, "http://", 7) == 0) start = 7;
  else return false;
  if (length > 120 || length == start || url[start] == '/' || url[start] == '.') return false;
  for (size_t i = 0; i < length; ++i) {
    const unsigned char ch = static_cast<unsigned char>(url[i]);
    if (ch <= ' ' || ch >= 0x7F || ch == '"' || ch == '\'' || ch == '<' || ch == '>' || ch == '\\') return false;
  }
  // O endereço base não leva consulta nem fragmento: o firmware acrescenta /painel?w=..&h=..
  return !std::strchr(url, '?') && !std::strchr(url, '#');
}

}

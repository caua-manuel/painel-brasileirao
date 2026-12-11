// Tarefa de rede: Wi-Fi com espera crescente, relógio por NTP e consulta HTTPS ao Worker.
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <algorithm>
#include <ctime>
#include <bancada.h>
#include "estado.h"
#include "worker_roots.h"

namespace {

class HttpBody final : public panel::ByteInput {
 public:
  HttpBody(WiFiClient& client, int length) : client_(client), remaining_(length), startedAt_(millis()) {}

  int read() override {
    if (remaining_ == 0) return -1;
    while (millis() - startedAt_ < HTTP_TIMEOUT_MS) {
      if (client_.available()) {
        const int byte = client_.read();
        if (byte < 0) return -2;
        if (remaining_ > 0) --remaining_;
        return byte;
      }
      if (!client_.connected()) return remaining_ < 0 ? -1 : -2;
      delay(1);
    }
    return -2;
  }

 private:
  WiFiClient& client_;
  int remaining_;
  uint32_t startedAt_;
};

struct PanelResponse {
  int status;
  bool accepted;
};

template <typename Consume>
PanelResponse requestPanel(WiFiClient& transport, const char* url, Consume consume) {
  HTTPClient http;
  http.useHTTP10(true); // O corpo pode ser lido diretamente, sem moldura de chunks.
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
  if (!http.begin(transport, url)) return {0, false};
  const char* headers[] = {"Transfer-Encoding", "Content-Encoding"};
  http.collectHeaders(headers, 2);
  http.addHeader("Accept-Encoding", "identity");
  const int status = http.GET();
  const int length = http.getSize();
  const auto transfer = http.header("Transfer-Encoding");
  const auto encoding = http.header("Content-Encoding");
  bool ok = false;
  if (status == HTTP_CODE_OK && length <= static_cast<int>(panel::maxPayloadBytes) &&
      (transfer.isEmpty() || transfer.equalsIgnoreCase("identity")) &&
      (encoding.isEmpty() || encoding.equalsIgnoreCase("identity"))) {
    if (auto* stream = http.getStreamPtr()) {
      HttpBody body(*stream, length);
      ok = consume(body);
    }
  }
  http.end();
  return {status, ok};
}

template <typename Consume>
PanelResponse loadPanel(const char* url, Consume consume) {
#if DEV_INSECURE
  if (strncmp(url, "http://", 7) == 0) {
    WiFiClient plain;
    return requestPanel(plain, url, consume);
  }
#endif
  if (strncmp(url, "https://", 8) != 0 || !url[8]) return {0, false};
  WiFiClientSecure tls;
  tls.setHandshakeTimeout(HTTP_TIMEOUT_MS / 1000);
#if DEV_INSECURE
  tls.setInsecure();
#else
  tls.setCACert(WORKER_ROOTS);
#endif
  return requestPanel(tls, url, consume);
}

#if PANEL_SINGLE_LIST
class MemoryInput final : public panel::ByteInput {
 public:
  MemoryInput(const char* data, size_t length) : data_(data), length_(length) {}
  int read() override { return position_ < length_ ? static_cast<unsigned char>(data_[position_++]) : -1; }

 private:
  const char* data_;
  size_t length_;
  size_t position_ = 0;
};

// Copia o corpo inteiro para shared.raw, sem trava. Recusa corpo truncado ou acima do limite do contrato.
bool readRaw(panel::ByteInput& body, size_t& length) {
  length = 0;
  for (;;) {
    const int byte = body.read();
    if (byte == -1) return length > 0;
    if (byte < 0 || length == sizeof(shared.raw)) return false;
    shared.raw[length++] = static_cast<char>(byte);
  }
}

// Decodifica o corpo sobre a lista única, com a trava e sem gol na tela (o gol termina antes).
// A decodificação parte da memória, por isso leva milissegundos e o laço de desenho perde no máximo um quadro.
bool publishRaw(size_t length, uint32_t& pollMs, uint32_t& screens) {
  for (;;) {
    xSemaphoreTake(shared.lock, portMAX_DELAY);
    if (!shared.goal && !shared.pending) break;
    xSemaphoreGive(shared.lock);
    delay(FRAME_INTERVAL_MS);
  }
  auto& list = shared.lists[0];
  MemoryInput input(shared.raw, length);
  const bool ok = panel::readList(input, list);
  if (ok) {
    // O teto do preset protege a fonte mesmo que o servidor peça brilho maior.
    list.brightness = panel::limitBrightness(list.brightness, HW_BRIGHTNESS_MAX);
    pollMs = list.pollMs;
    screens = list.length;
  } else {
    // A lista ficou pela metade: o painel apaga até a próxima resposta válida (risco aceito na variante leve).
    list.length = 0;
  }
  if (ok || stats.everAccepted) {
    shared.receivedAt = millis();
    shared.pending = true;
  }
  xSemaphoreGive(shared.lock);
  return ok;
}
#endif

// Uma linha por ciclo de consulta (20 s por padrão) ou por tentativa de Wi-Fi com espera crescente.
void logNetwork(const char* state, int status) {
  const long age = stats.everAccepted ? static_cast<long>((millis() - stats.acceptedAt) / 1000U) : -1L;
  Serial.printf("painel %s http=%d telas=%lu heap=%lu min=%lu idade_s=%ld rssi=%d\n", state, status,
    static_cast<unsigned long>(stats.screens), static_cast<unsigned long>(ESP.getFreeHeap()),
    static_cast<unsigned long>(ESP.getMinFreeHeap()), age, WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0);
}

}

void networkTask(void*) {
  if (!settings.ssid[0]) {
    Serial.println("Sem rede Wi-Fi salva. Segure BOOT por 5 s ou digite portal.");
    stats.net = Net::NoWifi;
    vTaskDelete(nullptr);
    return;
  }
  char url[192];
  size_t size = strlen(settings.url);
  while (size && settings.url[size - 1] == '/') --size;
  const int written = snprintf(url, sizeof(url), "%.*s/painel?w=%d&h=%d", static_cast<int>(size), settings.url, PANEL_WIDTH, PANEL_HEIGHT);
  if (written < 0 || written >= static_cast<int>(sizeof(url))) {
    Serial.println("URL do servidor longa demais.");
    vTaskDelete(nullptr);
    return;
  }
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
  stats.net = Net::Connecting;
  uint32_t wifiWait = WIFI_RETRY_MIN_MS;
  uint32_t pollMs = 20000;
  bool everConnected = false;
#if !DEV_INSECURE
  bool ntpStarted = false;
  bool loggedNtp = false;
#endif

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      WiFi.begin(settings.ssid, settings.password);
      const uint32_t startedAt = millis();
      while (WiFi.status() != WL_CONNECTED && millis() - startedAt < wifiWait) delay(100);
      if (WiFi.status() != WL_CONNECTED) {
        stats.net = Net::NoWifi;
        logNetwork("sem_wifi", 0);
        wifiWait = std::min(wifiWait * 2, WIFI_RETRY_MAX_MS);
        continue;
      }
      if (everConnected) ++stats.reconnects;
      everConnected = true;
      Serial.printf("wifi conectado ip=%s rssi=%d\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
    }
    wifiWait = WIFI_RETRY_MIN_MS;
    if (stats.net == Net::Connecting || stats.net == Net::NoWifi) stats.net = Net::WaitingServer;
#if !DEV_INSECURE
    if (!ntpStarted) {
      configTime(0, 0, NTP_SERVER);
      ntpStarted = true;
    }
    if (time(nullptr) < 1704067200) {
      if (!loggedNtp) {
        logNetwork("ntp", 0);
        loggedNtp = true;
      }
      delay(1000);
      continue;
    }
#endif

#if PANEL_SINGLE_LIST
    size_t rawLength = 0;
    PanelResponse response = loadPanel(url, [&](panel::ByteInput& body) { return readRaw(body, rawLength); });
    uint32_t screens = 0;
    if (response.accepted) response.accepted = publishRaw(rawLength, pollMs, screens);
    stats.lastHttp = response.status;
    if (response.accepted) {
      const uint32_t receivedAt = millis();
      stats.screens = screens;
      ++stats.accepted;
      stats.acceptedAt = receivedAt;
      stats.everAccepted = true;
      stats.net = Net::Online;
    } else {
      ++stats.failures;
      stats.net = Net::ServerError;
    }
#else
    // O buffer livre fica reservado até a tarefa de rede publicar a próxima resposta válida.
    unsigned next;
    for (;;) {
      xSemaphoreTake(shared.lock, portMAX_DELAY);
      const bool pending = shared.pending;
      next = 1U - shared.active;
      xSemaphoreGive(shared.lock);
      if (!pending) break;
      delay(FRAME_INTERVAL_MS);
    }
    auto& candidate = shared.lists[next];
    const PanelResponse response = loadPanel(url, [&](panel::ByteInput& body) { return panel::readList(body, candidate); });
    stats.lastHttp = response.status;
    if (response.accepted) {
      // O teto do preset protege a fonte mesmo que o servidor peça brilho maior.
      candidate.brightness = panel::limitBrightness(candidate.brightness, HW_BRIGHTNESS_MAX);
      const uint32_t receivedAt = millis();
      pollMs = candidate.pollMs;
      stats.screens = candidate.length;
      ++stats.accepted;
      stats.acceptedAt = receivedAt;
      stats.everAccepted = true;
      stats.net = Net::Online;
      xSemaphoreTake(shared.lock, portMAX_DELAY);
      shared.receivedAt = receivedAt;
      shared.pending = true;
      xSemaphoreGive(shared.lock);
    } else {
      ++stats.failures;
      stats.net = Net::ServerError;
    }
#endif
    checkHeap();
    logNetwork(response.accepted ? "ok" : "falha", response.status);
    const uint32_t startedAt = millis();
    while (WiFi.status() == WL_CONNECTED && millis() - startedAt < pollMs) delay(100);
  }
}

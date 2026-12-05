#include <Arduino.h>
#include <ESP32-HUB75-MatrixPanel-I2S-DMA.h>
#include <ESP32-HUB75-VirtualMatrixPanel_T.hpp>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <algorithm>
#include <ctime>
#include <payload.h>
#include <rotation.h>
#include "config.h"
#include "worker_roots.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";
constexpr char SERVER_URL[] = "";
#endif

namespace {

HUB75_I2S_CFG matrixConfig() {
  const HUB75_I2S_CFG::i2s_pins pins = {HUB75_R1, HUB75_G1, HUB75_B1, HUB75_R2, HUB75_G2, HUB75_B2,
    HUB75_A, HUB75_B, HUB75_C, HUB75_D, HUB75_E, HUB75_LAT, HUB75_OE, HUB75_CLK};
  return {MODULE_WIDTH, MODULE_HEIGHT, PANEL_ROWS * PANEL_COLUMNS, pins, HUB75_I2S_CFG::HUB75_DRIVER};
}

MatrixPanel_I2S_DMA display(matrixConfig());
#if PANEL_2X2
VirtualMatrixPanel_T<HUB75_CHAIN> layout(PANEL_ROWS, PANEL_COLUMNS, MODULE_WIDTH, MODULE_HEIGHT);
#endif

class MatrixSink final : public panel::PixelSink {
 public:
  void clear(int, int) override { display.clearScreen(); }

  void setPixel(int x, int y, uint8_t red, uint8_t green, uint8_t blue) override {
#if PANEL_2X2
    layout.drawPixelRGB888(x, y, red, green, blue);
#else
    display.drawPixelRGB888(x, y, red, green, blue);
#endif
  }
};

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

struct SharedLists {
  panel::DrawList lists[2];
  SemaphoreHandle_t lock;
  unsigned active;
  bool pending;
  uint32_t receivedAt;
};

SharedLists shared{};
MatrixSink pixels;
bool displayReady;

struct NetworkSettings { const char* base; const char* ssid; const char* password; };
NetworkSettings networkSettings{SERVER_URL, WIFI_SSID, WIFI_PASSWORD};

struct PanelResponse {
  int status;
  bool accepted;
};

PanelResponse requestPanel(WiFiClient& transport, const char* url, panel::DrawList& candidate) {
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
      ok = panel::readList(body, candidate);
    }
  }
  http.end();
  return {status, ok};
}

PanelResponse loadPanel(const char* url, panel::DrawList& candidate) {
#if DEV_INSECURE
  if (strncmp(url, "http://", 7) == 0) {
    WiFiClient plain;
    return requestPanel(plain, url, candidate);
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
  return requestPanel(tls, url, candidate);
}

void logNetwork(const char* state, int status, bool received, uint32_t receivedAt) {
  const long age = received ? static_cast<long>((millis() - receivedAt) / 1000U) : -1L;
  Serial.printf("painel %s http=%d heap=%lu min=%lu idade_s=%ld\n", state, status,
    static_cast<unsigned long>(ESP.getFreeHeap()), static_cast<unsigned long>(ESP.getMinFreeHeap()), age);
}

void networkTask(void* context) {
  const auto& settings = *static_cast<NetworkSettings*>(context);
  if (!settings.ssid[0] || !settings.base[0]) {
    Serial.println("Configure o servidor e as credenciais Wi-Fi locais para consultar o painel.");
    vTaskDelete(nullptr);
    return;
  }
  char url[256];
  size_t size = strlen(settings.base);
  while (size && settings.base[size - 1] == '/') --size;
  const int written = snprintf(url, sizeof(url), "%.*s/painel?w=%d&h=%d", static_cast<int>(size), settings.base, PANEL_WIDTH, PANEL_HEIGHT);
  if (written < 0 || written >= static_cast<int>(sizeof(url))) {
    vTaskDelete(nullptr);
    return;
  }
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
  uint32_t wifiWait = WIFI_RETRY_MIN_MS;
  uint32_t pollMs = 20000;
  bool received = false;
  uint32_t receivedAt = 0;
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
        logNetwork("wifi", 0, received, receivedAt);
        wifiWait = std::min(wifiWait * 2, WIFI_RETRY_MAX_MS);
        continue;
      }
    }
    wifiWait = WIFI_RETRY_MIN_MS;
#if !DEV_INSECURE
    if (!ntpStarted) {
      configTime(0, 0, NTP_SERVER);
      ntpStarted = true;
    }
    if (time(nullptr) < 1704067200) {
      if (!loggedNtp) {
        logNetwork("ntp", 0, received, receivedAt);
        loggedNtp = true;
      }
      delay(1000);
      continue;
    }
#endif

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
    const PanelResponse response = loadPanel(url, shared.lists[next]);
    if (response.accepted) {
      receivedAt = millis();
      received = true;
      pollMs = shared.lists[next].pollMs;
      xSemaphoreTake(shared.lock, portMAX_DELAY);
      shared.receivedAt = receivedAt;
      shared.pending = true;
      xSemaphoreGive(shared.lock);
    }
    logNetwork(response.accepted ? "ok" : "falha", response.status, received, receivedAt);
    const uint32_t startedAt = millis();
    while (WiFi.status() == WL_CONNECTED && millis() - startedAt < pollMs) delay(100);
  }
}

}

void setup() {
  Serial.begin(115200);
  displayReady = display.begin();
  if (displayReady) {
#if PANEL_2X2
    layout.setDisplay(display);
#endif
    display.setBrightness8(140);
    display.clearScreen();
  } else Serial.println("Falha ao inicializar HUB75.");

  shared.lock = xSemaphoreCreateMutex();
  if (!shared.lock || xTaskCreate(networkTask, "panel-network", 8192, &networkSettings, 1, nullptr) != pdPASS) {
    Serial.println("Falha ao iniciar a rede.");
  }
  // O loop de desenho deve progredir sem depender da conexão TLS da outra tarefa.
  enableLoopWDT();
}

void loop() {
  static panel::Rotation rotation;
  static panel::FrameState drawn{panel::noScreen, 0, 0, false, false};
  static int drawnOffset = 0;
  if (shared.lock && xSemaphoreTake(shared.lock, 0) == pdTRUE) {
    const uint32_t now = millis();
    auto frame = rotation.frame(now);
    bool changed = false;
    const auto& pending = shared.lists[1U - shared.active];
    if (shared.pending && (!frame.goal || pending.standby || pending.length == 0)) {
      shared.active = 1U - shared.active;
      shared.pending = false;
      rotation.accept(shared.lists[shared.active], now, shared.receivedAt);
      frame = rotation.frame(now);
      changed = true;
    }
    if (displayReady) {
      if (frame.brightness != drawn.brightness) display.setBrightness8(frame.brightness);
      const auto& list = shared.lists[shared.active];
      const bool hasScreen = frame.index != panel::noScreen;
      const auto view = hasScreen ? list.view(frame.index) : panel::ScreenView{};
      const int offset = view.scrolling ? panel::scrollOffset(view.scroll, frame.elapsed) : 0;
      if (changed || frame.index != drawn.index || offset != drawnOffset || frame.stale != drawn.stale) {
        if (hasScreen) panel::render(view, PANEL_WIDTH, PANEL_HEIGHT, frame.elapsed, pixels);
        else display.clearScreen();
        if (frame.stale) pixels.setPixel(PANEL_WIDTH - 1, 0, 255, 0, 0);
        drawn = frame;
        drawnOffset = offset;
      } else {
        drawn.brightness = frame.brightness;
      }
    }
    xSemaphoreGive(shared.lock);
  }
  delay(FRAME_INTERVAL_MS);
}

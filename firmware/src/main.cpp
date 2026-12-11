#include <Arduino.h>
#include <ESP32-HUB75-MatrixPanel-I2S-DMA.h>
#include <ESP32-HUB75-VirtualMatrixPanel_T.hpp>
#include <Preferences.h>
#include <WiFi.h>
#include <esp_system.h>
#include <bancada.h>
#include <payload.h>
#include <relatorio.h>
#include <rotation.h>
#include "estado.h"

// secrets.h é opcional e só serve para quem compila localmente: vira o padrão quando a NVS está vazia.
#if __has_include("secrets.h")
#include "secrets.h"
#else
constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";
constexpr char SERVER_URL[] = "";
#endif

Settings settings{};
Stats stats{};
SharedLists shared{};

namespace {

// ---------------------------------------------------------------- painel

constexpr HUB75_I2S_CFG::clk_speed clockSpeed() {
  return HW_CLOCK_MHZ == 20 ? HUB75_I2S_CFG::HZ_20M
       : HW_CLOCK_MHZ == 15 ? HUB75_I2S_CFG::HZ_15M
       : HW_CLOCK_MHZ == 10 ? HUB75_I2S_CFG::HZ_10M
                            : HUB75_I2S_CFG::HZ_8M;
}

// Varredura 1/8 ("four scan"): eletricamente o módulo é uma cadeia com o dobro da largura e metade da altura.
constexpr int DMA_WIDTH = HW_SCAN == 8 ? MODULE_WIDTH * 2 : MODULE_WIDTH;
constexpr int DMA_HEIGHT = HW_SCAN == 8 ? MODULE_HEIGHT / 2 : MODULE_HEIGHT;
using ScanMapping = ScanTypeMapping<HW_SCAN == 8 ? FOUR_SCAN_32PX_HIGH : STANDARD_TWO_SCAN>;

HUB75_I2S_CFG matrixConfig() {
  const HUB75_I2S_CFG::i2s_pins pins = {HW_R1, HW_G1, HW_B1, HW_R2, HW_G2, HW_B2,
    HW_A, HW_B, HW_C, HW_D, HW_E, HW_LAT, HW_OE, HW_CLK};
  return HUB75_I2S_CFG(DMA_WIDTH, DMA_HEIGHT, PANEL_ROWS * PANEL_COLUMNS, pins, HUB75_I2S_CFG::HW_DRIVER,
    HUB75_I2S_CFG::TYPE138, false, clockSpeed(), HW_LATCH_BLANKING, HW_CLKPHASE != 0);
}

MatrixPanel_I2S_DMA display(matrixConfig());
VirtualMatrixPanel_T<HW_CHAIN, ScanMapping> layout(PANEL_ROWS, PANEL_COLUMNS, MODULE_WIDTH, MODULE_HEIGHT);

class MatrixSink final : public panel::PixelSink {
 public:
  void clear(int, int) override { display.clearScreen(); }

  void setPixel(int x, int y, uint8_t red, uint8_t green, uint8_t blue) override {
    panel::orderColor(HW_COLOR_ORDER, red, green, blue);
    layout.drawPixelRGB888(x, y, red, green, blue);
  }
};

MatrixSink pixels;
bool displayReady = false;
uint8_t brightnessPercent = HW_BRIGHTNESS_BOOT;
uint32_t heapAfterDma = 0;

void setBrightness(uint8_t percent) {
  brightnessPercent = percent;
  if (displayReady) display.setBrightness8(panel::brightnessLevel(percent));
}

// ---------------------------------------------------------------- ajustes (NVS)

constexpr char NVS_NAMESPACE[] = "painel";

void copyText(char* destination, size_t size, const char* source) {
  strncpy(destination, source ? source : "", size - 1);
  destination[size - 1] = '\0';
}

void loadSettings() {
  copyText(settings.ssid, sizeof(settings.ssid), WIFI_SSID);
  copyText(settings.password, sizeof(settings.password), WIFI_PASSWORD);
  copyText(settings.url, sizeof(settings.url), SERVER_URL[0] ? SERVER_URL : DEFAULT_SERVER_URL);
  Preferences preferences;
  if (!preferences.begin(NVS_NAMESPACE, true)) return;
  if (preferences.isKey("ssid")) {
    preferences.getString("ssid", settings.ssid, sizeof(settings.ssid));
    preferences.getString("senha", settings.password, sizeof(settings.password));
  }
  if (preferences.isKey("url")) preferences.getString("url", settings.url, sizeof(settings.url));
  preferences.end();
  if (!panel::validServerUrl(settings.url, DEV_INSECURE)) copyText(settings.url, sizeof(settings.url), DEFAULT_SERVER_URL);
}

bool takePortalRequest() {
  Preferences preferences;
  if (!preferences.begin(NVS_NAMESPACE, false)) return false;
  const bool requested = preferences.getBool("portal", false);
  if (requested) preferences.remove("portal");
  preferences.end();
  return requested;
}

[[noreturn]] void restartIntoPortal(bool forget) {
  Preferences preferences;
  if (preferences.begin(NVS_NAMESPACE, false)) {
    if (forget) {
      preferences.remove("ssid");
      preferences.remove("senha");
    }
    preferences.putBool("portal", true);
    preferences.end();
  }
  Serial.println("Reiniciando no portal de Wi-Fi...");
  delay(200);
  ESP.restart();
  for (;;) {}
}

// ---------------------------------------------------------------- modos e diagnóstico

enum class Mode : uint8_t { Normal, Test, Portal };
Mode mode = Mode::Normal;
bool networkStarted = false;
bool forceRedraw = true;
uint32_t testStartedAt = 0;

struct DrawStats {
  uint32_t windowStart = 0;
  uint32_t loops = 0;
  uint32_t draws = 0;
  uint32_t loopsX10 = 0;
  uint32_t drawsX10 = 0;
  uint32_t slowestMs = 0;
} drawStats;

const char* resetReason() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "energia";
    case ESP_RST_EXT: return "pino_EN";
    case ESP_RST_SW: return "software";
    case ESP_RST_PANIC: return "erro_panic";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT: return "watchdog";
    case ESP_RST_BROWNOUT: return "queda_de_tensao";
    case ESP_RST_DEEPSLEEP: return "deep_sleep";
    default: return "outro";
  }
}

const char* modeName() {
  return mode == Mode::Test ? "teste" : mode == Mode::Portal ? "portal" : "normal";
}

const char* wifiState() {
  if (mode == Mode::Portal) return "portal_Painel-Setup";
  if (!networkStarted) return "desligado";
  if (WiFi.status() == WL_CONNECTED) return "conectado";
  if (!settings.ssid[0]) return "sem_rede_salva";
  return stats.net == Net::NoWifi ? "sem_conexao" : "conectando";
}

void printReport() {
  panel::Report report{};
  report.version = FIRMWARE_VERSION;
  report.build = FIRMWARE_BUILD;
  report.preset = HW_PRESET_NAME;
  report.driver = HW_STR(HW_DRIVER);
  report.width = PANEL_WIDTH;
  report.height = PANEL_HEIGHT;
  report.clockMhz = HW_CLOCK_MHZ;
  report.mode = modeName();
  report.uptimeS = millis() / 1000;
  report.freeHeap = ESP.getFreeHeap();
  report.minFreeHeap = ESP.getMinFreeHeap();
  report.lowHeap = stats.lowHeap;
  report.resetReason = resetReason();
  report.wifi = wifiState();
  report.rssi = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  report.reconnects = stats.reconnects;
  report.url = settings.url;
  report.lastHttp = stats.lastHttp;
  report.lastUpdateAgeS = stats.everAccepted ? static_cast<long>((millis() - stats.acceptedAt) / 1000U) : -1L;
  report.listsAccepted = stats.accepted;
  report.screensInList = stats.screens;
  report.failures = stats.failures;
  report.loopsPerSecondX10 = drawStats.loopsX10;
  report.drawsPerSecondX10 = drawStats.drawsX10;
  report.slowestDrawMs = drawStats.slowestMs;
  report.brightnessPercent = brightnessPercent;
  report.brightnessMax = HW_BRIGHTNESS_MAX;
  report.variant = FIRMWARE_VARIANT;
  report.colorBits = PANEL_COLOR_BITS;
  report.singleList = PANEL_SINGLE_LIST != 0;
  report.heapAfterDma = heapAfterDma;
  char text[900];
  panel::formatReport(report, text, sizeof(text));
  Serial.print(text);
}

void enterTest() {
  if (mode == Mode::Portal) {
    Serial.println("O modo de teste nao roda junto com o portal. Reinicie a placa e aperte BOOT logo apos ligar.");
    return;
  }
  mode = Mode::Test;
  testStartedAt = millis();
  forceRedraw = true;
  setBrightness(HW_BRIGHTNESS_BOOT);
  Serial.println("modo de teste: 9 telas de 3 s em ciclo. Aperte BOOT (ou digite sair) para sair.");
}

void leaveTest() {
  if (mode != Mode::Test) return;
  if (!networkStarted) {
    Serial.println("Saindo do modo de teste: reiniciando.");
    delay(100);
    ESP.restart();
  }
  mode = Mode::Normal;
  forceRedraw = true;
  Serial.println("modo de teste encerrado.");
}

void printHelp() {
  Serial.println("Comandos: relatorio, teste, sair, portal, esquecer, reiniciar, ajuda");
}

void runCommand(const char* command) {
  if (!strcmp(command, "relatorio")) printReport();
  else if (!strcmp(command, "teste")) enterTest();
  else if (!strcmp(command, "sair")) leaveTest();
  else if (!strcmp(command, "portal")) restartIntoPortal(false);
  else if (!strcmp(command, "esquecer")) restartIntoPortal(true);
  else if (!strcmp(command, "reiniciar")) ESP.restart();
  else if (!strcmp(command, "ajuda")) printHelp();
  else {
    Serial.printf("Comando desconhecido: %s\n", command);
    printHelp();
  }
}

void pollSerial() {
  static char line[24];
  static size_t length = 0;
  while (Serial.available()) {
    const int ch = Serial.read();
    if (ch == '\n' || ch == '\r') {
      line[length] = '\0';
      if (length) runCommand(line);
      length = 0;
    } else if (length < sizeof(line) - 1 && ch > ' ') {
      line[length++] = static_cast<char>(tolower(ch));
    }
  }
}

void checkButton(uint32_t now) {
  static bool wasPressed = false;
  static bool armed = false;  // o aperto que abriu o modo de teste precisa ser solto antes
  static uint32_t pressedAt = 0;
  const bool pressed = digitalRead(BOOT_BUTTON) == LOW;
  if (pressed && !wasPressed) pressedAt = now;
  if (mode == Mode::Test) {
    if (!pressed && wasPressed && armed) leaveTest();
    if (!pressed) armed = true;
  } else {
    armed = false;
    if (mode == Mode::Normal && pressed && now - pressedAt >= BOOT_PORTAL_HOLD_MS) restartIntoPortal(false);
  }
  wasPressed = pressed;
}

void measure(uint32_t now) {
  ++drawStats.loops;
  if (now - drawStats.windowStart >= 10000) {
    drawStats.loopsX10 = drawStats.loops;
    drawStats.drawsX10 = drawStats.draws;
    drawStats.loops = drawStats.draws = 0;
    drawStats.windowStart = now;
    checkHeap();
  }
}

template <typename Draw>
void timedDraw(Draw draw) {
  const uint32_t started = millis();
  draw();
  const uint32_t elapsed = millis() - started;
  if (elapsed > drawStats.slowestMs) drawStats.slowestMs = elapsed;
  ++drawStats.draws;
}

// ---------------------------------------------------------------- desenho

panel::Status statusFor(Net net) {
  switch (net) {
    case Net::NoWifi: return panel::Status::NoWifi;
    case Net::WaitingServer:
    case Net::Online: return panel::Status::WaitingServer;
    case Net::ServerError: return panel::Status::ServerError;
    case Net::Portal: return panel::Status::Setup;
    default: return panel::Status::Connecting;
  }
}

// Desenha um aviso local só quando ele muda.
void showStatus(panel::Status status, int detail) {
  static int drawnKey = -1;
  const int key = static_cast<int>(status) * 1000 + (detail % 1000 + 1000) % 1000;
  if (!displayReady || (!forceRedraw && key == drawnKey)) return;
  setBrightness(HW_BRIGHTNESS_BOOT);
  timedDraw([&] { panel::drawStatus(status, PANEL_WIDTH, PANEL_HEIGHT, detail, pixels); });
  drawnKey = key;
  forceRedraw = false;
}

void drawTestMode(uint32_t now) {
  static size_t drawnIndex = panel::testScreenCount;
  const size_t index = ((now - testStartedAt) / panel::testScreenMs) % panel::testScreenCount;
  if (!displayReady || (!forceRedraw && index == drawnIndex)) return;
  timedDraw([&] { panel::drawTestScreen(index, PANEL_WIDTH, PANEL_HEIGHT, MODULE_WIDTH, MODULE_HEIGHT, pixels); });
  Serial.printf("teste %u/%u: %s\n", unsigned(index + 1), unsigned(panel::testScreenCount), panel::testScreenName(index));
  drawnIndex = index;
  forceRedraw = false;
}

void drawNormal(uint32_t now) {
  static panel::Rotation rotation;
  static panel::FrameState drawn{panel::noScreen, 0, 0, false, false};
  static int drawnOffset = 0;
  static bool hasList = false;
  if (!shared.lock || xSemaphoreTake(shared.lock, 0) != pdTRUE) return;
  auto frame = rotation.frame(now);
  bool changed = forceRedraw;
#if PANEL_SINGLE_LIST
  // A rede só reescreve a lista única com a trava e sem gol na tela; a rotação recomeça nela.
  shared.goal = hasList && frame.goal;
  if (shared.pending) {
    shared.pending = false;
#else
  const auto& pending = shared.lists[1U - shared.active];
  if (shared.pending && (!frame.goal || pending.standby || pending.length == 0)) {
    shared.active = 1U - shared.active;
    shared.pending = false;
#endif
    rotation.accept(shared.lists[shared.active], now, shared.receivedAt);
    frame = rotation.frame(now);
    changed = true;
    hasList = true;
  }
  if (!hasList) {
    xSemaphoreGive(shared.lock);
    // Ainda sem nenhuma lista do servidor: mostra o estado da conexão.
    showStatus(settings.ssid[0] ? statusFor(stats.net) : panel::Status::NoWifi, stats.lastHttp);
    return;
  }
  if (displayReady) {
    if (changed || frame.brightness != drawn.brightness) {
      display.setBrightness8(frame.brightness);
      brightnessPercent = static_cast<uint8_t>((frame.brightness * 100 + 127) / 255);
    }
    const auto& list = shared.lists[shared.active];
    const bool hasScreen = frame.index != panel::noScreen;
    const auto view = hasScreen ? list.view(frame.index) : panel::ScreenView{};
    const int offset = view.scrolling ? panel::scrollOffset(view.scroll, frame.elapsed) : 0;
    if (changed || frame.index != drawn.index || offset != drawnOffset || frame.stale != drawn.stale) {
      timedDraw([&] {
        if (hasScreen) panel::render(view, PANEL_WIDTH, PANEL_HEIGHT, frame.elapsed, pixels);
        else display.clearScreen();
        // Aviso discreto: sem resposta válida há mais de 2 min, a última tela continua com um ponto vermelho.
        if (frame.stale) pixels.setPixel(PANEL_WIDTH - 1, 0, 255, 0, 0);
      });
      drawn = frame;
      drawnOffset = offset;
      forceRedraw = false;
    } else {
      drawn.brightness = frame.brightness;
    }
  }
  xSemaphoreGive(shared.lock);
}

}

void checkHeap() {
  if (stats.lowHeap || ESP.getMinFreeHeap() >= LOW_HEAP_BYTES) return;
  stats.lowHeap = true;
  Serial.printf("ALERTA heap baixo: livre=%lu min=%lu (limite %lu)\n", static_cast<unsigned long>(ESP.getFreeHeap()),
    static_cast<unsigned long>(ESP.getMinFreeHeap()), static_cast<unsigned long>(LOW_HEAP_BYTES));
}

bool saveSettings(const char* ssid, const char* password, const char* url) {
  Preferences preferences;
  if (!preferences.begin(NVS_NAMESPACE, false)) return false;
  bool ok = preferences.putString("ssid", ssid) == strlen(ssid);
  // Rede aberta: a NVS grava 0 bytes para uma senha vazia, o que é esperado.
  ok = ok && (preferences.putString("senha", password) == strlen(password));
  ok = ok && preferences.putString("url", url) == strlen(url);
  preferences.end();
  return ok;
}

void setup() {
  Serial.begin(115200);
  pinMode(BOOT_BUTTON, INPUT_PULLUP);
  loadSettings();
  Serial.printf("\nPainel Brasileirao %s (%s) preset=%s %dx%d driver=%s clock=%dMHz scan=1/%d variante=%s cor=%dbits reset=%s\n",
    FIRMWARE_VERSION, FIRMWARE_BUILD, HW_PRESET_NAME, PANEL_WIDTH, PANEL_HEIGHT, HW_STR(HW_DRIVER),
    HW_CLOCK_MHZ, HW_SCAN, FIRMWARE_VARIANT, PANEL_COLOR_BITS, resetReason());

  displayReady = display.begin();
  if (displayReady) {
    layout.setDisplay(display);
    setBrightness(HW_BRIGHTNESS_BOOT);
    panel::drawStatus(panel::Status::TestHint, PANEL_WIDTH, PANEL_HEIGHT, 0, pixels);
  } else {
    Serial.println("Falha ao inicializar HUB75.");
  }
  heapAfterDma = ESP.getFreeHeap();
  Serial.printf("heap livre=%lu apos o DMA do painel\n", static_cast<unsigned long>(heapAfterDma));

  // Janela do modo de teste: apertar BOOT (ou digitar "teste") logo depois de ligar.
  // Segurar BOOT no instante em que a placa liga faz o ESP32 entrar no modo de gravação, por isso a janela.
  Serial.println("Aperte BOOT agora (ou digite teste) para o modo de teste.");
  const uint32_t windowStart = millis();
  while (millis() - windowStart < BOOT_TEST_WINDOW_MS && mode != Mode::Test) {
    if (digitalRead(BOOT_BUTTON) == LOW) enterTest();
    pollSerial();
    delay(20);
  }

  shared.lock = xSemaphoreCreateMutex();
  if (mode != Mode::Test) {
    const bool portal = takePortalRequest() || !settings.ssid[0];
    mode = portal ? Mode::Portal : Mode::Normal;
    forceRedraw = true;
    if (portal) {
      Serial.printf("Sem rede salva ou portal pedido: abrindo o Wi-Fi %s.\n", SETUP_AP_NAME);
      if (xTaskCreate(portalTask, "panel-portal", 8192, nullptr, 1, nullptr) != pdPASS) Serial.println("Falha ao abrir o portal.");
    } else if (!shared.lock || xTaskCreate(networkTask, "panel-network", 8192, nullptr, 1, nullptr) != pdPASS) {
      Serial.println("Falha ao iniciar a rede.");
    } else {
      networkStarted = true;
    }
  }
  printHelp();
  // O loop de desenho deve progredir sem depender da conexão TLS da outra tarefa.
  enableLoopWDT();
}

void loop() {
  const uint32_t now = millis();
  pollSerial();
  checkButton(now);
  measure(now);
  switch (mode) {
    case Mode::Test: drawTestMode(now); break;
    case Mode::Portal: showStatus(panel::Status::Setup, 0); break;
    default: drawNormal(now); break;
  }
  delay(FRAME_INTERVAL_MS);
}

#pragma once

#include <stdint.h>

constexpr char SERVER_URL[] = "";
constexpr uint32_t WIFI_RETRY_MIN_MS = 2000;
constexpr uint32_t WIFI_RETRY_MAX_MS = 60000;
constexpr uint32_t HTTP_TIMEOUT_MS = 5000;
constexpr uint32_t FRAME_INTERVAL_MS = 40;
constexpr char NTP_SERVER[] = "time.cloudflare.com";

#ifndef PANEL_2X2
#define PANEL_2X2 1
#endif

#ifndef DEV_INSECURE
#define DEV_INSECURE 0
#endif

constexpr int MODULE_WIDTH = 64;
constexpr int MODULE_HEIGHT = 32;
constexpr int PANEL_ROWS = PANEL_2X2 ? 2 : 1;
constexpr int PANEL_COLUMNS = PANEL_2X2 ? 2 : 1;
constexpr int PANEL_WIDTH = MODULE_WIDTH * PANEL_COLUMNS;
constexpr int PANEL_HEIGHT = MODULE_HEIGHT * PANEL_ROWS;

// GPIO padrão da biblioteca no ESP32 clássico. E fica desconectado no 64×32 1/16.
constexpr int8_t HUB75_R1 = 25, HUB75_G1 = 26, HUB75_B1 = 27;
constexpr int8_t HUB75_R2 = 14, HUB75_G2 = 12, HUB75_B2 = 13;
constexpr int8_t HUB75_A = 23, HUB75_B = 19, HUB75_C = 5, HUB75_D = 17, HUB75_E = -1;
constexpr int8_t HUB75_LAT = 4, HUB75_OE = 15, HUB75_CLK = 16;

// Opções da biblioteca, incluindo FM6126A para módulos que usam esse chip.
#define HUB75_DRIVER SHIFTREG
#define HUB75_CHAIN CHAIN_TOP_RIGHT_DOWN

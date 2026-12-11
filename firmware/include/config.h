#pragma once

#include <stdint.h>
#include "hardware.h"

// Versão exibida no relatório. A CI acrescenta o commit com -D FIRMWARE_BUILD=\"abc1234\".
#define FIRMWARE_VERSION "1.2.0"
#ifndef FIRMWARE_BUILD
#define FIRMWARE_BUILD "local"
#endif

constexpr uint32_t WIFI_RETRY_MIN_MS = 10000;
constexpr uint32_t WIFI_RETRY_MAX_MS = 60000;
constexpr uint32_t HTTP_TIMEOUT_MS = 5000;
constexpr uint32_t FRAME_INTERVAL_MS = 40;
constexpr char NTP_SERVER[] = "time.cloudflare.com";

// Endereço público do Worker, usado quando o portal e o secrets.h não definem outro.
constexpr char DEFAULT_SERVER_URL[] = "https://painel-brasileirao.painel-brasileirao.workers.dev";
constexpr char SETUP_AP_NAME[] = "Painel-Setup";

// Botão BOOT (GPIO 0): apertar nos primeiros segundos após ligar entra no modo de teste;
// segurar por 5 s durante o uso abre o portal de Wi-Fi.
constexpr int BOOT_BUTTON = 0;
constexpr uint32_t BOOT_TEST_WINDOW_MS = 3000;
constexpr uint32_t BOOT_PORTAL_HOLD_MS = 5000;
constexpr uint32_t PORTAL_TIMEOUT_MS = 10UL * 60UL * 1000UL;
constexpr uint32_t LOW_HEAP_BYTES = 30UL * 1024UL;

// Variante de memória. A "leve" (-D PANEL_LIGHT=1, publicada ao lado de cada preset) troca qualidade
// por RAM sem mudar o contrato: cor do DMA em 6 bits por canal (-D PIXEL_COLOR_DEPTH_BITS=6, lido pela
// biblioteca HUB75) e uma lista de desenho só, com o corpo da resposta guardado em 8 KB brutos
// (-D PANEL_SINGLE_LIST=1). O buffer duplo do DMA já fica desligado nas duas variantes.
#ifndef PANEL_LIGHT
#define PANEL_LIGHT 0
#endif
#ifndef PANEL_SINGLE_LIST
#define PANEL_SINGLE_LIST 0
#endif
#ifdef PIXEL_COLOR_DEPTH_BITS
constexpr int PANEL_COLOR_BITS = PIXEL_COLOR_DEPTH_BITS;
#else
constexpr int PANEL_COLOR_BITS = 8;
#endif
static_assert(!PANEL_LIGHT || (PANEL_SINGLE_LIST && PANEL_COLOR_BITS < 8),
              "A variante leve usa lista única e menos de 8 bits de cor");
static_assert(PANEL_LIGHT || (!PANEL_SINGLE_LIST && PANEL_COLOR_BITS == 8),
              "A variante normal usa listas duplas e 8 bits de cor");
#define FIRMWARE_VARIANT (PANEL_LIGHT ? "leve" : "normal")

#ifndef DEV_INSECURE
#define DEV_INSECURE 0
#endif

constexpr int MODULE_WIDTH = HW_MODULE_W;
constexpr int MODULE_HEIGHT = HW_MODULE_H;
constexpr int PANEL_ROWS = HW_ROWS;
constexpr int PANEL_COLUMNS = HW_COLS;
constexpr int PANEL_WIDTH = MODULE_WIDTH * PANEL_COLUMNS;
constexpr int PANEL_HEIGHT = MODULE_HEIGHT * PANEL_ROWS;

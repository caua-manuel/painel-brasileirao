#pragma once

// Configuração de hardware do painel: pinos, geometria e parâmetros do HUB75.
//
// Cada ambiente do PlatformIO escolhe um PRESET com -D HW_PRESET=<número>.
// Qualquer campo pode ser sobrescrito no ambiente com -D HW_<CAMPO>=<valor>,
// por exemplo -D HW_DRIVER=FM6126A. Assim uma variante não exige um preset novo.
//
// Como criar um preset novo:
//   1. Copie um bloco "#elif HW_PRESET == ..." abaixo, dê o próximo número e preencha os pinos.
//   2. Em platformio.ini, crie [env:meu_preset] com extends = esp32_base e
//      build_flags = ${esp32_base.build_flags} -D HW_PRESET=<número>.
//   3. Para publicar no gravador web, acrescente o ambiente em scripts/firmware-site.mjs.
//
// Campos:
//   HW_PRESET_NAME     identificador curto (aparece no relatório)
//   HW_R1..HW_CLK      GPIO de cada sinal HUB75. -1 deixa o sinal desligado (E em módulos de 32 linhas)
//   HW_MODULE_W/H      tamanho de um módulo (64x32)
//   HW_ROWS/HW_COLS    grade de módulos (2x2 = 128x64; 1x1 = 64x32)
//   HW_CHAIN           ordem do encadeamento (ver desenho no fim do arquivo)
//   HW_SCAN            16 = varredura 1/16 (padrão de 64x32); 8 = 1/8 ("four scan", experimental)
//   HW_DRIVER          chip dos módulos: SHIFTREG, FM6124, FM6126A, ICN2038S, MBI5124, DP3246
//   HW_CLOCK_MHZ       8, 10, 15 ou 20. A biblioteca 3.1.0 trata 10 como 8 e 15 como 16 MHz
//   HW_LATCH_BLANKING  0 = automático (4 até 10 MHz, 8 acima); 1 a 4 manual
//   HW_CLKPHASE        1 = padrão; 0 inverte a fase do clock (alguns módulos)
//   HW_COLOR_ORDER     HW_RGB, HW_RBG, HW_GRB, HW_GBR, HW_BRG ou HW_BGR
//   HW_BRIGHTNESS_MAX  teto em % aplicado ao config.brilho do servidor, para proteger a fonte
//   HW_BRIGHTNESS_BOOT brilho em % antes da primeira resposta do servidor

#define HW_RGB 0
#define HW_RBG 1
#define HW_GRB 2
#define HW_GBR 3
#define HW_BRG 4
#define HW_BGR 5

#define HW_PRESET_PADRAO 1
#define HW_PRESET_ADAPTADOR 2
#define HW_PRESET_TRINITY 3

#ifndef HW_PRESET
#define HW_PRESET HW_PRESET_PADRAO
#endif

#if HW_PRESET == HW_PRESET_PADRAO
// (a) Pinagem padrão da biblioteca ESP32-HUB75-MatrixPanel-DMA 3.1.0 para o ESP32 clássico
//     (WROOM-32 em placa DevKit, ligação com fios). Fonte: src/platforms/esp32/esp32-default-pins.hpp.
#define PRESET_NAME "padrao"
#define PRESET_R1 25
#define PRESET_G1 26
#define PRESET_B1 27
#define PRESET_R2 14
#define PRESET_G2 12
#define PRESET_B2 13
#define PRESET_A 23
#define PRESET_B 19
#define PRESET_C 5
#define PRESET_D 17
#define PRESET_E -1
#define PRESET_LAT 4
#define PRESET_OE 15
#define PRESET_CLK 16

#elif HW_PRESET == HW_PRESET_ADAPTADOR
// (b) Placa adaptadora HUB75 para ESP32-DEVKIT-V1 "esp32-hub75-driver" (rorosaurus), que usa a
//     pinagem ESP32_FORUM_PINOUT da SmartMatrix. Fontes: github.com/rorosaurus/esp32-hub75-driver
//     (README: "connects all 16 pins ... using ESP32_FORUM_PINOUT") e
//     github.com/pixelmatix/SmartMatrix/blob/master/src/MatrixHardware_ESP32_V0.h.
//     A placa liga E ao GPIO 12. Em módulos de 32 linhas o E não é usado: fica -1 para não acionar
//     o GPIO 12, que é pino de inicialização do ESP32.
#define PRESET_NAME "adaptador"
#define PRESET_R1 2
#define PRESET_G1 15
#define PRESET_B1 4
#define PRESET_R2 16
#define PRESET_G2 27
#define PRESET_B2 17
#define PRESET_A 5
#define PRESET_B 18
#define PRESET_C 19
#define PRESET_D 21
#define PRESET_E -1
#define PRESET_LAT 26
#define PRESET_OE 25
#define PRESET_CLK 22

#elif HW_PRESET == HW_PRESET_TRINITY
// (c) ESP32 Trinity (Brian Lough). Usa a pinagem padrão da biblioteca com E no GPIO 18.
//     Fonte: github.com/witnessmenow/ESP32-Trinity, examples/BoardTest/BoardTest.ino (mxconfig.gpio.e = 18).
#define PRESET_NAME "trinity"
#define PRESET_R1 25
#define PRESET_G1 26
#define PRESET_B1 27
#define PRESET_R2 14
#define PRESET_G2 12
#define PRESET_B2 13
#define PRESET_A 23
#define PRESET_B 19
#define PRESET_C 5
#define PRESET_D 17
#define PRESET_E 18
#define PRESET_LAT 4
#define PRESET_OE 15
#define PRESET_CLK 16

#else
#error "HW_PRESET desconhecido. Veja firmware/include/hardware.h."
#endif

// Valores finais. Cada um pode ser sobrescrito por -D no platformio.ini.
#ifndef HW_PRESET_NAME
#define HW_PRESET_NAME PRESET_NAME
#endif
#ifndef HW_R1
#define HW_R1 PRESET_R1
#endif
#ifndef HW_G1
#define HW_G1 PRESET_G1
#endif
#ifndef HW_B1
#define HW_B1 PRESET_B1
#endif
#ifndef HW_R2
#define HW_R2 PRESET_R2
#endif
#ifndef HW_G2
#define HW_G2 PRESET_G2
#endif
#ifndef HW_B2
#define HW_B2 PRESET_B2
#endif
#ifndef HW_A
#define HW_A PRESET_A
#endif
#ifndef HW_B
#define HW_B PRESET_B
#endif
#ifndef HW_C
#define HW_C PRESET_C
#endif
#ifndef HW_D
#define HW_D PRESET_D
#endif
#ifndef HW_E
#define HW_E PRESET_E
#endif
#ifndef HW_LAT
#define HW_LAT PRESET_LAT
#endif
#ifndef HW_OE
#define HW_OE PRESET_OE
#endif
#ifndef HW_CLK
#define HW_CLK PRESET_CLK
#endif

// Compatibilidade com o alvo antigo esp32dev_64x32 (-D PANEL_2X2=0).
#ifndef PANEL_2X2
#define PANEL_2X2 1
#endif
#ifndef HW_MODULE_W
#define HW_MODULE_W 64
#endif
#ifndef HW_MODULE_H
#define HW_MODULE_H 32
#endif
#ifndef HW_ROWS
#define HW_ROWS (PANEL_2X2 ? 2 : 1)
#endif
#ifndef HW_COLS
#define HW_COLS (PANEL_2X2 ? 2 : 1)
#endif
#ifndef HW_CHAIN
#define HW_CHAIN CHAIN_TOP_RIGHT_DOWN
#endif
#ifndef HW_SCAN
#define HW_SCAN 16
#endif
#ifndef HW_DRIVER
#define HW_DRIVER SHIFTREG
#endif
#ifndef HW_CLOCK_MHZ
#define HW_CLOCK_MHZ 8
#endif
#ifndef HW_LATCH_BLANKING
#define HW_LATCH_BLANKING 0
#endif
#ifndef HW_CLKPHASE
#define HW_CLKPHASE 1
#endif
#ifndef HW_COLOR_ORDER
#define HW_COLOR_ORDER HW_RGB
#endif
#ifndef HW_BRIGHTNESS_MAX
#define HW_BRIGHTNESS_MAX 80
#endif
#ifndef HW_BRIGHTNESS_BOOT
#define HW_BRIGHTNESS_BOOT 30
#endif

#define HW_STR2(x) #x
#define HW_STR(x) HW_STR2(x)

static_assert(HW_SCAN == 16 || HW_SCAN == 8, "HW_SCAN deve ser 16 ou 8");
static_assert(HW_CLOCK_MHZ == 8 || HW_CLOCK_MHZ == 10 || HW_CLOCK_MHZ == 15 || HW_CLOCK_MHZ == 20,
              "HW_CLOCK_MHZ deve ser 8, 10, 15 ou 20");
static_assert(HW_LATCH_BLANKING >= 0 && HW_LATCH_BLANKING <= 4, "HW_LATCH_BLANKING deve ir de 0 a 4");
static_assert(HW_COLOR_ORDER >= HW_RGB && HW_COLOR_ORDER <= HW_BGR, "HW_COLOR_ORDER inválido");
static_assert(HW_BRIGHTNESS_MAX >= 5 && HW_BRIGHTNESS_MAX <= 100, "HW_BRIGHTNESS_MAX deve ir de 5 a 100");
static_assert(HW_BRIGHTNESS_BOOT >= 5 && HW_BRIGHTNESS_BOOT <= HW_BRIGHTNESS_MAX, "HW_BRIGHTNESS_BOOT fora do limite");

// Ordem do encadeamento (HW_CHAIN), olhando o painel pela frente, com o cabo da ESP32
// entrando no módulo 1:
//
//   CHAIN_TOP_RIGHT_DOWN (serpentina, padrão)      CHAIN_TOP_LEFT_DOWN_ZZ (normal)
//   +-------+-------+                              +-------+-------+
//   |   2 <-|-- 1 <-|-- ESP32                      |   1 --|-> 2   |   <- ESP32 entra no 1
//   +---|---+-------+                              +-------+---|---+
//   |   3 --|-> 4   |  (fileira de baixo           |   3 --|-> 4   |   (todos na mesma posição;
//   +-------+-------+   de cabeça para baixo)      +-------+-------+    o cabo volta do 2 ao 3)
//
// Outras opções da biblioteca: CHAIN_TOP_LEFT_DOWN, CHAIN_BOTTOM_LEFT_UP, CHAIN_BOTTOM_RIGHT_UP,
// CHAIN_TOP_RIGHT_DOWN_ZZ, CHAIN_BOTTOM_LEFT_UP_ZZ, CHAIN_BOTTOM_RIGHT_UP_ZZ.

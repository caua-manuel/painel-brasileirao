#pragma once

#include <desenho.h>

// Telas locais (sem servidor) e utilidades da bancada. Código portátil, testado em native.
namespace panel {

// Modo de teste: cada tela dura testScreenMs e o ciclo se repete.
constexpr size_t testScreenCount = 9;
constexpr uint32_t testScreenMs = 3000;
const char* testScreenName(size_t index);
void drawTestScreen(size_t index, int width, int height, int moduleWidth, int moduleHeight, PixelSink& sink);

// Avisos que o firmware mostra enquanto não há lista do servidor.
enum class Status : uint8_t { Starting, Setup, Connecting, NoWifi, WaitingServer, ServerError, TestHint };
// detail: código HTTP em ServerError (0 = sem resposta).
void drawStatus(Status status, int width, int height, int detail, PixelSink& sink);

// Ordem das cores do módulo: índice de HW_RGB..HW_BGR em hardware.h.
void orderColor(uint8_t order, uint8_t& red, uint8_t& green, uint8_t& blue);

// Limita o brilho do servidor ao teto do preset (5 a maximum, em %).
uint8_t limitBrightness(uint8_t percent, uint8_t maximum);
// Converte % para a escala 0-255 da biblioteca.
uint8_t brightnessLevel(uint8_t percent);

}

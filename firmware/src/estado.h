#pragma once

// Estado compartilhado entre o laço de desenho, a tarefa de rede e o portal de Wi-Fi.
#include <Arduino.h>
#include <payload.h>
#include "config.h"

// Ajustes gravados na NVS (namespace "painel": ssid, senha, url, portal).
struct Settings {
  char ssid[33];
  char password[65];
  char url[121];
};
extern Settings settings;
bool saveSettings(const char* ssid, const char* password, const char* url);

enum class Net : uint8_t { Off, Connecting, NoWifi, WaitingServer, ServerError, Online, Portal };

// Contadores escritos por uma tarefa e lidos por outra. Valores de 32 bits são atômicos no ESP32.
struct Stats {
  volatile Net net;
  volatile int lastHttp;
  volatile uint32_t failures;
  volatile uint32_t reconnects;
  volatile uint32_t accepted;
  volatile uint32_t screens;
  volatile uint32_t acceptedAt;
  volatile bool everAccepted;
  volatile bool lowHeap;
};
extern Stats stats;

// Normal: a rede preenche a lista livre e o laço troca de lista quando pode (sem gol em andamento).
// Lista única (variante leve): a rede baixa o corpo para raw, sem trava, e só decodifica sobre a
// lista em uso com a trava e sem gol na tela; o laço então reinicia a rotação nessa lista.
struct SharedLists {
#if PANEL_SINGLE_LIST
  panel::DrawList lists[1];
  char raw[panel::maxPayloadBytes];
  bool goal;
#else
  panel::DrawList lists[2];
#endif
  SemaphoreHandle_t lock;
  unsigned active;
  bool pending;
  uint32_t receivedAt;
};
extern SharedLists shared;

// Registra no log quando o menor heap livre desde o boot fica abaixo de LOW_HEAP_BYTES.
void checkHeap();

void networkTask(void* context);
void portalTask(void* context);

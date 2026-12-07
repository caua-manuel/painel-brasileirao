#pragma once

// Opcional: só para quem compila localmente e não quer usar o portal Wi-Fi "Painel-Setup".
// Copie para secrets.h (ignorado pelo git). O que for salvo pelo portal tem prioridade.
// Nunca publique um binário compilado com secrets.h.

constexpr char WIFI_SSID[] = "<WIFI_SSID>";
constexpr char WIFI_PASSWORD[] = "<WIFI_PASSWORD>";
constexpr char SERVER_URL[] = "https://painel-brasileirao.painel-brasileirao.workers.dev";

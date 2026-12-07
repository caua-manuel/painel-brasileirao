// Portal de configuração do Wi-Fi: ponto de acesso aberto "Painel-Setup", DNS cativo e um
// formulário mínimo. Só existe no modo portal; os objetos são criados aqui e nunca coexistem
// com a conexão TLS da tarefa de rede.
#include <DNSServer.h>
#include <WebServer.h>
#include <WiFi.h>
#include <relatorio.h>
#include "estado.h"

namespace {

WebServer* web = nullptr;
DNSServer* dns = nullptr;
int networks = 0;
uint32_t restartAt = 0;

String escapeHtml(const String& text) {
  String out;
  out.reserve(text.length() + 8);
  for (size_t i = 0; i < text.length(); ++i) {
    const char ch = text[i];
    if (ch == '&') out += "&amp;";
    else if (ch == '<') out += "&lt;";
    else if (ch == '>') out += "&gt;";
    else if (ch == '"') out += "&quot;";
    else if (ch == '\'') out += "&#39;";
    else out += ch;
  }
  return out;
}

const char pageHead[] PROGMEM = R"(<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Painel - Wi-Fi</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:1rem auto;padding:0 1rem;background:#111;color:#eee}
h1{font-size:1.3rem}label{display:block;margin:.9rem 0 .3rem}input,select,button{width:100%;box-sizing:border-box;
padding:.7rem;font-size:1rem;border-radius:.4rem;border:1px solid #555;background:#222;color:#eee}
button{background:#1a7f37;border:0;font-weight:600;margin-top:1.2rem}small,a{color:#aaa}details{margin-top:1rem}</style>
</head><body><h1>Configurar o Wi-Fi do painel</h1>
<form method="post" action="/salvar"><label for="rede">Rede Wi-Fi</label><select id="rede" name="rede">)";

const char pageForm[] PROGMEM = R"(</select><small><a href="/?buscar=1">Buscar redes de novo</a></small>
<label for="outra">Ou digite o nome da rede</label><input id="outra" name="outra" maxlength="32" autocomplete="off">
<label for="senha">Senha do Wi-Fi</label><input id="senha" name="senha" type="password" maxlength="64">
<details><summary>Avançado</summary><label for="url">Endereço do servidor</label>
<input id="url" name="url" maxlength="120" value=")";

const char pageTail[] PROGMEM = R"("><small>Deixe em branco para usar o servidor padrão.</small></details>
<button type="submit">Salvar e reiniciar</button></form></body></html>)";

void sendMessage(int code, const char* title, const String& body) {
  String page = F("<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
                  "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Painel</title>"
                  "<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:1rem auto;padding:0 1rem;"
                  "background:#111;color:#eee}a{color:#8cf}</style></head><body><h1>");
  page += title;
  page += F("</h1><p>");
  page += body;
  page += F("</p></body></html>");
  web->send(code, "text/html; charset=utf-8", page);
}

void scan() {
  WiFi.scanDelete();
  networks = WiFi.scanNetworks();
  Serial.printf("portal: %d redes encontradas\n", networks);
}

void handleRoot() {
  if (web->hasArg("buscar")) scan();
  web->setContentLength(CONTENT_LENGTH_UNKNOWN);
  web->send(200, "text/html; charset=utf-8", "");
  web->sendContent_P(pageHead);
  if (networks <= 0) web->sendContent(F("<option value=\"\">Nenhuma rede encontrada</option>"));
  for (int i = 0; i < networks && i < 20; ++i) {
    const String ssid = WiFi.SSID(i);
    if (!ssid.length()) continue;
    bool repeated = false;
    for (int j = 0; j < i && !repeated; ++j) repeated = WiFi.SSID(j) == ssid;
    if (repeated) continue;
    const String name = escapeHtml(ssid);
    String option = "<option value=\"" + name + "\"";
    if (ssid == settings.ssid) option += " selected";
    option += ">" + name + " (" + String(WiFi.RSSI(i)) + " dBm)</option>";
    web->sendContent(option);
  }
  web->sendContent_P(pageForm);
  web->sendContent(escapeHtml(settings.url));
  web->sendContent_P(pageTail);
  web->sendContent("");
}

void handleSave() {
  String ssid = web->arg("outra");
  ssid.trim();
  if (!ssid.length()) ssid = web->arg("rede");
  const String password = web->arg("senha");
  String url = web->arg("url");
  url.trim();
  if (!url.length()) url = DEFAULT_SERVER_URL;
  const char* back = "<br><br><a href=\"/\">Voltar</a>";
  if (!ssid.length() || ssid.length() > 32) {
    sendMessage(400, "Rede inválida", String(F("Escolha uma rede ou digite o nome (até 32 caracteres).")) + back);
    return;
  }
  if (password.length() > 63 || (password.length() > 0 && password.length() < 8)) {
    sendMessage(400, "Senha inválida", String(F("A senha do Wi-Fi tem de 8 a 63 caracteres (ou fica vazia em rede aberta).")) + back);
    return;
  }
  if (!panel::validServerUrl(url.c_str(), DEV_INSECURE)) {
    sendMessage(400, "Endereço inválido", String(F("O servidor precisa começar com https:// e não pode ter espaços.")) + back);
    return;
  }
  if (!saveSettings(ssid.c_str(), password.c_str(), url.c_str())) {
    sendMessage(500, "Erro ao salvar", String(F("Não foi possível gravar na memória da placa. Tente de novo.")) + back);
    return;
  }
  Serial.printf("portal: rede salva (%s). Reiniciando.\n", ssid.c_str());
  sendMessage(200, "Salvo!", "O painel vai reiniciar e conectar em <b>" + escapeHtml(ssid) +
    "</b>. Pode voltar o celular para o seu Wi-Fi normal.");
  restartAt = millis() + 2000;
}

void handleRedirect() {
  // Celulares testam endereços conhecidos para detectar o portal; todos voltam para a página.
  web->sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
  web->send(302, "text/plain", "");
}

}

void portalTask(void*) {
  stats.net = Net::Portal;
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(SETUP_AP_NAME);
  delay(200);
  dns = new DNSServer();
  dns->setErrorReplyCode(DNSReplyCode::NoError);
  dns->start(53, "*", WiFi.softAPIP());
  web = new WebServer(80);
  web->on("/", HTTP_GET, handleRoot);
  web->on("/salvar", HTTP_POST, handleSave);
  web->onNotFound(handleRedirect);
  web->begin();
  scan();
  Serial.printf("portal aberto: conecte no Wi-Fi %s e abra http://%s\n", SETUP_AP_NAME, WiFi.softAPIP().toString().c_str());
  checkHeap();
  const uint32_t startedAt = millis();
  for (;;) {
    dns->processNextRequest();
    web->handleClient();
    if (restartAt && static_cast<int32_t>(millis() - restartAt) >= 0) ESP.restart();
    // Aberto pelo botão com uma rede já salva: volta ao uso normal se ninguém configurar.
    if (settings.ssid[0] && millis() - startedAt > PORTAL_TIMEOUT_MS && WiFi.softAPgetStationNum() == 0) {
      Serial.println("portal: tempo esgotado, reiniciando com a rede salva.");
      ESP.restart();
    }
    delay(2);
  }
}

# AGENTS.md

## Projeto
Painel de LEDs HUB75 (ESP32) com jogos do Brasileirão Série A. Partes:
- `server/`: Cloudflare Worker que consulta as APIs de futebol e entrega a lista de desenho.
- `firmware/`: firmware do ESP32 que consulta o servidor e executa a lista de desenho.
- `simulator/`: simulador web do painel (GitHub Pages).
- `docs/`: contrato, ADRs, fixtures e tickets.
Fonte da verdade: `ARCHITECTURE.md`. Vocabulário: `GLOSSARY.md`. Em caso de conflito, pergunte.

## Regras inegociáveis
1. Nunca coloque chaves de API, tokens ou senhas de Wi-Fi no código, em exemplos, testes, fixtures ou commits. Servidor: `wrangler secret` e `.env` ignorado. Firmware: `secrets.h` ignorado. Mantenha `.env.example` e `secrets.example.h` só com placeholders. O repositório é público.
2. O firmware não chama as APIs de futebol e não monta layout: só fala com o servidor e executa a lista de desenho.
3. Contrato em `docs/contract.md`. Mudança de contrato = doc, `schema` e testes na mesma tarefa.
4. Fuso: as APIs entregam UTC; converter para America/Sao_Paulo no servidor e consultar sempre "hoje até amanhã".
5. API-Football: 100 requisições/dia. O contador recusa acima do limite configurável (padrão 90). `live=all` só no estado AO_VIVO, filtrando `league.id == 71`.
6. football-data.org exige atribuição: "Football data provided by the Football-Data.org API" na página raiz do servidor e no README.
7. Sem scraping de portais ou do Google.
8. Firmware: evitar parsear JSON grande e alocar memória dinâmica no laço de desenho; respeitar o orçamento de memória do `ARCHITECTURE.md`.

## Como trabalhar
- Uma tarefa (ticket) por vez, mudanças pequenas, sem refatorar fora do escopo.
- Antes de mexer: leia `ARCHITECTURE.md`, `GLOSSARY.md`, os ADRs e os testes existentes. Use o vocabulário do glossário.
- Desenvolva com testes (TDD) pela interface do módulo, usando fixtures; sem chamadas reais às APIs nos testes.
- Se algo estiver ambíguo ou depender de decisão que não está nos documentos, pergunte.
- Nomes de código em inglês; documentação e mensagens ao usuário em português.
- Ao terminar, rode os comandos de verificação e informe: o que mudou, como testar, o que ficou fora.

## Definição de pronto
- Critérios de aceite do ticket cumpridos e testes passando.
- Nenhum segredo no diff.
- `docs/` atualizado se contrato, variáveis de ambiente ou comportamento mudaram.

# ARCHITECTURE.md — Painel LED do Brasileirão

Fonte da verdade da arquitetura. Decisões difíceis de reverter estão em `docs/adr/`; vocabulário em `GLOSSARY.md`.
Legenda: **[OK]** testado/documentado · **[?]** incerto, tem ticket para medir.

## 1. Hospedagem e linguagem

| Opção | Custo | Cron | Deploy | Limites no grátis | Observação |
|---|---|---|---|---|---|
| **Cloudflare Workers + KV (TypeScript)** | 0 | Sim (1 min, até 5) | 1 comando (`wrangler deploy`) | 100 mil req/dia; 10 ms de CPU; KV 100 mil leituras e 1.000 escritas/dia | Sem servidor para manter. HTTPS obrigatório |
| Render (Node) | 0 | Via serviço externo | Git push | Hiberna após inatividade (primeira resposta lenta) | Cota em memória se perde ao hibernar |
| VPS pequena | ~US$ 5/mês | cron do sistema | Manual | Nenhum relevante | Exige manutenção do sistema |
| Raspberry Pi em casa | ~0 | cron do sistema | Manual | Depende da energia e internet de casa | Mais fácil de depurar, menos confiável |

**Recomendação: Cloudflare Workers + KV, em TypeScript** (ADR 0001). TypeScript porque o simulador (navegador) e o servidor compartilham o mesmo código de interpretação e tipos. Firmware em C++ (PlatformIO, Arduino framework).

## 2. Componentes e fluxo

```
football-data.org ──(agenda, resultados, tabela; poucas vezes/dia)──┐
API-Football live=all ──(só em AO_VIVO; filtra a competição ativa)───┤
                                                                     v
                                   Worker (cron 1 min)  ->  KV: jogos normalizados, tabela, cota
                                                                     |
        GET /painel?w=128&h=64  <────────── monta as telas (lista de desenho) a partir do KV
              ^                          ^
              |                          |
         ESP32 (a cada 20 s)       Simulador web (GitHub Pages)
              |
        Painel HUB75 128×64
```

Módulos do servidor (profundos, com interface pequena):
- **Provedor** (um por API): `buscar(...) → Jogo[]`. Traduz status, fuso e siglas. Único lugar que conhece o formato da API.
- **Orçamento de cota**: `podeConsultar(provedor) → boolean`, `registrar(provedor)`. Recusa acima de 90/dia.
- **Máquina de estados**: `estadoAgora(agenda, agora) → Estado` e `intervaloDeConsulta(estado, cotaRestante)`.
- **Compositor de telas**: `montar(estadoDoMundo, largura, altura) → ListaDeDesenho`. Função pura; testada por snapshot.

### Máquina de estados do servidor

| Estado | Entra quando | Sai quando | Consultas |
|---|---|---|---|
| SEM_JOGO | Não há jogo hoje (ou todos acabaram há > 15 min) | Faltam menos de duas horas para o próximo jogo | football-data consulta a agenda 3×/dia. Durante a temporada, resultados e tabela são consultados 1×/dia. Na entressafra, a tabela é consultada de hora em hora e os resultados a cada 6 h. API-Football: 0 |
| PRÉ_JOGO | A menos de duas horas do próximo jogo | Chega o horário previsto ou aparece status 1T, INT ou 2T | football-data: agenda 1× por entrada. API-Football: 0 |
| AO_VIVO | Chega o horário previsto mesmo com status AGENDADO ou aparece 1T, INT ou 2T | Todos os jogos do dia ENCERRADO ou ADIADO. Se um jogo passar de 3h30 após o início previsto, reconsulta a agenda e sai de AO_VIVO caso já não haja outro jogo elegível | API-Football `live=all` a cada N min, onde N = máx(2, minutos de jogo restantes estimados ÷ cota restante), com arredondamento para cima. A agenda do provedor principal entra quando faltam partidas ao vivo, ocorre uma falha ou a cota acaba. |
| PÓS_JOGO | Primeira observação de que todos os jogos do dia estão ENCERRADO ou ADIADO. O cron guarda o instante no KV e usa a hora de atualização do último término conhecido quando o provedor informa o horário de todos e ele é anterior à observação | 15 min após esse marco | football-data: resultados e tabela a cada 5 min (máx. 3× durante o estado), com uma última consulta na saída para SEM_JOGO |

Orçamento: com 90 consultas e um bloco de jogos de ~5,5 h (330 min), N ≈ 3,7 min. Com um jogo isolado de ~110 min, N ≈ 2 min (piso do cron). A cota restante é lida do KV a cada ciclo.

Os resultados recentes incluem partidas `FINISHED` de hoje menos 7 até hoje, inclusive, em datas de Brasília. A consulta em UTC cobre também o dia seguinte para incluir os jogos da noite e aplica o limite final exclusivo. O servidor filtra pelo dia de Brasília, ordena do mais recente para o mais antigo e guarda até 10 partidas. O painel 128×64 mostra até duas páginas de cinco resultados. A atualização é diária fora de jogos e ocorre a cada 5 minutos no PÓS_JOGO, até três vezes.

O cron consulta a agenda nos blocos de 00h, 08h e 16h do fuso da competição ativa em SEM_JOGO e segue o dia da partida quando ela atravessa a meia-noite. Grava os dados de cada competição no KV só quando o conteúdo muda. Uma chave separada guarda a cadência, o placar ao vivo e o início do pós-jogo. A cota diária `COTA_API_FOOTBALL` tem padrão de 90 e vira à meia-noite UTC.

## 3. Contrato JSON servidor → ESP32 (versão 1)

`GET /painel?w=128&h=64` (o ESP32 informa a resolução). Resposta ≤ 8 KB.

```json
{
  "schema": 1,
  "gerado_em": "2026-12-02T21:12:30-03:00",
  "modo": "ao_vivo",
  "proxima_consulta_s": 20,
  "config": {
    "modo": "auto",
    "tela_fixa": "tabela",
    "brilho": 55,
    "rolagem_px_s": 14,
    "simulado": false,
    "standby": false
  },
  "telas": [
    {"id": "ao_vivo", "dur_ms": 6000, "piscar": false, "cmds": [
      ["rect", 0, 0, 128, 9, "#0B2A18"],
      ["text", 2, 1, "AO VIVO", "#00E050", 1],
      ["text", 2, 12, "BOT", "#FFFFFF", 1]
    ]}
  ]
}
```

Regras:
- Comandos: `rect x y w h cor` e `text x y texto cor tamanho`. Cor `#RRGGBB`. Tamanho 1 a 3 (múltiplo da fonte 5×7). Texto em ASCII maiúsculo (o servidor remove acentos).
- Máximo de 120 comandos por tela. Mudanças de contrato exigem documentação e testes atualizados na mesma tarefa. Mudanças incompatíveis exigem uma nova versão de `schema`.
- O compositor usa `config` para selecionar as telas e a velocidade da rolagem. O firmware recebe `brilho` e `standby`. Os valores e modos estão em [docs/contract.md](docs/contract.md#configuração-do-painel).
- `piscar: true` faz o painel alternar brilho cheio e 25% a cada 250 ms (efeito de gol, 3 s; a tela `gol` vem sempre primeiro).
- Telas possíveis: `gol`, `ao_vivo` (paginada), `hoje`, `resultados`, `tabela`.
- **Rolagem vertical** (usada na tabela, com os 20 times): a tela traz `rolagem: {area_y, area_h, altura, px_s, pausa_ms}`. Os `cmds` são desenhados com a altura total e recortados na área `area_y..area_y+area_h`, deslocados para cima à velocidade `px_s` depois de `pausa_ms`, e param no fim por `pausa_ms`. Os `fixos` (cabeçalho) são desenhados por cima, sem rolar. O servidor calcula `dur_ms` para cobrir a rolagem inteira; o interpretador (firmware e simulador) só aplica o deslocamento e o recorte.

**Mapeamento de status** (modelo interno: AGENDADO, 1T, INT, 2T, ENCERRADO, ADIADO)

| Interno | football-data | API-Football (`status.short`) |
|---|---|---|
| AGENDADO | SCHEDULED, TIMED | NS, TBD |
| 1T | IN_PLAY com minuto ≤ 45 | 1H |
| INT | PAUSED | HT |
| 2T | IN_PLAY com minuto > 45 | 2H |
| ENCERRADO | FINISHED, AWARDED | FT |
| ADIADO | POSTPONED, SUSPENDED, CANCELLED | PST, SUSP, CANC, ABD |

Fuso: tudo vem em UTC; o servidor converte para America/Sao_Paulo e sempre consulta "hoje até amanhã" (jogo das 21h de Brasília é 00:00Z do dia seguinte).

**Tabela de siglas:** fechada no ticket 04 a partir da fixture de `standings` (as 20 equipes da temporada), com teste que falha se aparecer time sem sigla. Não está listada aqui para não chutar o elenco.

## 4. Provedores e fallback

Interface `Provedor`: `jogosDoDia()`, `ao_vivo()` e `tabela()` (cada método opcional), retornando o modelo interno. Cada adaptador trata timeout (5 s), `429` e corpo inesperado devolvendo erro tipado, nunca lançando para o compositor.

Falhas e respostas:
- Em AO_VIVO, uma falha ou cota esgotada na API-Football aciona o fallback para a agenda da football-data.org onde houver cobertura. O compositor mostra um ponto âmbar no placar de fallback.
- Quando a football-data fica fora do ar, o painel conserva os últimos dados válidos do KV e sinaliza o atraso com um pixel âmbar.
- **Dado velho no painel:** se a última resposta válida tem mais de 2 min, o firmware mantém o último estado com um ponto vermelho no canto.
- **Trocar de provedor:** novo adaptador + mudança de uma linha de configuração.

## 5. Telas e firmware

Fonte 5×7 (avanço de 6 px), tamanhos 1× a 3×. Cores: verde `#00E050` ao vivo, amarelo `#FFD000` intervalo, cinza `#8C8C8C` encerrado, dourado `#FFC83C` horários, azul `#4AA3FF` resultados, vermelho `#FF3030` rebaixamento. Brilho padrão baixo/médio (55%).

| Tela | Duração | Conteúdo (128×64) | 64×32 |
|---|---|---|---|
| gol | 3 s, piscando | "GOL!" 3× + sigla do time | "GOL!" 2× + sigla |
| ao vivo | 6 s por página (9 s com 1 jogo) | Cabeçalho + até 5 linhas `BOT 1 x 2 BAH 90'`. Um jogo: layout grande | Até 4 linhas compactas; 1 jogo: layout grande |
| hoje | 5 s por página | Horário + times | 2 linhas por jogo |
| resultados | 5 s | Placar final + FIM (só fora de jogos) | Compacto |
| tabela | ~14 s (rolagem) | Os 20 times rolando devagar (14 px/s) com pausa de 2 s no início e no fim; cabeçalho fixo; G4 verde e Z4 vermelho | Mesmo, sem cabeçalho |

Fora de jogos: rotação hoje → resultados → tabela (rolando). Em jogos: ao vivo (+ hoje se houver jogos por vir). O protótipo `simulator/index.html` já mostra esse conjunto com dados fictícios.

Firmware (ESP32 clássico WROOM-32, PlatformIO):
- Bibliotecas: ESP32-HUB75-MatrixPanel-DMA, ArduinoJson (com filtro, documento estático ≤ 12 KB), WiFiClientSecure.
- Consulta a cada `proxima_consulta_s` (padrão 20 s) por HTTPS **[?]**. TLS usa ~40 KB de heap e o DMA da matriz 128×64 também é grande; o ticket 09 mede a folga e define a profundidade de cor. Se não couber, plano B: reduzir a cor para 4–5 bits antes de qualquer outra mudança.
- Sem alocação dinâmica no laço de desenho; a lista é lida para um buffer fixo e a rotação roda localmente com `dur_ms`.
- Offline: mantém a última lista e acende o ponto vermelho. Reconecta o Wi-Fi com espera crescente.
- Wi-Fi e endereço do servidor são configurados pelo portal `Painel-Setup` e gravados na NVS; o binário publicado não tem credenciais. `secrets.h` (ignorado pelo git) é opcional para compilação local; `secrets.example.h` só com placeholders.

## 6. Estratégia de testes

- **Fixtures reais** em `docs/fixtures/` (football-data: matches e standings; API-Football: `live=all` filtrado pela liga 71). Sem chaves e com testes que falham se aparecer algo parecido com uma chave.
- **Modo jogo simulado** (variável de ambiente): o servidor inventa partidas que avançam com gol, intervalo e fim. Alimenta simulador e painel físico.
- **Simulador**: validação visual do layout em 128×64 e 64×32 antes do hardware.
- **Snapshot do compositor**: dado um estado, a lista de desenho é igual à gravada; mudança de layout é revisada como diff.
- **Conformidade da fonte**: o mesmo texto renderizado pelo interpretador do simulador e pelo do firmware (em teste nativo) gera os mesmos pixels.
- **Cota**: teste que o contador recusa a chamada 91 e que não consulta fora do estado AO_VIVO.
- **Campo**: depois do firmware, comparar com a TV e medir o atraso real das duas fontes (script `teste_ao_vivo.ps1`).

## 7. Estrutura do repositório e backlog

```
painel-brasileirao/
  AGENTS.md  ARCHITECTURE.md  GLOSSARY.md  README.md
  server/        Worker (TypeScript), wrangler.toml, .env.example
  firmware/      PlatformIO, secrets.example.h
  simulator/     index.html (protótipo; depois, interpretador estático)
  docs/          contract.md, adr/, fixtures/, tickets.md
  .github/workflows/pages.yml
```

Backlog: `docs/tickets.md` (fatias verticais com bloqueios; cada uma vira uma Issue do GitHub).

## 8. Riscos e decisões em aberto

| Item | Recomendação |
|---|---|
| Calendário: 02/12 pode ser a última rodada (dedução pelo horário) **[?]** | Desenvolver com fixtures e jogo simulado; medir atraso em 2027 ou outro campeonato em `live=all` |
| TLS + DMA no ESP32 clássico **[?]** | Ticket 09 antes do firmware completo; plano B é cor de 4–5 bits |
| Cota de 100/dia limita o ao vivo | Orçamento adaptativo; revisar só depois de medir o atraso real |
| Escritas no KV (1.000/dia) | Escrever só quando o dado muda; plano B: Durable Objects |
| Plano grátis das APIs pode mudar | Adaptadores; nenhum scraping |
| Repositório público (Pages grátis) | Segredos só em `wrangler secret`; varredura de chaves no CI |
| Chaves já expostas em chats | Regenerar antes do primeiro commit |
| Tamanho final do painel | Decidir depois; o projeto suporta 128×64 e 64×32 |

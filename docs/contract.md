# Contrato v1 da lista de desenho

`GET /painel?w=128&h=64` e `GET /painel?w=64&h=32` devolvem `200` com JSON UTF-8. Se a resolução estiver ausente ou for diferente dessas duas combinações, o servidor devolve `400` com um objeto `{ "erro": "..." }`. A rota libera CORS com `Access-Control-Allow-Origin: *` e sinaliza `Cache-Control: no-store` nas respostas bem-sucedidas.

O corpo JSON cabe em 8 KiB (8.192 bytes). Sem telas com rolagem, o corpo tem menos de 8.000 bytes. Os tipos estão em [`server/src/types.ts`](../server/src/types.ts) e [`server/src/config.ts`](../server/src/config.ts). A especificação arquitetural está na [seção 3 de `ARCHITECTURE.md`](../ARCHITECTURE.md#3-contrato-json-servidor--esp32-versão-1).

| Campo | Tipo e significado |
| --- | --- |
| `schema` | Inteiro `1`. A adição de `config` é compatível com o firmware que ignora campos desconhecidos. Mudanças incompatíveis exigem uma nova versão de schema. |
| `gerado_em` | Data e hora de geração em ISO 8601, com o deslocamento de `America/Sao_Paulo`. |
| `modo` | Estado do servidor em minúsculas: `sem_jogo`, `pre_jogo`, `ao_vivo` ou `pos_jogo`. |
| `proxima_consulta_s` | Intervalo em segundos até a próxima consulta. Fora do modo simulado o Worker retorna sempre `20`. Com `config.simulado` ligado, retorna `ceil(config.poll_ms / 1000)` quando `poll_ms` existe; senão `5` na demonstração rápida e `20` com `simulado_rapido: false`. O firmware já obedece a esse campo. |
| `config` | Configuração do painel, com os campos definidos abaixo. |
| `telas` | Lista ordenada de telas. Comece pela primeira e avance após `dur_ms`, voltando ao início depois da última. |

## Configuração do painel

| Campo | Valores e efeito | Padrão |
| --- | --- | --- |
| `modo` | `auto`, `so_ao_vivo`, `so_tabela` ou `tela_fixa`. Controla quais telas o compositor devolve. | `auto` |
| `tela_fixa` | `hoje`, `resultados` ou `tabela`. Seleciona a tela quando `config.modo` é `tela_fixa`. | `tabela` |
| `brilho` | Número de 5 a 100, inclusive. O firmware aplica esse percentual de brilho, limitado ao teto do preset de hardware (80% por padrão); antes da primeira resposta usa 30%. | `55` |
| `rolagem_px_s` | Número de 6 a 30, inclusive. O compositor usa essa velocidade em pixels por segundo na tabela. | `14` |
| `simulado` | Booleano. `true` força o uso do jogo simulado. O servidor também usa o jogo simulado quando falta a configuração do provedor real ou `MODO_SIMULADO=1`. | `false` |
| `standby` | Booleano. Com `true`, o compositor devolve `telas: []` em qualquer modo e o firmware apaga o painel. | `false` |
| `simulado_rapido` | Opcional, booleano. Só vale com `simulado: true`; ausente equivale a `true`. Liga o ciclo de demonstração de 100 s (gols aos 22, 58 e 74 s, cada um por 8 s na resposta; intervalo de 44 a 50 s; fim de 84 a 100 s) e a consulta a cada 5 s. Com `false`, usa o ciclo de 120 s e a consulta de 20 s. | ausente |
| `poll_ms` | Opcional, inteiro de 5.000 a 300.000. Só vale com o servidor no modo simulado e muda `proxima_consulta_s`. O modo real ignora o campo. | ausente |
| `competicao` | Opcional. Aceita `brasileirao`, `libertadores`, `sul-americana`, `copa-do-brasil`, `premier-league`, `la-liga` e `champions`. | `brasileirao` |

O `modo` no objeto principal informa o estado do servidor. `config.modo` informa a configuração solicitada. O `GET /painel` usa a configuração gravada no KV quando disponível e aplica os valores padrão quando não há uma configuração válida. `validarConfig` exige os seis campos, aceita os opcionais `competicao`, `simulado_rapido` e `poll_ms`, e rejeita valores inválidos e chaves extras na entrada de configuração.

- `auto` mostra `ao_vivo` durante o jogo simulado. Fora dele, a rotação é `hoje`, `resultados` e `tabela`, conforme os dados disponíveis.
- `so_ao_vivo` mostra `ao_vivo` durante o jogo. Sem jogo ao vivo, mostra apenas `hoje`, com a agenda ou a mensagem `SEM JOGO`.
- `so_tabela` mostra apenas `tabela`, inclusive durante um jogo.
- `tela_fixa` mostra uma única tela por pelo menos 60.000 ms. A tabela mantém sua rolagem. No mundo simulado, `hoje` está disponível quando há jogo agendado, `resultados` após o encerramento e `tabela` em qualquer momento. Se faltar a tela escolhida, o compositor usa a rotação de `auto` e preserva `config.modo` como `tela_fixa` na resposta.

Em `auto` e `so_ao_vivo`, `gol` tem prioridade quando ocorre e vem antes das demais telas.

## Atualização por `POST /config`

Envie os seis campos obrigatórios e, se desejado, `competicao` no corpo JSON, com `Content-Type: application/json` e o cabeçalho `Authorization` usando o esquema `Bearer` e o segredo `PAINEL_ADMIN_TOKEN` do Worker. O CORS permite `GET`, `POST` e `OPTIONS` com os cabeçalhos `Authorization` e `Content-Type`. O `GET /painel` é público e pode ser usado para carregar os valores atuais.

Quando `competicao` é omitida, a resposta mantém o formato original e usa o Brasileirão. A data e os horários usam o fuso da competição ativa. Quando há classificação, ela é lida do provedor da competição. A Copa do Brasil usa agenda e resultados.

Uma agenda vazia é válida. Depois do encerramento do Brasileirão, o servidor usa a data final da temporada configurada como referência para os resultados recentes e conserva a classificação dessa temporada no KV.

No Brasileirão, a sigla usa o início do nome do clube depois de retirar apenas designações como `FC` e `Clube do`. A normalização preserva `São` e retira os acentos para a matriz de LEDs. O servidor reserva `CAM` para Atlético-MG, `CAP` para Athletico-PR, `COR` para Corinthians, `CFC` para Coritiba e `RBB` para Red Bull Bragantino.

Em 64×32, os resultados usam siglas de 17 px nas bordas e o placar centralizado, com ao menos dois pixels de separação. Cabem quatro jogos de uma linha por página. Se o placar precisar de mais espaço, ele ocupa uma linha própria.

Na entressafra do Brasileirão, o cron consulta a tabela de hora em hora e os resultados a cada seis horas, pelo fuso da competição. A rotação dá 7 segundos a cada página de resultados e limita a rolagem da tabela a 10 px/s. Em falha do provedor, conserva os dados do KV e mostra um pixel âmbar no canto inferior direito. Em standby, o painel continua apagado.

### GET /saude

Rota pública e sem cache. Usa apenas dados já disponíveis no KV.

| Campo | Valor |
| --- | --- |
| `versao` | Versão numérica do contrato. |
| `competicao` | ID da competição ativa. |
| `estado` | `SEM_JOGO`, `PRE_JOGO`, `AO_VIVO` ou `POS_JOGO`. |
| `idade_ultimo_dado_s` | Segundos desde a última atualização registrada no KV, ou `null` antes da primeira. |
| `cota_api_football_hoje` | Consultas reservadas no dia UTC para a API-Football. |

| Resposta | Significado |
| --- | --- |
| `200` | Configuração gravada. O corpo contém `{ "config": { … } }`. |
| `400` | JSON ou campos inválidos. O corpo contém `erro` e pode incluir a lista `erros` da validação. |
| `401` | A senha de administrador está ausente ou incorreta, ou o Worker não tem o segredo configurado. |
| `503` | O armazenamento da configuração está indisponível. |

## Campos de uma tela

| Campo | Tipo e significado |
| --- | --- |
| `id` | `gol`, `ao_vivo`, `hoje`, `resultados` ou `tabela`. Um ID pode se repetir quando há várias páginas do mesmo tipo. |
| `dur_ms` | Duração em milissegundos. |
| `cmds` | Comandos de desenho, executados em ordem. |
| `fixos` | Lista opcional de comandos desenhados por cima de `cmds`, sem deslocamento. |
| `rolagem` | Objeto opcional com os parâmetros da rolagem vertical. |
| `piscar` | Booleano opcional. `true` começa no brilho configurado e alterna entre 100% e 25% desse brilho a cada 250 ms. A tela de `gol`, quando presente, vem primeiro e dura 3.000 ms. |

A tela `ao_vivo` mostra um ponto âmbar quando usa o placar da football-data.org como fallback. Um aumento de placar observado no mesmo jogo e provedor deixa a tela `gol` disponível na resposta por até 60 segundos para que clientes em consulta periódica a recebam.

## Comandos e limites

- `["rect", x, y, w, h, "#RRGGBB"]` preenche um retângulo de `w` por `h` pixels. `[x, y]` é o canto superior esquerdo.
- `["text", x, y, "TEXTO", "#RRGGBB", tamanho]` desenha texto ASCII em maiúsculas e sem acentos. O canto superior esquerdo do primeiro glifo fica em `[x, y]`. A fonte tem glifos de 5×7 e avanço de 6 pixels. As medidas são multiplicadas pelo `tamanho`, que pode ser `1`, `2` ou `3`.
- As coordenadas e dimensões são inteiros em pixels. A origem `(0, 0)` fica no canto superior esquerdo. `x` cresce para a direita e `y`, para baixo. Recorte os pixels fora da área de desenho.
- A tela pode conter até 120 comandos, somando `cmds` e `fixos`.

## Rolagem vertical

O objeto `rolagem` tem `area_y` (início da área visível), `area_h` (altura visível), `altura` (altura total do conteúdo), `px_s` (velocidade em pixels por segundo) e `pausa_ms` (duração de cada pausa, em milissegundos). O compositor já posiciona os comandos de rolagem a partir de `area_y`.

Mantenha a posição inicial por `pausa_ms`. Depois, subtraia de `y` o deslocamento `floor((tempo_ms - pausa_ms) × px_s / 1000)`, limitado ao intervalo entre `0` e `max(0, altura - area_h)`. Recorte os `cmds` no intervalo vertical `[area_y, area_y + area_h)`, com o fim exclusivo. Ao atingir o último deslocamento, mantenha-o até o fim da duração da tela. Desenhe `fixos` por cima usando as coordenadas originais. O servidor usa `config.rolagem_px_s` em `px_s` e calcula a duração da rolagem como `2 × pausa_ms + ceil(max(0, altura - area_h) × 1000 / px_s)`. Em `tela_fixa`, `dur_ms` é o maior valor entre essa duração e 60.000 ms.

## Mapeamento de status

O status pertence ao modelo interno de jogo. O cliente recebe a lista de desenho que o compositor gera a partir desse modelo. O mapeamento abaixo define o que os adaptadores de provedores devem produzir.

| Interno | football-data | API-Football (`status.short`) |
| --- | --- | --- |
| `AGENDADO` | `SCHEDULED`, `TIMED` | `NS`, `TBD` |
| `1T` | `IN_PLAY` com minuto ≤ 45 | `1H` |
| `INT` | `PAUSED` | `HT` |
| `2T` | `IN_PLAY` com minuto > 45 | `2H` |
| `ENCERRADO` | `FINISHED`, `AWARDED` | `FT` |
| `ADIADO` | `POSTPONED`, `SUSPENDED`, `CANCELLED` | `PST`, `SUSP`, `CANC`, `ABD` |

Os provedores usam UTC. O servidor converte para `America/Sao_Paulo` e consulta o intervalo de hoje até amanhã para cobrir jogos da noite que caem no dia seguinte em UTC.

## Respostas reais do Worker simulado

Os dois exemplos abaixo mostram o mesmo segundo do jogo simulado entre BOT e BAH. O placar, o minuto e as telas variam ao longo do ciclo de dois minutos. O efeito de gol pode aparecer na janela de três segundos após o gol simulado, conforme a configuração.

### `GET /painel?w=128&h=64`

```json
{
  "schema": 1,
  "gerado_em": "2026-12-01T12:34:27-03:00",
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
  "telas": [{
    "id": "ao_vivo",
    "dur_ms": 9000,
    "cmds": [
      ["rect", 0, 0, 128, 9, "#0B2A18"],
      ["text", 2, 1, "AO VIVO", "#00E050", 1],
      ["text", 61, 1, "BRASILEIRAO", "#8C8C8C", 1],
      ["text", 4, 14, "BOT", "#FFFFFF", 2],
      ["text", 90, 14, "BAH", "#FFFFFF", 2],
      ["text", 37, 32, "1", "#00E050", 3],
      ["text", 59, 39, "X", "#8C8C8C", 2],
      ["text", 76, 32, "0", "#00E050", 3],
      ["text", 55, 55, "18'", "#00E050", 1]
    ]
  }]
}
```

### `GET /painel?w=64&h=32`

```json
{
  "schema": 1,
  "gerado_em": "2026-12-01T12:34:27-03:00",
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
  "telas": [{
    "id": "ao_vivo",
    "dur_ms": 9000,
    "cmds": [
      ["text", 1, 2, "BOT", "#FFFFFF", 1],
      ["text", 46, 2, "BAH", "#FFFFFF", 1],
      ["text", 16, 9, "1", "#00E050", 2],
      ["text", 30, 12, "X", "#8C8C8C", 1],
      ["text", 38, 9, "0", "#00E050", 2],
      ["text", 23, 24, "18'", "#00E050", 1]
    ]
  }]
}
```

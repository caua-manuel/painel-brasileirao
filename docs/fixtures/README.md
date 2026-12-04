# Fixtures do painel

As fixtures preservam a estrutura dos provedores necessária para testar siglas, status, fuso, agenda, resultados e tabela. Os JSONs aparecem após uma captura bem-sucedida. O campo `capturedAt` de cada JSON registra a data e a hora da captura em UTC. As datas dos jogos permanecem como vieram do provedor.

## Arquivos gerados

| Arquivo | Origem e conteúdo |
| --- | --- |
| `football-data-matches.json` | `/v4/competitions/BSA/matches`. Jogos de hoje até sete dias à frente, inclusive, em UTC. `dateFrom` e `dateTo` registram os limites enviados ao provedor. `dateTo` é exclusivo. |
| `football-data-standings.json` | `/v4/competitions/BSA/standings`. Temporada e classificação `TOTAL` das 20 equipes. |
| `football-data-final-2026.json` | Classificação final e dez resultados reais da rodada 38 do Brasileirão de 2026, usados no teste de entressafra. |
| `api-football-140-1t.json` | Captura real de uma partida da La Liga em `1H`. |
| `api-football-140-intervalo-2t.json` | Captura real da mesma partida no intervalo. |
| `golden/brasileirao-*.json` | Respostas de referência de `/painel` nas duas resoluções. Alterações exigem pedido explícito. |

Cada instantâneo da API-Football preserva os jogos de uma liga retornados em `fixtures?live=all`. A fase do nome identifica o critério de seleção.

## Regravar

Use Node.js 22 ou superior. Configure `FOOTBALL_DATA_TOKEN` para a agenda e a tabela e `API_FOOTBALL_KEY` para a captura ao vivo. O script lê as variáveis do ambiente e carrega `server/.dev.vars` se o arquivo existir. O comando `escolher` usa as gravações locais e funciona sem credenciais.

A partir da raiz do repositório, execute a agenda e inicie a captura ao vivo durante uma partida da Série A.

```sh
node server/scripts/gravar-fixtures.mjs agenda
node server/scripts/gravar-fixtures.mjs ao-vivo --intervalo 120 --duracao 150
node server/scripts/gravar-fixtures.mjs escolher
```

- `agenda` faz até duas consultas à football-data.org, sem repetições automáticas. A primeira consulta usa o início do dia UTC e o primeiro dia fora do intervalo como limite final.
- `ao-vivo` aceita `--intervalo` em segundos, `--duracao` em minutos e `--liga` com o ID numérico ou `auto`, que escolhe uma competição em andamento. A primeira consulta é imediata. O limite é de 20 chamadas por execução, incluindo respostas vazias. O script para se o provedor sinalizar cota esgotada.
- `escolher --liga ID` publica as fases encontradas para a liga especificada. As duas operações usam a Série A (71) por padrão. Um jogo pode sair de `live=all` antes que a próxima consulta observe `FT`.

As respostas brutas ficam em `server/.gravacoes/`, ignorado pelo Git. O script rejeita dados que contenham credenciais ou cabeçalhos de autenticação. Os JSONs deste diretório usam uma lista explícita de campos permitidos. Ela exclui logos, URLs, árbitros, eventos e dados de conta, preservando os IDs públicos de partidas e equipes usados pelos adaptadores. Rode `npm test` em `server/` antes de versionar os JSONs.

Football data provided by the Football-Data.org API.

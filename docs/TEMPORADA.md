# Mudança de temporada

O cadastro em `server/src/competicoes.ts` guarda o ano inicial no campo `temporada`. Para o Brasileirão, altere de `2026` para `2027` quando o provedor publicar a nova temporada. Mantenha o ID da competição, o código `BSA` e o fuso `America/Sao_Paulo`. O cron reconhece o fim de temporada antigo no KV e tenta carregar os novos dados. Enquanto a temporada continuar em 2026, a entressafra conserva aquela tabela e os últimos placares.

## Primeira rodada de 2027

1. Confirme que a temporada 2027 está disponível no provedor e que a agenda traz a primeira rodada.
2. Rode `npm run typecheck` e `npm test` em `server/`. Testes usam fixtures.
3. Depois do deploy, confira a competição ativa e a idade dos dados em `GET /saude`. No simulador, compare datas, siglas e participantes com a tabela oficial de 2027.
4. Acompanhe uma partida real. A menos de duas horas do início previsto, o estado muda para `PRE_JOGO`. Confira o placar no `AO_VIVO`, o intervalo e a volta à rotação após o pós-jogo. Se o jogo atravessar meia-noite de Brasília, acompanhe a rodada anterior até a conclusão.
5. Anote o atraso entre o jogo e o painel. A primeira leitura de um placar só estabelece a referência. O efeito de gol exige que o placar suba sem correção para baixo.

# Progresso dos tickets

- 02, parte 1 · Verificada. O commit `a773260` contém as fixtures reais de agenda e tabela. A tabela tem 20 equipes distintas. O Git ignora `server/.dev.vars`, e a busca pelos valores das credenciais nos arquivos rastreados não encontrou correspondências. `npm test` passou com 85 testes e `npm run typecheck` passou. Foi reaproveitada a captura existente. O ticket 02 segue aberto pela captura ao vivo.
- 04 · Expressões de status, fuso de Brasília, agenda, resultados e classificação normalizados. Corinthians mantém `COR` e Coritiba usa `CFC`. Em colisões futuras, o time mais conhecido mantém a sigla do provedor e o outro usa a sigla oficial do clube. Os 110 testes e a checagem de tipos passaram, incluindo as 20 siglas, o caso real de 21h30 e os dois casos sintéticos autorizados em `server/test/sinteticos/`. Após a rodada de 02/12, regravar a agenda e substituir os sintéticos pelos casos reais disponíveis.

- 14 · As alterações de configuração já prontas foram registradas no commit separado `b945a25`, com os 110 testes e a checagem de tipos passando.
- 05 · Adaptador football-data e telas reais implementados e verificados com 121 testes e checagem de tipos. Resultados `FINISHED` de hoje menos 7 até hoje em Brasília, consultados com folga para cobrir a virada UTC. Até 10, do mais recente ao mais antigo, em duas páginas de cinco no 128×64. O 05 consulta resultados uma vez por dia por instância do Worker. No 06, o cron com KV assume a frequência diária fora de jogos e a cada 5 minutos no PÓS_JOGO, até três vezes.

Próximos após o 05: 06 e 15.

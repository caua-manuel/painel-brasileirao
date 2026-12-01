# Progresso dos tickets

- 02, parte 1 · Verificada. O commit `a773260` contém as fixtures reais de agenda e tabela. A tabela tem 20 equipes distintas. O Git ignora `server/.dev.vars`, e a busca pelos valores das credenciais nos arquivos rastreados não encontrou correspondências. `npm test` passou com 85 testes e `npm run typecheck` passou. Foi reaproveitada a captura existente. O ticket 02 segue aberto pela captura ao vivo.
- 04 · Expressões de status, fuso de Brasília, agenda, resultados e classificação normalizados. Corinthians mantém `COR` e Coritiba usa `CFC`. Em colisões futuras, o time mais conhecido mantém a sigla do provedor e o outro usa a sigla oficial do clube. Os 110 testes e a checagem de tipos passaram, incluindo as 20 siglas, o caso real de 21h30 e os dois casos sintéticos autorizados em `server/test/sinteticos/`. Após a rodada de 02/12, regravar a agenda e substituir os sintéticos pelos casos reais disponíveis.

Próximos na sequência: 05, 06 e 15.

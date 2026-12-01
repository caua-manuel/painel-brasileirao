# Glossário

Vocabulário do projeto. Sem detalhes de implementação.

**Painel**: o conjunto físico de matrizes de LED que mostra as telas. Tamanho alvo 128×64 (4 matrizes 2×2); tamanho de teste 64×32 (1 matriz).

**Tela**: uma imagem completa do painel durante um tempo (ao vivo, hoje, resultados, tabela, gol). O painel alterna telas em **rotação**.

**Lista de desenho**: a descrição de uma tela como comandos simples (retângulo, texto, cor, posição). É o que o servidor entrega e o que o painel e o simulador executam.

**Servidor**: o programa na nuvem que consulta os provedores, decide o que mostrar e entrega a lista de desenho. O painel só fala com ele.

**Provedor**: uma fonte externa de dados de futebol (football-data.org, API-Football).

**Adaptador**: a peça que traduz as respostas de um provedor para o formato interno único de **jogo**.

**Jogo**: uma partida com mandante, visitante, placar, minuto, status e horário de Brasília.

**Status**: AGENDADO, 1T, INT, 2T, ENCERRADO ou ADIADO (já traduzido dos status de cada provedor).

**Sigla**: abreviação de 3 letras de um time (ex.: BOT, BAH).

**Estado do servidor**: SEM_JOGO, PRÉ_JOGO, AO_VIVO ou PÓS_JOGO. Define se e com que frequência o servidor consulta o provedor de ao vivo.

**Cota**: o número de consultas que um provedor permite por dia. O servidor tem um limite próprio, abaixo do real, e recusa chamadas acima dele.

**Jogo simulado**: modo em que o servidor inventa uma partida que avança sozinha (gol, intervalo, fim), para testar sem jogo real.

**Simulador**: página web que desenha o painel no navegador a partir da lista de desenho.

**Fixture**: resposta real de um provedor, gravada e anonimizada, usada nos testes.

**Efeito de gol**: tela curta e piscante que interrompe a rotação quando o placar muda.
